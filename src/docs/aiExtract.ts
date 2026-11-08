import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { blobToBase64 } from './fileStore';
import type { Extraction } from './parsers';

const num = z.number().nullable();
const str = z.string().nullable();
const interval = z.enum(['monatlich', 'vierteljährlich', 'halbjährlich', 'jährlich']).nullable();

const Schema = z.object({
  docType: z.enum(['Gehaltsabrechnung', 'Versicherung', 'Vertrag', 'Rechnung', 'Steuerbeleg', 'Depotauszug', 'Sonstiges']),
  title: z.string(),
  issuer: z.string(),
  date: z.string().describe('Belegdatum als YYYY-MM-DD oder leer'),
  summary: z.string().describe('Ein bis zwei Sätze, was das Dokument ist und was wichtig ist'),
  tags: z.array(z.string()),
  payslip: z
    .object({ month: z.string().describe('YYYY-MM'), employer: str, gross: num, incomeTax: num, soli: num, churchTax: num, pension: num, health: num, care: num, unemployment: num, net: num })
    .nullable(),
  insurance: z
    .object({
      name: str,
      provider: str,
      kind: z.enum(['Kapital-LV', 'Fondsgebundene LV', 'Private Rente', 'Riester', 'Rürup', 'bAV', 'Sonstige']).nullable(),
      surrenderValue: num,
      valueDate: str,
      premium: num,
      interval,
      maturity: str,
      expectedPayout: num,
      contractNo: str,
    })
    .nullable(),
  contract: z
    .object({
      name: str,
      provider: str,
      category: z.enum(['Wohnen', 'Versicherung', 'Kredit', 'Abo', 'Mobilität', 'Kommunikation', 'Energie', 'Sonstiges']).nullable(),
      amount: num,
      interval,
      startDate: str,
      endDate: str,
      noticePeriod: str,
      contractNo: str,
    })
    .nullable(),
  taxReceipt: z
    .object({
      kind: z.enum(['Spende', 'Handwerker', 'Haushaltshilfe', 'Arbeitsmittel', 'Fortbildung', 'Sonstige Werbungskosten']),
      amount: z.number().describe('Steuerlich relevanter Betrag; bei Handwerkern/Haushaltshilfen nur Arbeits- und Fahrtkosten inkl. MwSt.'),
      year: z.number(),
    })
    .nullable(),
  positions: z
    .array(z.object({ name: z.string(), isin: str, quantity: num, currentPrice: num, buyPrice: num }))
    .nullable(),
});

const PROMPT = `Lies dieses deutsche Finanzdokument aus und gib die Daten im vorgegebenen Format zurück.
- Wähle den passenden docType. Fülle nur den dazu passenden Abschnitt (payslip, insurance, contract, taxReceipt oder positions); alle anderen Abschnitte sind null.
- Beträge als Zahl in Euro (Punkt als Dezimaltrenner), Datumsangaben als YYYY-MM-DD. Unbekannte Werte: null. Erfinde keine Werte.
- Gehaltsabrechnung: nur Arbeitnehmeranteile der Sozialversicherung; net = Auszahlungsbetrag.
- Versicherung: surrenderValue = Rückkaufswert; expectedPayout = prognostizierte Ablauf-/Kapitalleistung.
- Rechnung von Handwerkern oder haushaltsnahen Diensten, Spendenquittungen, Arbeitsmittel oder Fortbildung: docType Steuerbeleg.
- tags: 1–4 kurze deutsche Schlagwörter.`;

export async function extractWithClaude(apiKey: string, blob: Blob, mime: string, pdfText: string): Promise<Extraction & { summary: string; tags: string[] }> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const data = await blobToBase64(blob);
  const source =
    mime === 'application/pdf'
      ? ({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } } as const)
      : ({ type: 'image', source: { type: 'base64', media_type: mime as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif', data } } as const);

  let res;
  try {
    res = await client.beta.messages.parse({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      output_config: { effort: 'low', format: betaZodOutputFormat(Schema) },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: [
        {
          role: 'user',
          content: [source, { type: 'text', text: pdfText ? `${PROMPT}\n\nZur Hilfe der maschinell gelesene Text:\n${pdfText.slice(0, 12000)}` : PROMPT }],
        },
      ],
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('API-Schlüssel ungültig – bitte in den Einstellungen prüfen.');
    if (e instanceof Anthropic.RateLimitError) throw new Error('Zu viele Anfragen – bitte kurz warten.');
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Keine Verbindung zur KI.');
    if (e instanceof Anthropic.APIError) throw new Error(`KI-Fehler (${e.status ?? '?'}): ${e.message}`);
    throw e;
  }
  if (res.stop_reason === 'refusal') throw new Error('Die KI konnte dieses Dokument nicht verarbeiten.');
  const out = res.parsed_output;
  if (!out) throw new Error('Die KI-Antwort konnte nicht gelesen werden.');

  const clean = (o: Record<string, unknown> | null) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== null && v !== ''));
  const draft =
    out.docType === 'Gehaltsabrechnung'
      ? clean(out.payslip)
      : out.docType === 'Versicherung'
        ? clean(out.insurance)
        : out.docType === 'Vertrag' || out.docType === 'Rechnung'
          ? clean(out.contract)
          : out.docType === 'Steuerbeleg'
            ? clean(out.taxReceipt)
            : out.docType === 'Depotauszug'
              ? { positions: out.positions ?? [] }
              : {};

  return {
    docType: out.docType,
    title: out.title,
    issuer: out.issuer,
    date: out.date,
    draft,
    confidence: 0.95,
    tax: out.taxReceipt ?? undefined,
    summary: out.summary,
    tags: out.tags,
  };
}
