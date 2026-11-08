import { useCollection, useStore } from '../store';
import { eur, insuranceValue, netWorth, portfolioValue, totalDebt } from '../calc';
import { Badge, CrudTable, PageHeader, Stat, type FieldDef } from '../ui';
import type { Asset } from '../types';

const cats = ['Konto', 'Tagesgeld', 'Immobilie', 'Beteiligung', 'Edelmetall', 'Fahrzeug', 'Sonstiges'] as const;
const fields: FieldDef<Asset>[] = [
  { key: 'name', label: 'Bezeichnung', type: 'text', full: true },
  { key: 'category', label: 'Kategorie', type: 'select', options: cats },
  { key: 'value', label: 'Aktueller Wert (€)', type: 'number' },
  { key: 'debt', label: 'Zugeordnete Restschuld (€)', type: 'number', help: 'z. B. Immobilienkredit' },
  { key: 'monthlyIncome', label: 'Monatl. Ertrag (€)', type: 'number', help: 'Miete, Ausschüttung, Zinsen' },
  { key: 'note', label: 'Notiz', type: 'textarea' },
];

export default function Assets() {
  const { data } = useStore();
  const { items, save, remove } = useCollection('assets');
  const sum = items.reduce((s, a) => s + a.value, 0);
  const income = items.reduce((s, a) => s + a.monthlyIncome, 0);
  return (
    <div className="page">
      <PageHeader title="Vermögen" subtitle="Konten, Immobilien, Beteiligungen und alles Weitere – plus die Gesamtbilanz." />
      <div className="stats-row">
        <Stat label="Nettovermögen" value={eur(netWorth(data))} tone="pos" />
        <Stat label="Weitere Vermögenswerte" value={eur(sum)} />
        <Stat label="Verbindlichkeiten" value={eur(totalDebt(data))} tone={totalDebt(data) ? 'neg' : undefined} />
        <Stat label="Passive Erträge" value={eur(income)} hint="pro Monat" />
      </div>
      <div className="card balance">
        <div><span>Depot</span><strong>{eur(portfolioValue(data))}</strong></div>
        <div><span>+ Rückkaufswerte</span><strong>{eur(insuranceValue(data))}</strong></div>
        <div><span>+ Weitere Werte</span><strong>{eur(sum)}</strong></div>
        <div><span>− Schulden</span><strong>{eur(totalDebt(data))}</strong></div>
        <div className="eq"><span>= Nettovermögen</span><strong>{eur(netWorth(data))}</strong></div>
      </div>
      <CrudTable
        title="Vermögenswerte"
        items={items}
        fields={fields}
        onSave={save}
        onRemove={remove}
        addLabel="Vermögenswert"
        blank={() => ({ name: '', category: 'Konto' as const, value: 0, debt: 0, monthlyIncome: 0, note: '' })}
        columns={[
          { label: 'Bezeichnung', render: (a) => (<div><strong>{a.name}</strong>{a.note && <div className="muted small">{a.note}</div>}</div>) },
          { label: 'Kategorie', render: (a) => <Badge tone="info">{a.category}</Badge>, hideMobile: true },
          { label: 'Wert', render: (a) => eur(a.value), align: 'right' },
          { label: 'Restschuld', render: (a) => (a.debt ? <span className="neg">−{eur(a.debt)}</span> : '–'), align: 'right', hideMobile: true },
          { label: 'Netto', render: (a) => <strong>{eur(a.value - a.debt)}</strong>, align: 'right' },
          { label: 'Ertrag/M', render: (a) => (a.monthlyIncome ? eur(a.monthlyIncome) : '–'), align: 'right', hideMobile: true },
        ]}
      />
    </div>
  );
}
