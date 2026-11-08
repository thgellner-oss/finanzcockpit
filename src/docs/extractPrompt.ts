export const PROMPT = `Lies dieses deutsche Finanzdokument aus und gib die Daten im vorgegebenen Format zurück.
- Wähle den passenden docType. Fülle nur den dazu passenden Abschnitt (payslip, insurance, contract, taxReceipt oder positions); alle anderen Abschnitte sind null.
- Beträge als Zahl in Euro (Punkt als Dezimaltrenner), Datumsangaben als YYYY-MM-DD. Unbekannte Werte: null. Erfinde keine Werte.
- Gehaltsabrechnung: nur Arbeitnehmeranteile der Sozialversicherung; net = Auszahlungsbetrag.
- Versicherung: surrenderValue = Rückkaufswert; expectedPayout = prognostizierte Ablauf-/Kapitalleistung.
- Rechnung von Handwerkern oder haushaltsnahen Diensten, Spendenquittungen, Arbeitsmittel oder Fortbildung: docType Steuerbeleg.
- tags: 1–4 kurze deutsche Schlagwörter.`;
