import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useCollection } from '../store';
import { eur, pct } from '../calc';
import { Badge, Card, CHART_COLORS, CrudTable, PageHeader, Stat, type FieldDef } from '../ui';
import type { Position } from '../types';

const types = ['ETF', 'Aktie', 'Fonds', 'Anleihe', 'Krypto', 'Sonstiges'] as const;
const fields: FieldDef<Position>[] = [
  { key: 'name', label: 'Bezeichnung', type: 'text', full: true },
  { key: 'isin', label: 'ISIN / WKN', type: 'text' },
  { key: 'type', label: 'Art', type: 'select', options: types },
  { key: 'quantity', label: 'Stückzahl', type: 'number', step: '0.0001' },
  { key: 'buyPrice', label: 'Ø Kaufkurs (€)', type: 'number', step: '0.0001' },
  { key: 'currentPrice', label: 'Aktueller Kurs (€)', type: 'number', step: '0.0001', help: 'Kurs von deinem Broker oder z. B. finanzen.net übernehmen' },
  { key: 'savingsPlan', label: 'Sparplan pro Monat (€)', type: 'number' },
];

export default function Portfolio() {
  const { items, save, remove } = useCollection('positions');
  const value = items.reduce((s, p) => s + p.quantity * p.currentPrice, 0);
  const cost = items.reduce((s, p) => s + p.quantity * p.buyPrice, 0);
  const plan = items.reduce((s, p) => s + p.savingsPlan, 0);
  const byType = types
    .map((t) => ({ name: t, value: items.filter((p) => p.type === t).reduce((s, p) => s + p.quantity * p.currentPrice, 0) }))
    .filter((x) => x.value > 0);

  return (
    <div className="page">
      <PageHeader title="Depot" subtitle="Deine Wertpapiere auf einen Blick. Kurse kannst du jederzeit aktualisieren." />
      <div className="stats-row">
        <Stat label="Depotwert" value={eur(value)} />
        <Stat label="Einstandswert" value={eur(cost)} />
        <Stat label="Gewinn / Verlust" value={eur(value - cost)} tone={value >= cost ? 'pos' : 'neg'} hint={cost ? pct((value - cost) / cost) : undefined} />
        <Stat label="Sparpläne" value={eur(plan)} hint="pro Monat" />
      </div>
      <div className="grid-2-1">
        <CrudTable
          title="Positionen"
          items={items}
          fields={fields}
          onSave={save}
          onRemove={remove}
          addLabel="Position"
          blank={() => ({ name: '', isin: '', type: 'ETF' as const, quantity: 0, buyPrice: 0, currentPrice: 0, savingsPlan: 0 })}
          columns={[
            { label: 'Wertpapier', render: (p) => (<div><strong>{p.name}</strong><div className="muted small">{p.isin} · {p.type}</div></div>) },
            { label: 'Stück', render: (p) => p.quantity.toLocaleString('de-DE'), align: 'right', hideMobile: true },
            { label: 'Kurs', render: (p) => eur(p.currentPrice, 2), align: 'right', hideMobile: true },
            { label: 'Wert', render: (p) => <strong>{eur(p.quantity * p.currentPrice)}</strong>, align: 'right' },
            {
              label: 'G/V',
              align: 'right',
              render: (p) => {
                const g = (p.currentPrice - p.buyPrice) * p.quantity;
                const r = p.buyPrice ? p.currentPrice / p.buyPrice - 1 : 0;
                return <Badge tone={g >= 0 ? 'pos' : 'neg'}>{(g >= 0 ? '+' : '') + pct(r)}</Badge>;
              },
            },
          ]}
        />
        <Card title="Aufteilung nach Art">
          {byType.length ? (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie isAnimationActive={false} data={byType} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2} stroke="var(--surface)" strokeWidth={2} cornerRadius={4}>
                    {byType.map((_, i) => <Cell key={i} fill={CHART_COLORS[i]} />)}
                  </Pie>
                  <Tooltip formatter={(v) => eur(Number(v))} />
                </PieChart>
              </ResponsiveContainer>
              <ul className="legend">
                {byType.map((t, i) => (
                  <li key={t.name}><span className="dot" style={{ background: CHART_COLORS[i] }} /><span>{t.name}</span><span className="num muted">{pct(t.value / value, 0)}</span><span className="num">{eur(t.value)}</span></li>
                ))}
              </ul>
            </>
          ) : <p className="muted">Noch keine Positionen.</p>}
        </Card>
      </div>
    </div>
  );
}
