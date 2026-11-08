import { DocClip } from './Documents';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useCollection } from '../store';
import { avgGross, avgNet, eur, fmtMonth, pct, sortedPayslips } from '../calc';
import { Card, CHART_COLORS, CrudTable, PageHeader, Stat, type FieldDef } from '../ui';
import type { Payslip } from '../types';
import { useStore } from '../store';

export const payslipFields: FieldDef<Payslip>[] = [
  { key: 'month', label: 'Abrechnungsmonat', type: 'month' },
  { key: 'employer', label: 'Arbeitgeber', type: 'text' },
  { key: 'gross', label: 'Gesamtbrutto', type: 'number' },
  { key: 'net', label: 'Auszahlung (Netto)', type: 'number' },
  { key: 'incomeTax', label: 'Lohnsteuer', type: 'number' },
  { key: 'soli', label: 'Solidaritätszuschlag', type: 'number' },
  { key: 'churchTax', label: 'Kirchensteuer', type: 'number' },
  { key: 'pension', label: 'Rentenversicherung (AN)', type: 'number' },
  { key: 'health', label: 'Krankenversicherung (AN)', type: 'number' },
  { key: 'care', label: 'Pflegeversicherung (AN)', type: 'number' },
  { key: 'unemployment', label: 'Arbeitslosenvers. (AN)', type: 'number' },
  { key: 'note', label: 'Notiz (z. B. Urlaubsgeld, Bonus)', type: 'text' },
];

export default function Income() {
  const { data } = useStore();
  const { items, save, remove } = useCollection('payslips');
  const sorted = sortedPayslips(items);
  const chart = sorted.slice(-12).map((p) => ({
    m: fmtMonth(p.month),
    Netto: Math.round(p.net),
    Steuern: Math.round(p.incomeTax + p.soli + p.churchTax),
    Sozialabgaben: Math.round(p.pension + p.health + p.care + p.unemployment),
  }));
  const year = String(new Date().getFullYear());
  const ytd = items.filter((p) => p.month.startsWith(year));
  const ytdGross = ytd.reduce((s, p) => s + p.gross, 0);
  const ytdNet = ytd.reduce((s, p) => s + p.net, 0);

  return (
    <div className="page">
      <PageHeader title="Einkommen" subtitle="Hinterlege deine Lohn- und Gehaltsabrechnungen – sie sind die Basis für Cashflow und Steuerprognose." />
      <div className="stats-row">
        <Stat label="Ø Brutto (3 Monate)" value={eur(avgGross(data))} />
        <Stat label="Ø Netto (3 Monate)" value={eur(avgNet(data))} />
        <Stat label={`Brutto ${year} bisher`} value={eur(ytdGross)} hint={`${ytd.length} Abrechnungen`} />
        <Stat label="Netto-Quote" value={pct(ytdGross ? ytdNet / ytdGross : 0)} hint="Anteil Auszahlung am Brutto" />
      </div>

      {chart.length > 0 && (
        <Card title="Wohin dein Brutto fließt">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--grid)" />
              <XAxis dataKey="m" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--muted)' }} />
              <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--muted)' }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} width={36} />
              <Tooltip formatter={(v) => eur(Number(v))} cursor={{ fill: 'var(--hover)' }} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} />
              <Bar isAnimationActive={false} dataKey="Netto" stackId="a" fill={CHART_COLORS[0]} stroke="var(--surface)" strokeWidth={1} />
              <Bar isAnimationActive={false} dataKey="Sozialabgaben" stackId="a" fill={CHART_COLORS[2]} stroke="var(--surface)" strokeWidth={1} />
              <Bar isAnimationActive={false} dataKey="Steuern" stackId="a" fill={CHART_COLORS[1]} stroke="var(--surface)" strokeWidth={1} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      )}

      <CrudTable
        title="Abrechnungen"
        items={[...sorted].reverse()}
        fields={payslipFields}
        onSave={save}
        onRemove={remove}
        addLabel="Abrechnung"
        empty="Noch keine Gehaltsabrechnung erfasst. Tipp: Die Werte findest du unten auf deiner Abrechnung (Gesamtbrutto, Steuern, SV-Beiträge, Auszahlung)."
        blank={() => {
          const last = sorted[sorted.length - 1];
          const next = last ? nextMonth(last.month) : new Date().toISOString().slice(0, 7);
          return last ? { ...last, month: next, note: '' } : { month: next, employer: '', gross: 0, incomeTax: 0, soli: 0, churchTax: 0, pension: 0, health: 0, care: 0, unemployment: 0, net: 0, note: '' };
        }}
        columns={[
          { label: '', render: (p) => <DocClip entityId={p.id} /> },
          { label: 'Monat', render: (p) => <strong>{fmtMonth(p.month)}</strong> },
          { label: 'Arbeitgeber', render: (p) => p.employer, hideMobile: true },
          { label: 'Brutto', render: (p) => eur(p.gross, 2), align: 'right' },
          { label: 'Steuern', render: (p) => eur(p.incomeTax + p.soli + p.churchTax, 2), align: 'right', hideMobile: true },
          { label: 'Sozialabg.', render: (p) => eur(p.pension + p.health + p.care + p.unemployment, 2), align: 'right', hideMobile: true },
          { label: 'Netto', render: (p) => <strong>{eur(p.net, 2)}</strong>, align: 'right' },
          { label: 'Notiz', render: (p) => <span className="muted">{p.note}</span>, hideMobile: true },
        ]}
      />
    </div>
  );
}

function nextMonth(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
