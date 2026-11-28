import type { AppData, Contract, Goal, Interval, Payslip, TaxSettings } from './types';

export const eur = (v: number, digits = 0) =>
  new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: digits, minimumFractionDigits: digits }).format(
    Number.isFinite(v) ? v : 0,
  );
export const pct = (v: number, digits = 1) =>
  new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: digits, minimumFractionDigits: digits }).format(
    Number.isFinite(v) ? v : 0,
  );
export const fmtMonth = (ym: string) => {
  if (!ym) return '–';
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, (m || 1) - 1, 1).toLocaleDateString('de-DE', { month: 'short', year: 'numeric' });
};
export const fmtDate = (d: string) => (d ? new Date(d).toLocaleDateString('de-DE') : '–');
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

const perYear: Record<Interval, number> = { monatlich: 12, vierteljährlich: 4, halbjährlich: 2, jährlich: 1 };
export const toMonthly = (amount: number, interval: Interval) => (amount * perYear[interval]) / 12;
export const toYearly = (amount: number, interval: Interval) => amount * perYear[interval];

/* ---------------- Vermögen ---------------- */

export function portfolioValue(d: AppData) {
  return d.positions.reduce((s, p) => s + p.quantity * p.currentPrice, 0);
}
export function portfolioCost(d: AppData) {
  return d.positions.reduce((s, p) => s + p.quantity * p.buyPrice, 0);
}
export function insuranceValue(d: AppData) {
  return d.insurances.reduce((s, i) => s + i.surrenderValue, 0);
}
export function assetsValue(d: AppData) {
  return d.assets.reduce((s, a) => s + a.value, 0);
}
export function totalDebt(d: AppData) {
  return d.assets.reduce((s, a) => s + a.debt, 0);
}
export function liquidity(d: AppData) {
  return d.assets.filter((a) => a.category === 'Konto' || a.category === 'Tagesgeld').reduce((s, a) => s + a.value, 0);
}
export function netWorth(d: AppData) {
  return portfolioValue(d) + insuranceValue(d) + assetsValue(d) - totalDebt(d);
}

export function allocation(d: AppData) {
  const groups: Record<string, number> = {};
  const add = (k: string, v: number) => {
    if (v > 0) groups[k] = (groups[k] || 0) + v;
  };
  add('Wertpapiere', portfolioValue(d));
  add('Versicherungen', insuranceValue(d));
  d.assets.forEach((a) => {
    const key = a.category === 'Konto' || a.category === 'Tagesgeld' ? 'Liquidität' : a.category === 'Immobilie' ? 'Immobilien' : a.category === 'Beteiligung' ? 'Beteiligungen' : 'Sonstiges';
    add(key, a.value);
  });
  return Object.entries(groups)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

/* ---------------- Einkommen & Kosten ---------------- */

export function sortedPayslips(list: Payslip[]) {
  return [...list].sort((a, b) => a.month.localeCompare(b.month));
}
export function avgNet(d: AppData, n = 3) {
  const last = sortedPayslips(d.payslips).slice(-n);
  if (!last.length) return 0;
  return last.reduce((s, p) => s + p.net, 0) / last.length;
}
export function avgGross(d: AppData, n = 3) {
  const last = sortedPayslips(d.payslips).slice(-n);
  if (!last.length) return 0;
  return last.reduce((s, p) => s + p.gross, 0) / last.length;
}
/** Ist der Vertrag am Stichtag noch aktiv? Verträge mit „Endet endgültig zum“ zählen danach nicht mehr. */
export function isContractActive(c: Contract, at: Date = new Date()) {
  if (!c.endsOn) return true;
  const last = new Date(c.endsOn + 'T23:59:59');
  return Number.isNaN(last.getTime()) || at <= last;
}
export function activeContracts(contracts: Contract[], at: Date = new Date()) {
  return contracts.filter((c) => isContractActive(c, at));
}
export function monthlyFixedCosts(d: AppData, at: Date = new Date()) {
  return activeContracts(d.contracts, at).reduce((s, c) => s + toMonthly(c.amount, c.interval), 0);
}
/** Verträge, die ab heute bis zum Stichtag wegfallen, und das neue Budget danach */
export function budgetChange(contracts: Contract[], at: Date) {
  const now = new Date();
  const active = activeContracts(contracts, now);
  const ending = active.filter((c) => !isContractActive(c, at));
  const before = active.reduce((s, c) => s + toMonthly(c.amount, c.interval), 0);
  const saved = ending.reduce((s, c) => s + toMonthly(c.amount, c.interval), 0);
  return { ending, before, after: before - saved, saved };
}
export function monthlyInsurancePremiums(d: AppData) {
  return d.insurances.reduce((s, i) => s + toMonthly(i.premium, i.interval), 0);
}
export function monthlySavingsPlans(d: AppData) {
  return d.positions.reduce((s, p) => s + p.savingsPlan, 0);
}
export function monthlyPassiveIncome(d: AppData) {
  return d.assets.reduce((s, a) => s + a.monthlyIncome, 0);
}
export function cashflow(d: AppData) {
  const income = avgNet(d) + monthlyPassiveIncome(d);
  const fixed = monthlyFixedCosts(d);
  const premiums = monthlyInsurancePremiums(d);
  const living = d.profile.monthlyLiving;
  const free = income - fixed - premiums - living;
  const investing = monthlySavingsPlans(d) + premiums;
  const savingsRate = income > 0 ? (free + investing) / income : 0;
  return { income, fixed, premiums, living, free, investing, savingsRate };
}
export function costsByCategory(contracts: Contract[]) {
  const map: Record<string, number> = {};
  contracts.forEach((c) => (map[c.category] = (map[c.category] || 0) + toMonthly(c.amount, c.interval)));
  return Object.entries(map)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

export function parseNoticeMonths(s: string): number {
  const m = s.match(/(\d+)\s*(woche|monat|jahr|tag)/i);
  if (!m) return 0;
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  if (unit.startsWith('woche')) return n / 4.33;
  if (unit.startsWith('tag')) return n / 30;
  if (unit.startsWith('jahr')) return n * 12;
  return n;
}
/** Letzter Tag, an dem noch fristgerecht gekündigt werden kann */
export function cancelDeadline(c: Contract): Date | null {
  if (!c.endDate || c.endsOn) return null; // bereits gekündigt/abgegeben: keine Kündigungsfrist mehr
  const end = new Date(c.endDate);
  const months = parseNoticeMonths(c.noticePeriod || '');
  const d = new Date(end);
  d.setDate(d.getDate() - Math.round(months * 30.4));
  return d;
}
export function daysUntil(d: Date) {
  return Math.ceil((d.getTime() - Date.now()) / 86400000);
}

/* ---------------- Ziele ---------------- */

export function goalProjection(g: Goal) {
  const remaining = Math.max(0, g.target - g.current);
  const progress = g.target > 0 ? Math.min(1, g.current / g.target) : 0;
  const monthsNeeded = remaining === 0 ? 0 : g.monthly > 0 ? Math.ceil(remaining / g.monthly) : Infinity;
  const now = new Date();
  const eta = Number.isFinite(monthsNeeded) ? new Date(now.getFullYear(), now.getMonth() + monthsNeeded, 1) : null;
  let monthsLeft = Infinity;
  if (g.deadline) {
    const [y, m] = g.deadline.split('-').map(Number);
    monthsLeft = (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth());
  }
  const requiredMonthly = Number.isFinite(monthsLeft) && monthsLeft > 0 ? remaining / monthsLeft : remaining;
  const onTrack = remaining === 0 || (Number.isFinite(monthsNeeded) && monthsNeeded <= monthsLeft);
  return { remaining, progress, monthsNeeded, eta, monthsLeft, requiredMonthly, onTrack };
}

/* ---------------- Steuer (vereinfachte Schätzung) ---------------- */

/** Einkommensteuertarif § 32a EStG (Grundtabelle) */
export function incomeTaxTariff(zvE: number, year: number): number {
  const x = Math.floor(Math.max(0, zvE));
  if (year <= 2025) {
    if (x <= 12096) return 0;
    if (x <= 17443) {
      const y = (x - 12096) / 10000;
      return Math.floor((932.3 * y + 1400) * y);
    }
    if (x <= 68480) {
      const z = (x - 17443) / 10000;
      return Math.floor((176.64 * z + 2397) * z + 1015.13);
    }
    if (x <= 277825) return Math.floor(0.42 * x - 10911.92);
    return Math.floor(0.45 * x - 19246.67);
  }
  if (x <= 12348) return 0;
  if (x <= 17799) {
    const y = (x - 12348) / 10000;
    return Math.floor((914.51 * y + 1400) * y);
  }
  if (x <= 69878) {
    const z = (x - 17799) / 10000;
    return Math.floor((173.1 * z + 2397) * z + 1034.87);
  }
  if (x <= 277825) return Math.floor(0.42 * x - 11135.63);
  return Math.floor(0.45 * x - 19470.38);
}

function soli(est: number, married: boolean, year: number) {
  const limit = (year <= 2025 ? 19950 : 20350) * (married ? 2 : 1);
  if (est <= limit) return 0;
  return Math.min(est * 0.055, (est - limit) * 0.119);
}

export interface TaxResult {
  months: number;
  factor: number;
  gross: number;
  withheld: { incomeTax: number; soli: number; churchTax: number; partner: number; total: number };
  werbungskosten: { commute: number; homeOffice: number; equipment: number; training: number; other: number; total: number; used: number; pauschbetrag: boolean };
  vorsorge: { pension: number; healthCare: number; other: number; total: number };
  sonderausgaben: { churchTax: number; donations: number; other: number; total: number; used: number };
  zvE: number;
  zvEPartner: number;
  est: number;
  reduction35a: number;
  soli: number;
  churchTax: number;
  totalDue: number;
  refund: number;
  marginalRate: number;
  fromDocs: Record<string, number>;
}

export function taxForecast(d: AppData): TaxResult {
  const year = d.tax.year;
  // übernommene Steuerbelege aus dem Dokumenten-Eingang addieren
  const fromDocs: Record<string, number> = {};
  (d.documents ?? []).forEach((doc) => {
    if (doc.status === 'übernommen' && doc.tax && doc.tax.year === year) fromDocs[doc.tax.kind] = (fromDocs[doc.tax.kind] || 0) + doc.tax.amount;
  });
  const t: TaxSettings = {
    ...d.tax,
    donations: d.tax.donations + (fromDocs['Spende'] || 0),
    craftsmanLabor: d.tax.craftsmanLabor + (fromDocs['Handwerker'] || 0),
    householdServices: d.tax.householdServices + (fromDocs['Haushaltshilfe'] || 0),
    workEquipment: d.tax.workEquipment + (fromDocs['Arbeitsmittel'] || 0),
    training: d.tax.training + (fromDocs['Fortbildung'] || 0),
    otherWerbungskosten: d.tax.otherWerbungskosten + (fromDocs['Sonstige Werbungskosten'] || 0),
  };
  const slips = d.payslips.filter((p) => p.month.startsWith(String(year)));
  const months = new Set(slips.map((p) => p.month)).size;
  // Hochrechnung: fehlende Monate mit dem Ø der letzten 3 Abrechnungen auffüllen (Einmalzahlungen werden so nicht vervielfacht)
  const missing = t.extrapolate && months > 0 && months < 12 ? 12 - months : 0;
  const factor = months > 0 ? (months + missing) / months : 1;
  const recent = sortedPayslips(slips).slice(-3);
  const sum = (k: keyof Payslip) => {
    const actual = slips.reduce((s, p) => s + (Number(p[k]) || 0), 0);
    const avg = recent.length ? recent.reduce((s, p) => s + (Number(p[k]) || 0), 0) / recent.length : 0;
    return actual + missing * avg;
  };

  const gross = sum('gross');
  const withheldIncome = sum('incomeTax');
  const withheldSoli = sum('soli');
  const withheldChurch = sum('churchTax');
  const partnerWithheld = t.married ? t.partnerWithheld : 0;

  // Werbungskosten
  const kmRate = year <= 2025 ? (km: number) => Math.min(km, 20) * 0.3 + Math.max(0, km - 20) * 0.38 : (km: number) => km * 0.38;
  const commute = kmRate(t.commuteKm) * t.commuteDays;
  const homeOffice = Math.min(t.homeOfficeDays, 210) * 6;
  const wkTotal = commute + homeOffice + t.workEquipment + t.training + t.otherWerbungskosten;
  const wkUsed = Math.max(wkTotal, gross > 0 ? 1230 : 0);

  // Vorsorgeaufwendungen (vereinfachte Günstigerprüfung)
  const pension = sum('pension');
  const healthCare = sum('health') * 0.96 + sum('care');
  const otherVorsorge = Math.max(0, Math.min(sum('unemployment'), 1900 - healthCare));
  const vorsorge = pension + healthCare + otherVorsorge;

  // Sonderausgaben
  const pausch = t.married ? 72 : 36;
  const saTotal = withheldChurch + t.donations + t.otherSpecialExpenses;
  const saUsed = Math.max(saTotal, pausch);

  const zvE = Math.max(0, gross - wkUsed - vorsorge - saUsed);
  const zvEPartner = t.married ? t.partnerTaxableIncome : 0;

  let est = t.married ? 2 * incomeTaxTariff((zvE + zvEPartner) / 2, year) : incomeTaxTariff(zvE, year);
  const reduction35a = Math.min(t.craftsmanLabor * 0.2, 1200) + Math.min(t.householdServices * 0.2, 4000);
  est = Math.max(0, est - reduction35a);
  const soliDue = soli(est, t.married, year);
  const churchDue = t.churchMember ? est * (t.churchRate / 100) : 0;
  const totalDue = est + soliDue + churchDue;
  const withheldTotal = withheldIncome + withheldSoli + withheldChurch + partnerWithheld;

  // Grenzsteuersatz über +100 € numerisch
  const base = t.married ? (zvE + zvEPartner) / 2 : zvE;
  const mult = t.married ? 2 : 1;
  const marginalRate = (mult * (incomeTaxTariff(base + 50, year) - incomeTaxTariff(base - 50, year))) / (100 * mult) ;

  return {
    months,
    factor,
    gross,
    withheld: { incomeTax: withheldIncome, soli: withheldSoli, churchTax: withheldChurch, partner: partnerWithheld, total: withheldTotal },
    werbungskosten: { commute, homeOffice, equipment: t.workEquipment, training: t.training, other: t.otherWerbungskosten, total: wkTotal, used: wkUsed, pauschbetrag: wkTotal < 1230 },
    vorsorge: { pension, healthCare, other: otherVorsorge, total: vorsorge },
    sonderausgaben: { churchTax: withheldChurch, donations: t.donations, other: t.otherSpecialExpenses, total: saTotal, used: saUsed },
    zvE,
    zvEPartner,
    est,
    reduction35a,
    soli: soliDue,
    churchTax: churchDue,
    totalDue,
    refund: withheldTotal - totalDue,
    marginalRate,
    fromDocs,
  };
}
