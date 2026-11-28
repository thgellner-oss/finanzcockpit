import type { DocType, TaxReceiptKind } from '../types';

export interface Extraction {
  docType: DocType;
  title: string;
  issuer: string;
  date: string;
  draft: Record<string, unknown>;
  confidence: number;
  tax?: { kind: TaxReceiptKind; amount: number; year: number };
}

const AMOUNT = /-?\d{1,3}(?:\.\d{3})*,\d{2}(?!\d)|-?\d+,\d{2}(?!\d)/g;
export const parseAmount = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'));

const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];

/** Erster Betrag hinter einem Label in derselben Zeile */
function amountAfter(lines: string[], label: RegExp, opts: { exclude?: RegExp; last?: boolean } = {}): number | undefined {
  for (const line of lines) {
    const m = line.match(label);
    if (!m || (opts.exclude && opts.exclude.test(line))) continue;
    const rest = line.slice((m.index ?? 0) + m[0].length);
    const nums = rest.match(AMOUNT);
    if (nums?.length) return Math.abs(parseAmount(opts.last ? nums[nums.length - 1] : nums[0]));
  }
  return undefined;
}
function textAfter(text: string, label: RegExp): string {
  const m = text.match(label);
  return m ? (m[m.length - 1] ?? '').trim() : '';
}
function germanDate(s: string) {
  const m = s.match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
  if (!m) return '';
  const y = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}
function firstDate(text: string) {
  return germanDate(text);
}
function dateAfter(text: string, label: RegExp) {
  const m = text.match(new RegExp(label.source + String.raw`[^\d]{0,40}(\d{1,2}\.\d{1,2}\.\d{2,4})`, 'i'));
  return m ? germanDate(m[m.length - 1]) : '';
}
function findMonth(text: string): string {
  const lower = text.toLowerCase();
  const named = lower.match(new RegExp(`(${MONTHS.join('|')})\\s+(20\\d{2})`));
  if (named) return `${named[2]}-${String(MONTHS.indexOf(named[1]) + 1).padStart(2, '0')}`;
  const num = lower.match(/(?:abrechnungs(?:monat|zeitraum)|monat|zeitraum)[^\d]{0,20}(\d{1,2})[./](20\d{2})/) ?? lower.match(/\b(0?[1-9]|1[0-2])\/(20\d{2})\b/);
  if (num) return `${num[2]}-${num[1].padStart(2, '0')}`;
  const d = firstDate(text);
  return d ? d.slice(0, 7) : '';
}
function issuerGuess(lines: string[]) {
  const legal = lines.find((l) => /\b(GmbH|AG|KG|SE|e\.\s?V\.|mbH|Versicherung|Sparkasse|Bank)\b/.test(l) && l.length < 80);
  return (legal ?? lines[0] ?? '').replace(/\s{2,}.*/, '').trim();
}

const SIGNALS: Record<DocType, RegExp[]> = {
  Gehaltsabrechnung: [/gehalts?abrechnung|entgeltabrechnung|lohnabrechnung|verdienstabrechnung|bezügemitteilung/i, /gesamt-?brutto/i, /lohnsteuer/i, /auszahlung/i, /steuerklasse|stkl/i, /sv-?brutto|rentenvers/i],
  Versicherung: [/rückkaufswert/i, /standmitteilung|wertmitteilung|jährliche information/i, /versicherungs(schein|nummer)|police/i, /ablaufleistung|versicherungssumme|rentenbeginn/i, /lebensversicherung|rentenversicherung|überschussbeteiligung/i],
  Vertrag: [/vertrag(sbestätigung|snummer)?/i, /kündigungsfrist/i, /mindestlaufzeit|vertragslaufzeit|laufzeit/i, /monatlich|grundgebühr|abschlag/i],
  Rechnung: [/rechnung(snummer)?/i, /rechnungsbetrag|gesamtbetrag|zu zahlen/i, /ust|mwst|umsatzsteuer/i],
  Steuerbeleg: [/zuwendungsbestätigung|spendenbescheinigung|spendenquittung/i, /arbeitskosten|lohnanteil|§\s?35a/i, /haushaltsnah/i],
  Depotauszug: [/depotauszug|depotübersicht|vermögensaufstellung/i, /isin/i, /stück|kurswert/i],
  Sonstiges: [],
};

function intervalOf(text: string) {
  if (/vierteljährlich|quartalsweise|alle 3 monate/i.test(text)) return 'vierteljährlich';
  if (/halbjährlich|alle 6 monate/i.test(text)) return 'halbjährlich';
  if (/monatlich|mtl\./i.test(text)) return 'monatlich';
  if (/jährlich|jahresbeitrag/i.test(text)) return 'jährlich';
  return 'monatlich';
}

export function classify(text: string): { type: DocType; score: number } {
  let best = 'Sonstiges' as DocType;
  let bestScore = 0;
  (Object.keys(SIGNALS) as DocType[]).forEach((t) => {
    const score = SIGNALS[t].reduce((s, r) => s + (r.test(text) ? 1 : 0), 0) / Math.max(1, SIGNALS[t].length);
    if (score > bestScore) {
      best = t;
      bestScore = score;
    }
  });
  // eindeutige steuerliche Signale haben Vorrang vor „Rechnung“/„Vertrag“
  if (best !== 'Gehaltsabrechnung' && /zuwendungsbestätigung|spendenbescheinigung|spendenquittung|§\s?35a|arbeitskosten|lohnanteil/i.test(text)) return { type: 'Steuerbeleg', score: Math.max(bestScore, 0.6) };
  return { type: bestScore >= 0.25 ? best : 'Sonstiges', score: bestScore };
}

export function parseDocument(text: string, fileName: string): Extraction {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const { type, score } = classify(text);
  const issuer = issuerGuess(lines);
  const base = { issuer, date: firstDate(text), title: fileName.replace(/\.[a-z0-9]+$/i, '') };

  // Kfz-Versicherung (Beitragsrechnung / Nachtrag): laufender Vertrag mit Zahlweise aus dem Dokument
  if (/kfz-?versicherungs-?(?:nr|nummer)|kfz-haftpflicht/i.test(text) && /beitragsrechnung|beitrag/i.test(text)) {
    const plate = text.match(/[Ff]ahrzeug\s+([A-ZÄÖÜ]{1,3}[ -][A-Z]{1,2}[ -]\d{1,4}[EH]?)/)?.[1] ?? '';
    const contractNo = text.match(/versicherungs-?(?:nr\.?|nummer)\s*:?\s*([A-Z0-9][A-Z0-9-]{4,24})/i)?.[1] ?? '';
    const provider = (lines[0] ?? issuer).split(',')[0].trim() || issuer;
    const d = {
      name: `Kfz-Versicherung${plate ? ' ' + plate : ''}`,
      provider,
      category: 'Versicherung',
      amount: amountAfter(lines, /gesamtbeitrag|zahlbetrag|zu zahlender beitrag/i, { last: true }),
      interval: intervalOf(text),
      startDate: '',
      endDate: '',
      noticePeriod: '',
      contractNo,
    };
    const found = [d.amount, d.contractNo, plate].filter(Boolean).length;
    return { ...base, issuer: provider, docType: 'Rechnung', title: `${d.name} – ${provider}`.slice(0, 80), draft: d, confidence: 0.4 + found * 0.2 };
  }

  if (type === 'Gehaltsabrechnung') {
    const d = {
      month: findMonth(text),
      employer: issuer,
      gross: amountAfter(lines, /gesamt-?brutto|bruttobezüge|brutto-?bezüge|summe brutto|bruttoverdienst|gesamtbezüge/i) ?? amountAfter(lines, /\bbrutto\b/i, { exclude: /steuer|sv-|kv-|rv-/i }),
      incomeTax: amountAfter(lines, /lohnsteuer/i, { exclude: /brutto|klasse|tage|id/i }),
      soli: amountAfter(lines, /solidarit[äa]tszuschlag|soli-?zuschlag|\bsolz\b/i),
      churchTax: amountAfter(lines, /kirchensteuer|\bkist\b|kirchenst/i, { exclude: /merkmal|konf/i }),
      pension: amountAfter(lines, /rentenvers|rv-?beitrag|\brv\b/i, { exclude: /brutto/i }),
      health: amountAfter(lines, /krankenvers|kv-?beitrag|\bkv\b/i, { exclude: /brutto|zusatzbeitrag %/i }),
      care: amountAfter(lines, /pflegevers|pv-?beitrag|\bpv\b/i, { exclude: /brutto/i }),
      unemployment: amountAfter(lines, /arbeitslosenvers|av-?beitrag|\bav\b/i, { exclude: /brutto/i }),
      net: amountAfter(lines, /auszahlung(sbetrag)?|überweisungsbetrag|nettobezug|netto-?verdienst/i) ?? amountAfter(lines, /\bnetto\b/i, { last: true }),
    };
    const found = Object.values(d).filter((v) => v !== undefined && v !== '').length;
    return { ...base, date: base.date || (d.month ? `${d.month}-01` : ''), docType: type, title: `Gehaltsabrechnung ${d.month || ''}`.trim(), draft: d, confidence: Math.min(1, found / 9) };
  }

  if (type === 'Versicherung') {
    const d = {
      name: text.match(/[\wäöüÄÖÜß-]*(?:lebensversicherung|rentenversicherung|direktversicherung|riester-?rente|basisrente)/i)?.[0] ?? 'Versicherung',
      provider: issuer,
      kind: /fonds/i.test(text) ? 'Fondsgebundene LV' : /riester/i.test(text) ? 'Riester' : /rürup|basisrente/i.test(text) ? 'Rürup' : /betriebliche|bav|direktversicherung|pensionskasse/i.test(text) ? 'bAV' : /rentenversicherung/i.test(text) ? 'Private Rente' : 'Kapital-LV',
      surrenderValue: amountAfter(lines, /rückkaufswert/i),
      valueDate: dateAfter(text, /(stand|stichtag|zum)/) || base.date,
      premium: amountAfter(lines, /(monatlicher |jährlicher )?beitrag/i, { exclude: /beitragsfrei|beitragssumme|summe/i }),
      interval: /jährlich/i.test(text) && !/monatlich/i.test(text) ? 'jährlich' : 'monatlich',
      maturity: dateAfter(text, /(ablauf|vertragsende|rentenbeginn|ablauftermin)/),
      expectedPayout: amountAfter(lines, /ablaufleistung|kapitalleistung|garantierte leistung|voraussichtliche leistung/i),
      contractNo: textAfter(text, /(versicherungs-?(?:schein)?-?(?:nummer|nr\.?)|police(?:n)?-?nr\.?)\s*:?\s*([A-Z0-9][A-Z0-9 ./-]{3,24})/i),
    };
    const found = [d.surrenderValue, d.premium, d.maturity, d.expectedPayout].filter(Boolean).length;
    return { ...base, docType: type, title: `${d.name} – ${issuer}`.slice(0, 80), draft: d, confidence: 0.3 + found * 0.17 };
  }

  if (type === 'Steuerbeleg') {
    const kind: TaxReceiptKind = /zuwendung|spende/i.test(text) ? 'Spende' : /haushaltsnah|haushaltshilfe|reinigung|gartenpflege/i.test(text) ? 'Haushaltshilfe' : 'Handwerker';
    const amount =
      kind === 'Spende'
        ? (amountAfter(lines, /betrag der zuwendung|spendenbetrag|betrag/i) ?? 0)
        : (amountAfter(lines, /arbeitskosten|lohnanteil|lohnkosten|arbeitslohn/i) ?? 0);
    const year = Number((base.date || String(new Date().getFullYear())).slice(0, 4));
    return { ...base, docType: type, title: `${kind}: ${issuer}`.slice(0, 80), draft: { kind, amount, year }, tax: { kind, amount, year }, confidence: amount ? 0.75 : 0.35 };
  }

  if (type === 'Vertrag' || type === 'Rechnung') {
    const notice = text.match(/kündigungsfrist[^\d]{0,30}(\d+\s*(?:monat|woche|tag)\w*)/i)?.[1] ?? '';
    const monthly = /monatlich|mtl\.|pro monat|\/\s?monat/i.test(text);
    const yearly = /jährlich|pro jahr|jahresbeitrag/i.test(text);
    const d = {
      name: lines.find((l) => /vertrag|tarif|abo|mitgliedschaft/i.test(l))?.slice(0, 60) ?? base.title,
      provider: issuer,
      category: /strom|gas|energie|wärme/i.test(text) ? 'Energie' : /mobilfunk|internet|dsl|telefon/i.test(text) ? 'Kommunikation' : /versicherung/i.test(text) ? 'Versicherung' : /darlehen|kredit|tilgung/i.test(text) ? 'Kredit' : /miete|mietvertrag/i.test(text) ? 'Wohnen' : /kfz|leasing|ticket/i.test(text) ? 'Mobilität' : 'Abo',
      amount: amountAfter(lines, /(monatlich(?:er)?|abschlag|grundgebühr|beitrag|rate|gesamtbetrag|rechnungsbetrag|zu zahlen)/i, { exclude: /mwst %|ust %/i }),
      interval: /vierteljährlich|quartal/i.test(text) ? 'vierteljährlich' : /halbjährlich/i.test(text) ? 'halbjährlich' : yearly && !monthly ? 'jährlich' : 'monatlich',
      startDate: dateAfter(text, /(vertragsbeginn|beginn|ab dem|lieferbeginn)/),
      endDate: dateAfter(text, /(vertragsende|laufzeit bis|endet am|mindestlaufzeit bis|befristet bis)/),
      noticePeriod: notice,
      contractNo: textAfter(text, /((?:vertrags|kunden)-?(?:nummer|nr\.?))\s*:?\s*([A-Z0-9][A-Z0-9./-]{3,24})/i),
    };
    const found = [d.amount, d.endDate, d.noticePeriod, d.contractNo].filter(Boolean).length;
    return { ...base, docType: type, title: `${d.name}`.slice(0, 80), draft: d, confidence: 0.3 + found * 0.17 };
  }

  return { ...base, docType: type, draft: {}, confidence: score };
}
