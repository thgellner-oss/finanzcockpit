export type Interval = 'monatlich' | 'vierteljährlich' | 'halbjährlich' | 'jährlich';

export interface Payslip {
  id: string;
  month: string; // YYYY-MM
  employer: string;
  gross: number;
  incomeTax: number; // Lohnsteuer
  soli: number;
  churchTax: number;
  pension: number; // RV-Beitrag Arbeitnehmer
  health: number; // KV-Beitrag Arbeitnehmer
  care: number; // PV-Beitrag Arbeitnehmer
  unemployment: number; // AV-Beitrag Arbeitnehmer
  net: number;
  note?: string;
}

export interface Position {
  id: string;
  name: string;
  isin: string;
  type: 'ETF' | 'Aktie' | 'Fonds' | 'Anleihe' | 'Krypto' | 'Sonstiges';
  quantity: number;
  buyPrice: number;
  currentPrice: number;
  savingsPlan: number; // monatliche Sparrate
}

export interface Insurance {
  id: string;
  name: string;
  provider: string;
  kind: 'Kapital-LV' | 'Fondsgebundene LV' | 'Private Rente' | 'Riester' | 'Rürup' | 'bAV' | 'Sonstige';
  surrenderValue: number; // Rückkaufswert
  valueDate: string;
  premium: number;
  interval: Interval;
  maturity: string; // Ablaufdatum
  expectedPayout: number;
}

export interface Asset {
  id: string;
  name: string;
  category: 'Immobilie' | 'Beteiligung' | 'Konto' | 'Tagesgeld' | 'Edelmetall' | 'Fahrzeug' | 'Sonstiges';
  value: number;
  debt: number; // zugeordnete Restschuld
  monthlyIncome: number; // z.B. Mieteinnahmen, Ausschüttungen
  note?: string;
}

export interface Contract {
  id: string;
  name: string;
  provider: string;
  category: 'Wohnen' | 'Versicherung' | 'Kredit' | 'Abo' | 'Mobilität' | 'Kommunikation' | 'Energie' | 'Sonstiges';
  amount: number;
  interval: Interval;
  startDate: string;
  endDate: string; // Laufzeitende / nächste Verlängerung
  noticePeriod: string; // z.B. "3 Monate"
  contractNo: string;
  endsOn?: string; // YYYY-MM-DD: Vertrag endet endgültig (gekündigt, Auto abgegeben) – danach zählt er nicht mehr zu den Kosten
  note?: string;
}

export interface Goal {
  id: string;
  name: string;
  emoji: string;
  target: number;
  current: number;
  monthly: number;
  deadline: string; // YYYY-MM
}

export interface TaxSettings {
  year: number;
  married: boolean;
  partnerTaxableIncome: number;
  partnerWithheld: number; // einbehaltene Steuern Partner (LSt+Soli+KiSt)
  churchMember: boolean;
  churchRate: number; // 8 oder 9 %
  extrapolate: boolean;
  commuteKm: number;
  commuteDays: number;
  homeOfficeDays: number;
  workEquipment: number;
  training: number;
  otherWerbungskosten: number;
  donations: number;
  craftsmanLabor: number; // §35a Handwerkerleistungen (Lohnanteil)
  householdServices: number; // §35a haushaltsnahe Dienstleistungen
  otherSpecialExpenses: number; // weitere Sonderausgaben
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  ts: number;
}

export interface Profile {
  name: string;
  monthlyLiving: number; // geschätzte variable Lebenshaltung
  emergencyMonths: number;
  apiKey: string;
}

export interface AppData {
  version: number;
  profile: Profile;
  payslips: Payslip[];
  positions: Position[];
  insurances: Insurance[];
  assets: Asset[];
  contracts: Contract[];
  goals: Goal[];
  tax: TaxSettings;
  chat: ChatMessage[];
  history: { date: string; netWorth: number }[];
  documents: DocumentMeta[];
  demo?: boolean; // true = Beispieldaten aktiv
}

export type DocType = 'Gehaltsabrechnung' | 'Versicherung' | 'Vertrag' | 'Rechnung' | 'Steuerbeleg' | 'Depotauszug' | 'Sonstiges';
export type TaxReceiptKind = 'Spende' | 'Handwerker' | 'Haushaltshilfe' | 'Arbeitsmittel' | 'Fortbildung' | 'Sonstige Werbungskosten';

export interface DocumentMeta {
  id: string;
  fileName: string;
  mime: string;
  size: number;
  uploaded: number;
  docType: DocType;
  title: string;
  issuer: string;
  date: string; // YYYY-MM-DD
  tags: string[];
  status: 'neu' | 'geprüft' | 'übernommen';
  extractedVia: 'Texterkennung' | 'KI' | 'manuell';
  confidence: number; // 0..1
  text: string; // ausgelesener Text für die Suche (gekürzt)
  draft: Record<string, unknown>; // ausgelesene, noch nicht übernommene Werte
  assetId?: string; // Datei-Ablage in Claude
  linked?: { collection: 'payslips' | 'insurances' | 'contracts' | 'positions'; id: string };
  tax?: { kind: TaxReceiptKind; amount: number; year: number };
}
