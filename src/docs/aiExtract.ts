import { IN_CLAUDE, capability, claudeErrorText, type SampleFn } from '../platform';
import type { Extraction } from './parsers';
import { PROMPT } from './extractPrompt';

export type AiExtraction = Extraction & { summary?: string; tags?: string[] };

const SHAPE = `Antworte ausschließlich mit einem JSON-Objekt in genau dieser Form:
{"docType":"Gehaltsabrechnung|Versicherung|Vertrag|Rechnung|Steuerbeleg|Depotauszug|Sonstiges","title":"…","issuer":"…","date":"YYYY-MM-DD oder leer","summary":"1–2 Sätze","tags":["…"],
 "payslip":{"month":"YYYY-MM","employer":"…","gross":0,"incomeTax":0,"soli":0,"churchTax":0,"pension":0,"health":0,"care":0,"unemployment":0,"net":0} oder null,
 "insurance":{"name":"…","provider":"…","kind":"Kapital-LV|Fondsgebundene LV|Private Rente|Riester|Rürup|bAV|Sonstige","surrenderValue":0,"valueDate":"YYYY-MM-DD","premium":0,"interval":"monatlich|vierteljährlich|halbjährlich|jährlich","maturity":"YYYY-MM-DD","expectedPayout":0,"contractNo":"…"} oder null,
 "contract":{"name":"…","provider":"…","category":"Wohnen|Versicherung|Kredit|Abo|Mobilität|Kommunikation|Energie|Sonstiges","amount":0,"interval":"monatlich|vierteljährlich|halbjährlich|jährlich","startDate":"YYYY-MM-DD","endDate":"YYYY-MM-DD","noticePeriod":"z. B. 3 Monate","contractNo":"…"} oder null,
 "taxReceipt":{"kind":"Spende|Handwerker|Haushaltshilfe|Arbeitsmittel|Fortbildung|Sonstige Werbungskosten","amount":0,"year":2026} oder null,
 "positions":[{"name":"…","isin":"…","quantity":0,"currentPrice":0,"buyPrice":0}] oder null}`;

type Raw = {
  docType?: string;
  title?: string;
  issuer?: string;
  date?: string;
  summary?: string;
  tags?: unknown;
  payslip?: Record<string, unknown> | null;
  insurance?: Record<string, unknown> | null;
  contract?: Record<string, unknown> | null;
  taxReceipt?: { kind: string; amount: number; year: number } | null;
  positions?: Record<string, unknown>[] | null;
};

const TYPES = ['Gehaltsabrechnung', 'Versicherung', 'Vertrag', 'Rechnung', 'Steuerbeleg', 'Depotauszug', 'Sonstiges'] as const;

/** Wandelt die KI-Antwort in das interne Format um (prüft die Felder, da die KI-Ausgabe nicht validiert ist) */
export function mapRaw(out: Raw): AiExtraction {
  const docType = (TYPES as readonly string[]).includes(String(out.docType)) ? (out.docType as Extraction['docType']) : 'Sonstiges';
  const clean = (o: Record<string, unknown> | null | undefined) =>
    Object.fromEntries(
      Object.entries(o ?? {})
        .filter(([, v]) => v !== null && v !== '' && v !== undefined)
        .map(([k, v]) => [k, typeof v === 'string' && /^-?\d+([.,]\d+)?$/.test(v) && !/month|date|maturity|contractNo|isin/i.test(k) ? Number(v.replace(',', '.')) : v]),
    );
  const draft =
    docType === 'Gehaltsabrechnung'
      ? clean(out.payslip)
      : docType === 'Versicherung'
        ? clean(out.insurance)
        : docType === 'Vertrag' || docType === 'Rechnung'
          ? clean(out.contract)
          : docType === 'Steuerbeleg'
            ? clean(out.taxReceipt as Record<string, unknown> | null)
            : docType === 'Depotauszug'
              ? { positions: Array.isArray(out.positions) ? out.positions.map((p) => clean(p)) : [] }
              : {};
  const tr = out.taxReceipt;
  return {
    docType,
    title: String(out.title ?? ''),
    issuer: String(out.issuer ?? ''),
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(out.date)) ? String(out.date) : '',
    draft,
    confidence: 0.95,
    tax: tr && Number.isFinite(Number(tr.amount)) ? { kind: tr.kind as NonNullable<Extraction['tax']>['kind'], amount: Number(tr.amount), year: Number(tr.year) || new Date().getFullYear() } : undefined,
    summary: String(out.summary ?? ''),
    tags: Array.isArray(out.tags) ? out.tags.map(String).slice(0, 4) : [],
  };
}

export async function extractWithClaude(apiKey: string, blob: Blob, mime: string, pdfText: string): Promise<AiExtraction> {
  if (!IN_CLAUDE) {
    const { extractWithClaudeSdk } = await import('./aiExtractSdk');
    return extractWithClaudeSdk(apiKey, blob, mime, pdfText);
  }
  const sample = await capability<SampleFn>('sample');
  if (!sample) throw new Error('Die KI-Erkennung ist in dieser Ansicht nicht verfügbar.');

  // Text-PDFs als Text schicken; Scans und Fotos als Bilder
  let images: Blob[] | undefined;
  if (!pdfText.trim() || pdfText.trim().length < 40) {
    const limits = await sample.limits().catch(() => ({}) as { images?: { maxCount: number } });
    if (!limits.images) throw new Error('Bilder können in dieser Ansicht nicht an Claude geschickt werden.');
    if (mime === 'application/pdf') {
      const { renderPdfPages } = await import('./pdfText');
      images = await renderPdfPages(blob, Math.min(3, limits.images.maxCount));
    } else images = [blob];
  }
  const prompt = `${PROMPT}\n\n${SHAPE}\n\n${images ? 'Das Dokument ist als Bild beigefügt.' : `Text des Dokuments:\n${pdfText.slice(0, 15000)}`}`;
  try {
    const out = await sample.json<Raw>(prompt, images ? { images } : {});
    if (!out || typeof out !== 'object') throw { code: 'invalid_json' };
    return mapRaw(out);
  } catch (e) {
    throw new Error(claudeErrorText(e));
  }
}
