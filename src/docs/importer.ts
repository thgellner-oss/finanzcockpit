import type { AppData, Contract, DocumentMeta, Insurance, Payslip, Position, TaxReceiptKind } from '../types';
import { uid } from '../calc';
import { deleteFile, getFile, putFile } from './fileStore';
import { parseDocument, type Extraction } from './parsers';

export const MAX_SIZE = 20 * 1024 * 1024;
export const ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp';

async function readText(blob: Blob, mime: string) {
  if (mime !== 'application/pdf') return '';
  try {
    const { extractPdfText } = await import('./pdfText');
    return await extractPdfText(blob);
  } catch {
    return '';
  }
}

export type AiCfg = { on: boolean; apiKey: string };

async function extract(ai: AiCfg, blob: Blob, mime: string, text: string, fileName: string, forceAi = false) {
  let result: Extraction & { summary?: string; tags?: string[] } = text.trim().length > 40 ? parseDocument(text, fileName) : { docType: 'Sonstiges', title: fileName, issuer: '', date: '', draft: {}, confidence: 0 };
  let via: DocumentMeta['extractedVia'] = 'Texterkennung';
  let warning = '';
  if (ai.on && (forceAi || result.confidence < 0.7 || !text.trim())) {
    try {
      const { extractWithClaude } = await import('./aiExtract');
      result = await extractWithClaude(ai.apiKey, blob, mime, text);
      via = 'KI';
    } catch (e) {
      warning = (e as Error).message;
    }
  } else if (!text.trim()) {
    warning = 'Kein Text gefunden (Scan oder Foto). Ohne KI-Erkennung bitte die Werte von Hand eintragen.';
  }
  return { result, via, warning };
}

/** Datei aufnehmen, speichern, auslesen → neues Dokument im Eingang */
export async function importFile(file: File, ai: AiCfg): Promise<{ doc: DocumentMeta; warning: string }> {
  if (file.size > MAX_SIZE) throw new Error(`${file.name}: Datei ist größer als 20 MB.`);
  const mime = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : '');
  if (!ACCEPT.split(',').includes(mime)) throw new Error(`${file.name}: Nur PDF, JPG, PNG oder WebP werden unterstützt.`);
  const id = uid();
  const assetId = await putFile(id, file, mime);
  const text = await readText(file, mime);
  const { result, via, warning } = await extract(ai, file, mime, text, file.name);
  return {
    warning,
    doc: {
      id,
      assetId,
      fileName: file.name,
      mime,
      size: file.size,
      uploaded: Date.now(),
      docType: result.docType,
      title: result.title || file.name,
      issuer: result.issuer,
      date: result.date,
      tags: result.tags ?? [],
      status: 'neu',
      extractedVia: via,
      confidence: result.confidence,
      text: [result.summary, text].filter(Boolean).join('\n').slice(0, 4000),
      draft: result.draft,
      tax: result.tax,
    },
  };
}

export async function reExtractWithAi(doc: DocumentMeta, ai: AiCfg): Promise<DocumentMeta> {
  const blob = await getFile(doc);
  if (!blob) throw new Error('Originaldatei nicht gefunden.');
  const text = await readText(blob, doc.mime);
  const { result, via, warning } = await extract(ai, blob, doc.mime, text, doc.fileName, true);
  if (warning) throw new Error(warning);
  return { ...doc, docType: result.docType, title: result.title, issuer: result.issuer, date: result.date, tags: result.tags ?? doc.tags, extractedVia: via, confidence: result.confidence, draft: result.draft, tax: result.tax, text: [result.summary, text].filter(Boolean).join('\n').slice(0, 4000) };
}

/* ---------- Übernahme in die Fachbereiche ---------- */

export const blankPayslip = (): Payslip => ({ id: uid(), month: new Date().toISOString().slice(0, 7), employer: '', gross: 0, incomeTax: 0, soli: 0, churchTax: 0, pension: 0, health: 0, care: 0, unemployment: 0, net: 0, note: '' });
export const blankInsurance = (): Insurance => ({ id: uid(), name: '', provider: '', kind: 'Kapital-LV', surrenderValue: 0, valueDate: '', premium: 0, interval: 'monatlich', maturity: '', expectedPayout: 0 });
export const blankContract = (): Contract => ({ id: uid(), name: '', provider: '', category: 'Abo', amount: 0, interval: 'monatlich', startDate: '', endDate: '', noticePeriod: '', contractNo: '', note: '' });

/** Baut aus dem Entwurf ein vollständiges Objekt (für das Formular) */
export function draftEntity(doc: DocumentMeta, data: AppData): Payslip | Insurance | Contract | null {
  const d = doc.draft as Record<string, unknown>;
  const existingId = doc.linked?.id;
  if (doc.docType === 'Gehaltsabrechnung') {
    // gleicher Monat bereits erfasst (z. B. von Hand oder Korrekturabrechnung) → ersetzen statt doppelt zählen
    const existing = data.payslips.find((p) => p.id === existingId) ?? data.payslips.find((p) => d.month && p.month === d.month);
    return { ...blankPayslip(), ...existing, ...d, id: existing?.id ?? uid(), note: (d.note as string) ?? existing?.note ?? 'aus Dokument' } as Payslip;
  }
  if (doc.docType === 'Versicherung') {
    // gleiche Police wiedererkennen (Name/Anbieter), damit der Rückkaufswert aktualisiert statt doppelt angelegt wird
    const norm = (x: unknown) => String(x ?? '').toLowerCase().replace(/[^a-z0-9äöüß]/g, '');
    const sameProvider = data.insurances.filter((i) => d.provider && (norm(i.provider).includes(norm(d.provider)) || norm(d.provider).includes(norm(i.provider))));
    const match =
      data.insurances.find((i) => i.id === existingId) ??
      sameProvider.find((i) => d.name && (norm(i.name).includes(norm(d.name)) || norm(d.name).includes(norm(i.name)))) ??
      (sameProvider.length === 1 ? sameProvider[0] : undefined);
    const { contractNo: _ignored, ...rest } = d;
    void _ignored;
    // bei bestehender Police den vertrauten Namen behalten
    return { ...blankInsurance(), ...match, ...rest, name: match?.name || (rest.name as string) || 'Versicherung', id: match?.id ?? uid() } as Insurance;
  }
  if (doc.docType === 'Vertrag' || doc.docType === 'Rechnung') {
    const match = data.contracts.find((c) => c.id === existingId) ?? data.contracts.find((c) => d.contractNo && c.contractNo === d.contractNo);
    return { ...blankContract(), ...match, ...d, id: match?.id ?? uid(), note: match?.note || (doc.docType === 'Rechnung' ? `Rechnung vom ${doc.date}` : '') } as Contract;
  }
  return null;
}

export function applyEntity(data: AppData, doc: DocumentMeta, entity: Payslip | Insurance | Contract): AppData {
  const collection = doc.docType === 'Gehaltsabrechnung' ? 'payslips' : doc.docType === 'Versicherung' ? 'insurances' : 'contracts';
  const list = data[collection] as { id: string }[];
  const exists = list.some((x) => x.id === entity.id);
  return {
    ...data,
    [collection]: exists ? list.map((x) => (x.id === entity.id ? entity : x)) : [...list, entity],
    documents: data.documents.map((x) => (x.id === doc.id ? { ...doc, status: 'übernommen', linked: { collection, id: entity.id } } : x)),
  };
}

export function applyTaxReceipt(data: AppData, doc: DocumentMeta, tax: { kind: TaxReceiptKind; amount: number; year: number }): AppData {
  return { ...data, documents: data.documents.map((x) => (x.id === doc.id ? { ...doc, tax, status: 'übernommen' } : x)) };
}

export function applyPositions(data: AppData, doc: DocumentMeta, rows: Partial<Position>[]): AppData {
  let positions = [...data.positions];
  rows.forEach((r) => {
    const i = positions.findIndex((p) => (r.isin && p.isin === r.isin) || p.name === r.name);
    if (i >= 0) positions[i] = { ...positions[i], quantity: r.quantity ?? positions[i].quantity, currentPrice: r.currentPrice ?? positions[i].currentPrice };
    else positions = [...positions, { id: uid(), name: r.name ?? 'Position', isin: r.isin ?? '', type: /etf|index/i.test(r.name ?? '') ? 'ETF' : 'Aktie', quantity: r.quantity ?? 0, buyPrice: r.buyPrice ?? r.currentPrice ?? 0, currentPrice: r.currentPrice ?? 0, savingsPlan: 0 }];
  });
  return { ...data, positions, documents: data.documents.map((x) => (x.id === doc.id ? { ...doc, status: 'übernommen' } : x)) };
}

export async function removeDocument(doc: DocumentMeta) {
  await deleteFile(doc).catch(() => undefined);
}
