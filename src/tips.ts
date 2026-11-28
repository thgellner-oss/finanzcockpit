import type { AppData } from './types';
import {
  avgNet,
  activeContracts,
  cancelDeadline,
  cashflow,
  costsByCategory,
  daysUntil,
  eur,
  goalProjection,
  insuranceValue,
  liquidity,
  monthlyFixedCosts,
  netWorth,
  pct,
  portfolioCost,
  portfolioValue,
  taxForecast,
  toMonthly,
} from './calc';

export type TipLevel = 'gut' | 'hinweis' | 'wichtig';
export interface Tip {
  id: string;
  level: TipLevel;
  area: string;
  title: string;
  text: string;
}

/** Regelbasierte Analyse – funktioniert komplett offline */
export function generateTips(d: AppData): Tip[] {
  const tips: Tip[] = [];
  const cf = cashflow(d);
  const liq = liquidity(d);
  const monthlyNeed = monthlyFixedCosts(d) + d.profile.monthlyLiving + cf.premiums;

  // Notgroschen
  if (monthlyNeed > 0) {
    const months = liq / monthlyNeed;
    const target = d.profile.emergencyMonths;
    if (months < target)
      tips.push({ id: 'emergency', level: 'wichtig', area: 'Liquidität', title: 'Notgroschen aufstocken', text: `Deine liquiden Mittel (${eur(liq)}) decken ca. ${months.toFixed(1)} Monate Ausgaben. Ziel sind ${target} Monate ≈ ${eur(monthlyNeed * target)}. Baue die Lücke von ${eur(monthlyNeed * target - liq)} zuerst auf einem Tagesgeldkonto auf.` });
    else if (months > target * 2.5)
      tips.push({ id: 'cash-drag', level: 'hinweis', area: 'Liquidität', title: 'Viel Geld liegt ungenutzt', text: `Du hältst ${months.toFixed(1)} Monatsausgaben als Liquidität. Alles über ca. ${target}–6 Monate könnte (je nach Zielen) renditestärker angelegt werden.` });
    else tips.push({ id: 'emergency-ok', level: 'gut', area: 'Liquidität', title: 'Notgroschen steht', text: `${months.toFixed(1)} Monatsausgaben als Reserve – sehr solide.` });
  }

  // Sparquote
  if (cf.income > 0) {
    if (cf.savingsRate < 0.1)
      tips.push({ id: 'savings-low', level: 'wichtig', area: 'Cashflow', title: 'Sparquote unter 10 %', text: `Aktuell sparst/investierst du rund ${pct(cf.savingsRate)} deines Einkommens. Schau in „Verträge & Kosten“, welche Posten du reduzieren kannst – schon 100 € im Monat ergeben über 20 Jahre bei 5 % Rendite rund ${eur(100 * ((Math.pow(1 + 0.05 / 12, 240) - 1) / (0.05 / 12)))}.` });
    else if (cf.savingsRate >= 0.2) tips.push({ id: 'savings-good', level: 'gut', area: 'Cashflow', title: `Starke Sparquote: ${pct(cf.savingsRate)}`, text: 'Du legst mehr als 20 % deines Einkommens zurück. Damit bist du auf einem sehr guten Weg zum Vermögensaufbau.' });
    if (cf.free > 300 && cf.savingsRate < 0.3)
      tips.push({ id: 'free-cash', level: 'hinweis', area: 'Cashflow', title: `${eur(cf.free)} frei pro Monat`, text: 'Nach Fixkosten, Lebenshaltung und Sparplänen bleibt monatlich Geld übrig. Lege einen Teil automatisch per Dauerauftrag in einen Sparplan oder ein Ziel – was automatisch passiert, passiert zuverlässig.' });
  }

  // Abos
  const abos = activeContracts(d.contracts).filter((c) => c.category === 'Abo');
  const aboSum = abos.reduce((s, c) => s + toMonthly(c.amount, c.interval), 0);
  if (abos.length >= 3)
    tips.push({ id: 'abos', level: 'hinweis', area: 'Kosten', title: `${abos.length} Abos für ${eur(aboSum, 2)}/Monat`, text: `Das sind ${eur(aboSum * 12)} im Jahr. Prüfe, welche Abos du im letzten Monat wirklich genutzt hast – Rotation (z. B. nur ein Streamingdienst gleichzeitig) spart oft 30–50 %.` });

  // Kündigungsfristen
  d.contracts.forEach((c) => {
    const dl = cancelDeadline(c);
    if (!dl) return;
    const days = daysUntil(dl);
    if (days >= 0 && days <= 45)
      tips.push({ id: 'notice-' + c.id, level: 'wichtig', area: 'Verträge', title: `Kündigungsfrist: ${c.name}`, text: `Wenn du ${c.name} (${c.provider}) kündigen oder neu verhandeln willst, musst du das bis ${dl.toLocaleDateString('de-DE')} tun – noch ${days} Tage. Ein Vergleich lohnt sich besonders bei Strom, Kfz- und Handyverträgen.` });
  });
  const energy = activeContracts(d.contracts).filter((c) => !c.endsOn && (c.category === 'Energie' || c.name.toLowerCase().includes('kfz')));
  if (energy.length && new Date().getMonth() >= 9)
    tips.push({ id: 'switch-season', level: 'hinweis', area: 'Verträge', title: 'Wechselsaison nutzen', text: 'Kfz-Versicherungen laufen meist zum 1.1. – Stichtag zur Kündigung ist der 30.11. Auch Strom- und Gastarife lohnen einen jährlichen Vergleich.' });

  // Wohnkosten
  const housing = costsByCategory(activeContracts(d.contracts)).find((x) => x.name === 'Wohnen')?.value ?? 0;
  const net = avgNet(d);
  if (net > 0 && housing / net > 0.4)
    tips.push({ id: 'housing', level: 'hinweis', area: 'Kosten', title: 'Hohe Wohnkostenquote', text: `Wohnen kostet ${pct(housing / net)} deines Nettoeinkommens. Faustregel: max. ca. 30–35 %.` });

  // Depot
  const pv = portfolioValue(d);
  if (pv > 0) {
    const sorted = [...d.positions].sort((a, b) => b.quantity * b.currentPrice - a.quantity * a.currentPrice);
    const top = sorted[0];
    const topShare = (top.quantity * top.currentPrice) / pv;
    if (top.type !== 'ETF' && top.type !== 'Fonds' && topShare > 0.2)
      tips.push({ id: 'concentration', level: 'hinweis', area: 'Depot', title: 'Klumpenrisiko', text: `${top.name} macht ${pct(topShare)} deines Depots aus. Einzelwerte über 10–20 % erhöhen das Risiko deutlich.` });
    const single = d.positions.filter((p) => p.type === 'Aktie').reduce((s, p) => s + p.quantity * p.currentPrice, 0);
    if (single / pv < 0.3 && d.positions.some((p) => p.type === 'ETF'))
      tips.push({ id: 'diversified', level: 'gut', area: 'Depot', title: 'Breit gestreut', text: `${pct(1 - single / pv)} deines Depots stecken in breit gestreuten Produkten. Das ist eine robuste Basis.` });
    const gain = pv - portfolioCost(d);
    if (gain > 1000)
      tips.push({ id: 'freibetrag', level: 'hinweis', area: 'Steuern', title: 'Sparerpauschbetrag nutzen', text: `Du hast ${eur(gain)} Buchgewinn. Jährlich sind 1.000 € (Paare 2.000 €) Kapitalerträge steuerfrei – prüfe, ob dein Freistellungsauftrag richtig verteilt ist, und erwäge ggf. Gewinne steuerfrei zu realisieren und direkt wieder anzulegen.` });
  } else if (cf.free > 200) {
    tips.push({ id: 'start-invest', level: 'hinweis', area: 'Depot', title: 'Mit dem Investieren starten', text: 'Ein breit gestreuter ETF-Sparplan (z. B. auf einen Welt-Index) ist für viele ein einfacher Einstieg in den langfristigen Vermögensaufbau.' });
  }

  // Steuer
  const tax = taxForecast(d);
  if (tax.months > 0) {
    if (tax.refund > 100)
      tips.push({ id: 'tax-refund', level: 'gut', area: 'Steuern', title: `Voraussichtlich ${eur(tax.refund)} Erstattung`, text: `Für ${d.tax.year} schätzen wir eine Erstattung. Belege (Fahrtkosten, Arbeitsmittel, Fortbildung, Spenden, Handwerkerrechnungen) jetzt sammeln – die Abgabe lohnt sich.` });
    else if (tax.refund < -100)
      tips.push({ id: 'tax-pay', level: 'wichtig', area: 'Steuern', title: `Mögliche Nachzahlung ${eur(-tax.refund)}`, text: 'Die Schätzung ergibt eine Nachzahlung. Lege den Betrag zurück und prüfe, ob weitere Werbungskosten oder Sonderausgaben fehlen.' });
    if (tax.werbungskosten.pauschbetrag && tax.werbungskosten.total > 900)
      tips.push({ id: 'wk-close', level: 'hinweis', area: 'Steuern', title: 'Knapp unter dem Pauschbetrag', text: `Deine Werbungskosten (${eur(tax.werbungskosten.total)}) liegen knapp unter dem Arbeitnehmer-Pauschbetrag von 1.230 €. Jeder weitere Euro (z. B. Arbeitsmittel, Kontoführung, Fachliteratur) wirkt dann voll mit deinem Grenzsteuersatz von ${pct(tax.marginalRate, 0)}.` });
    if (d.tax.craftsmanLabor === 0)
      tips.push({ id: '35a', level: 'hinweis', area: 'Steuern', title: 'Handwerker & Haushaltshilfen absetzen', text: '20 % der Arbeitskosten (nicht Material) für Handwerker, Schornsteinfeger oder Haushaltshilfen mindern direkt die Steuer – auch Nebenkostenabrechnungen enthalten oft solche Posten.' });
  }

  // Ziele
  d.goals.forEach((g) => {
    const p = goalProjection(g);
    if (p.remaining === 0) tips.push({ id: 'goal-done-' + g.id, level: 'gut', area: 'Ziele', title: `${g.emoji} ${g.name} erreicht!`, text: 'Glückwunsch! Zeit für ein neues Ziel?' });
    else if (!p.onTrack)
      tips.push({ id: 'goal-' + g.id, level: 'hinweis', area: 'Ziele', title: `${g.emoji} ${g.name} hinkt hinterher`, text: `Um das Ziel bis zur Deadline zu erreichen, bräuchtest du ${eur(p.requiredMonthly)} statt ${eur(g.monthly)} pro Monat – oder du verschiebst das Zieldatum.` });
  });

  // Versicherungen / Vorsorge
  const hasBU = d.contracts.some((c) => /berufsunf|\bbu\b/i.test(c.name));
  if (!hasBU && d.payslips.length)
    tips.push({ id: 'bu', level: 'wichtig', area: 'Absicherung', title: 'Berufsunfähigkeit absichern?', text: 'Deine Arbeitskraft ist oft dein größtes Vermögen. Eine BU-Versicherung ist für Erwerbstätige eine der wichtigsten Versicherungen.' });
  const hasPH = d.contracts.some((c) => /haftpflicht/i.test(c.name));
  if (!hasPH)
    tips.push({ id: 'ph', level: 'wichtig', area: 'Absicherung', title: 'Privathaftpflicht fehlt', text: 'Eine private Haftpflichtversicherung kostet oft unter 80 € im Jahr und schützt vor existenzbedrohenden Schäden.' });
  if (insuranceValue(d) > 0 && d.insurances.some((i) => i.kind === 'Kapital-LV'))
    tips.push({ id: 'lv', level: 'hinweis', area: 'Vorsorge', title: 'Lebensversicherung nicht vorschnell kündigen', text: 'Alte Kapital-LVs haben oft hohe Garantiezinsen und steuerliche Vorteile. Vor Kündigung lieber Beitragsfreistellung oder Verkauf an einen Zweitmarkt prüfen.' });

  if (netWorth(d) > 0 && d.history.length > 1) {
    const first = d.history[0].netWorth;
    const last = d.history[d.history.length - 1].netWorth;
    if (last > first) tips.push({ id: 'trend', level: 'gut', area: 'Vermögen', title: 'Vermögen wächst', text: `Seit ${d.history[0].date} ist dein Nettovermögen um ${eur(last - first)} gestiegen.` });
  }

  const order: Record<TipLevel, number> = { wichtig: 0, hinweis: 1, gut: 2 };
  return tips.sort((a, b) => order[a.level] - order[b.level]);
}

/** Kompakte Zusammenfassung der Finanzlage als Kontext für die KI */
export function financialSnapshot(d: AppData): string {
  const cf = cashflow(d);
  const tax = taxForecast(d);
  const lines = [
    `Stand: ${new Date().toLocaleDateString('de-DE')}`,
    `Nettovermögen: ${eur(netWorth(d))}; Liquidität: ${eur(liquidity(d))}; Depot: ${eur(portfolioValue(d))} (Einstand ${eur(portfolioCost(d))}); Rückkaufswerte Versicherungen: ${eur(insuranceValue(d))}`,
    `Ø Netto (3 Monate): ${eur(avgNet(d))}; passives Einkommen: ${eur(cf.income - avgNet(d))}/Monat; Fixkosten: ${eur(cf.fixed)}/Monat; Versicherungsbeiträge Vorsorge: ${eur(cf.premiums)}/Monat; Lebenshaltung: ${eur(cf.living)}/Monat; frei: ${eur(cf.free)}/Monat; Sparquote: ${pct(cf.savingsRate)}`,
    `Depotpositionen: ${d.positions.map((p) => `${p.name} (${p.type}) ${eur(p.quantity * p.currentPrice)}, Sparplan ${eur(p.savingsPlan)}`).join('; ') || 'keine'}`,
    `Versicherungen mit Rückkaufswert: ${d.insurances.map((i) => `${i.name} (${i.kind}) RKW ${eur(i.surrenderValue)}, Beitrag ${eur(i.premium)} ${i.interval}, Ablauf ${i.maturity}`).join('; ') || 'keine'}`,
    `Weitere Vermögenswerte: ${d.assets.map((a) => `${a.name} (${a.category}) ${eur(a.value)}${a.debt ? `, Restschuld ${eur(a.debt)}` : ''}${a.monthlyIncome ? `, Ertrag ${eur(a.monthlyIncome)}/Monat` : ''}`).join('; ') || 'keine'}`,
    `Verträge: ${d.contracts.map((c) => `${c.name} [${c.category}] ${eur(c.amount, 2)} ${c.interval}${c.endDate ? `, Ende ${c.endDate}` : ''}${c.noticePeriod ? `, Frist ${c.noticePeriod}` : ''}${c.endsOn ? `, endet endgültig zum ${c.endsOn}` : ''}`).join('; ') || 'keine'}`,
    `Ziele: ${d.goals.map((g) => { const p = goalProjection(g); return `${g.name}: ${eur(g.current)} von ${eur(g.target)}, ${eur(g.monthly)}/Monat, Deadline ${g.deadline}, ${p.onTrack ? 'im Plan' : 'nicht im Plan'}`; }).join('; ') || 'keine'}`,
    `Steuerprognose ${d.tax.year}: ${tax.months} Abrechnungen erfasst, hochgerechnetes Brutto ${eur(tax.gross)}, zvE ${eur(tax.zvE)}, Grenzsteuersatz ${pct(tax.marginalRate, 0)}, ${tax.refund >= 0 ? 'Erstattung' : 'Nachzahlung'} ca. ${eur(Math.abs(tax.refund))}; Werbungskosten ${eur(tax.werbungskosten.total)}${d.tax.married ? ', zusammenveranlagt' : ''}`,
  ];
  return lines.join('\n');
}
