import type { ReactNode } from 'react';
import { Info } from 'lucide-react';
import { useStore } from '../store';
import { eur, pct, taxForecast } from '../calc';
import { Card, PageHeader, Stat } from '../ui';
import type { TaxSettings } from '../types';

export default function Tax() {
  const { data, update } = useStore();
  const t = data.tax;
  const r = taxForecast(data);
  const set = <K extends keyof TaxSettings>(k: K, v: TaxSettings[K]) => update((d) => ({ ...d, tax: { ...d.tax, [k]: v } }));
  const num = (k: keyof TaxSettings, label: string, help?: string) => (
    <label>
      <span>{label}</span>
      <input type="number" step="1" value={(t[k] as number) || ''} placeholder="0" onChange={(e) => set(k, Number(e.target.value) as never)} />
      {help && <small className="muted">{help}</small>}
    </label>
  );
  const years = Array.from(new Set([...data.payslips.map((p) => Number(p.month.slice(0, 4))), new Date().getFullYear()])).sort();

  return (
    <div className="page">
      <PageHeader title="Steuer-Forecast" subtitle="Schätzung deiner Erstattung auf Basis deiner Gehaltsabrechnungen und Absetzbeträge." />

      <div className={`refund-hero ${r.refund >= 0 ? 'pos' : 'neg'}`}>
        <div>
          <div className="hero-label">{r.refund >= 0 ? 'Voraussichtliche Erstattung' : 'Voraussichtliche Nachzahlung'} {t.year}</div>
          <div className="hero-value">{eur(Math.abs(r.refund))}</div>
          <div className="small">
            {r.months} von 12 Abrechnungen erfasst{r.factor > 1 && ` · restliche ${12 - r.months} Monate mit Ø der letzten Abrechnungen hochgerechnet`}
          </div>
        </div>
        <div className="refund-side">
          <div><span>Einbehalten</span><strong>{eur(r.withheld.total)}</strong></div>
          <div><span>Tatsächliche Steuer</span><strong>{eur(r.totalDue)}</strong></div>
          <div><span>Grenzsteuersatz</span><strong>{pct(r.marginalRate, 0)}</strong></div>
        </div>
      </div>

      <div className="grid-2">
        <Card title="Deine Angaben">
          <div className="form-grid">
            <label>
              <span>Steuerjahr</span>
              <select value={t.year} onChange={(e) => set('year', Number(e.target.value))}>
                {years.map((y) => <option key={y}>{y}</option>)}
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={t.extrapolate} onChange={(e) => set('extrapolate', e.target.checked)} />
              <span>Fehlende Monate hochrechnen</span>
            </label>
            <label className="check">
              <input type="checkbox" checked={t.churchMember} onChange={(e) => set('churchMember', e.target.checked)} />
              <span>Kirchensteuerpflichtig</span>
            </label>
            {t.churchMember && (
              <label>
                <span>Kirchensteuersatz</span>
                <select value={t.churchRate} onChange={(e) => set('churchRate', Number(e.target.value))}>
                  <option value={8}>8 % (BY, BW)</option>
                  <option value={9}>9 % (übrige Länder)</option>
                </select>
              </label>
            )}
            <label className="check full">
              <input type="checkbox" checked={t.married} onChange={(e) => set('married', e.target.checked)} />
              <span>Verheiratet / Zusammenveranlagung (Splitting)</span>
            </label>
            {t.married && (
              <>
                {num('partnerTaxableIncome', 'Zu versteuerndes Einkommen Partner:in (€)')}
                {num('partnerWithheld', 'Einbehaltene Steuern Partner:in (€)')}
              </>
            )}
          </div>

          {Object.keys(r.fromDocs).length > 0 && (
            <p className="doc-note small">
              📎 Aus Belegen übernommen und automatisch addiert: {Object.entries(r.fromDocs).map(([k, v]) => `${k} ${eur(v)}`).join(' · ')}
            </p>
          )}
          <h4 className="section-title">Werbungskosten</h4>
          <div className="form-grid">
            {num('commuteKm', 'Entfernung zur Arbeit (km, einfach)')}
            {num('commuteDays', 'Fahrten zur Arbeit (Tage)')}
            {num('homeOfficeDays', 'Homeoffice-Tage', 'Je 6 €, max. 210 Tage')}
            {num('workEquipment', 'Arbeitsmittel (€)', 'Laptop, Schreibtisch, Fachliteratur …')}
            {num('training', 'Fortbildung (€)')}
            {num('otherWerbungskosten', 'Sonstige (€)', 'Kontoführung, Bewerbung, Umzug …')}
          </div>

          <h4 className="section-title">Sonderausgaben & Steuerermäßigungen</h4>
          <div className="form-grid">
            {num('donations', 'Spenden (€)')}
            {num('otherSpecialExpenses', 'Weitere Sonderausgaben (€)', 'z. B. Rürup, Kinderbetreuung')}
            {num('craftsmanLabor', 'Handwerkerleistungen – Lohnanteil (€)', '20 % direkt von der Steuer, max. 1.200 €')}
            {num('householdServices', 'Haushaltsnahe Dienste (€)', '20 %, max. 4.000 €')}
          </div>
        </Card>

        <Card title="So wird gerechnet">
          <table className="calc-table">
            <tbody>
              <Row label="Bruttoarbeitslohn" v={r.gross} />
              <Row label={`− Werbungskosten${r.werbungskosten.pauschbetrag ? ' (Pauschbetrag)' : ''}`} v={-r.werbungskosten.used} sub={<>Fahrten {eur(r.werbungskosten.commute)} · Homeoffice {eur(r.werbungskosten.homeOffice)} · Sonstige {eur(r.werbungskosten.equipment + r.werbungskosten.training + r.werbungskosten.other)}</>} />
              <Row label="− Vorsorgeaufwendungen" v={-r.vorsorge.total} sub={<>Rente {eur(r.vorsorge.pension)} · Kranken/Pflege {eur(r.vorsorge.healthCare)}</>} />
              <Row label="− Sonderausgaben" v={-r.sonderausgaben.used} sub={<>Kirchensteuer {eur(r.sonderausgaben.churchTax)} · Spenden {eur(r.sonderausgaben.donations)}</>} />
              <Row label="= Zu versteuerndes Einkommen" v={r.zvE} strong />
              {t.married && <Row label="+ zvE Partner:in (Splitting)" v={r.zvEPartner} />}
              <Row label="Einkommensteuer (Tarif)" v={r.est + r.reduction35a} />
              {r.reduction35a > 0 && <Row label="− Ermäßigung § 35a" v={-r.reduction35a} />}
              <Row label="+ Solidaritätszuschlag" v={r.soli} />
              <Row label="+ Kirchensteuer" v={r.churchTax} />
              <Row label="= Steuerschuld" v={r.totalDue} strong />
              <Row label="Bereits einbehalten" v={r.withheld.total} sub={<>LSt {eur(r.withheld.incomeTax)} · Soli {eur(r.withheld.soli)} · KiSt {eur(r.withheld.churchTax)}{t.married ? ` · Partner:in ${eur(r.withheld.partner)}` : ''}</>} />
              <Row label={r.refund >= 0 ? '= Erstattung' : '= Nachzahlung'} v={Math.abs(r.refund)} strong tone={r.refund >= 0 ? 'pos' : 'neg'} />
            </tbody>
          </table>
          <div className="stats-row compact">
            <Stat label="Durchschnittssteuersatz" value={pct(r.gross ? r.totalDue / r.gross : 0)} />
            <Stat label="1.000 € mehr Werbungskosten" value={`≈ ${eur(1000 * r.marginalRate * (1 + (t.churchMember ? t.churchRate / 100 : 0)))}`} hint="zusätzliche Erstattung" />
          </div>
          <p className="disclaimer">
            <Info size={14} /> Vereinfachte Schätzung nach § 32a EStG ({t.year <= 2025 ? 'Tarif 2025' : 'Tarif 2026'}) ohne Kinderfreibeträge, Progressionsvorbehalt (z. B. Elterngeld, Kurzarbeit) und weitere Einkunftsarten. Keine Steuerberatung.
          </p>
        </Card>
      </div>
    </div>
  );
}

function Row({ label, v, sub, strong, tone }: { label: string; v: number; sub?: ReactNode; strong?: boolean; tone?: 'pos' | 'neg' }) {
  return (
    <tr className={strong ? 'strong' : ''}>
      <td>
        {label}
        {sub && <div className="muted small">{sub}</div>}
      </td>
      <td className={`right num ${tone ?? ''}`}>{eur(v)}</td>
    </tr>
  );
}
