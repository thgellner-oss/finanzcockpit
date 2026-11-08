import { DocClip } from './Documents';
import { useCollection } from '../store';
import { eur, fmtDate, toMonthly } from '../calc';
import { CrudTable, PageHeader, Stat, type FieldDef } from '../ui';
import type { Insurance as Ins } from '../types';

const kinds = ['Kapital-LV', 'Fondsgebundene LV', 'Private Rente', 'Riester', 'Rürup', 'bAV', 'Sonstige'] as const;
const intervals = ['monatlich', 'vierteljährlich', 'halbjährlich', 'jährlich'] as const;
export const insuranceFields: FieldDef<Ins>[] = [
  { key: 'name', label: 'Bezeichnung', type: 'text' },
  { key: 'provider', label: 'Versicherer', type: 'text' },
  { key: 'kind', label: 'Art', type: 'select', options: kinds },
  { key: 'surrenderValue', label: 'Rückkaufswert (€)', type: 'number', help: 'Steht in der jährlichen Standmitteilung' },
  { key: 'valueDate', label: 'Stand vom', type: 'date' },
  { key: 'premium', label: 'Beitrag (€)', type: 'number' },
  { key: 'interval', label: 'Zahlweise', type: 'select', options: intervals },
  { key: 'maturity', label: 'Ablauf / Rentenbeginn', type: 'date' },
  { key: 'expectedPayout', label: 'Prognostizierte Ablaufleistung (€)', type: 'number' },
];

export default function Insurance() {
  const { items, save, remove } = useCollection('insurances');
  const total = items.reduce((s, i) => s + i.surrenderValue, 0);
  const premiums = items.reduce((s, i) => s + toMonthly(i.premium, i.interval), 0);
  const payout = items.reduce((s, i) => s + i.expectedPayout, 0);
  return (
    <div className="page">
      <PageHeader title="Vorsorge & Lebensversicherungen" subtitle="Rückkaufswerte deiner Lebens- und Rentenversicherungen zählen zu deinem Vermögen." />
      <div className="stats-row">
        <Stat label="Rückkaufswerte gesamt" value={eur(total)} />
        <Stat label="Beiträge" value={eur(premiums)} hint="pro Monat" />
        <Stat label="Erwartete Ablaufleistungen" value={eur(payout)} hint="laut Prognose der Versicherer" />
        <Stat label="Verträge" value={String(items.length)} />
      </div>
      <CrudTable
        title="Verträge mit Rückkaufswert"
        items={items}
        fields={insuranceFields}
        onSave={save}
        onRemove={remove}
        addLabel="Vertrag"
        blank={() => ({ name: '', provider: '', kind: 'Kapital-LV' as const, surrenderValue: 0, valueDate: new Date().toISOString().slice(0, 10), premium: 0, interval: 'monatlich' as const, maturity: '', expectedPayout: 0 })}
        columns={[
          { label: '', render: (i) => <DocClip entityId={i.id} /> },
          { label: 'Vertrag', render: (i) => (<div><strong>{i.name}</strong><div className="muted small">{i.provider} · {i.kind}</div></div>) },
          { label: 'Rückkaufswert', render: (i) => <strong>{eur(i.surrenderValue)}</strong>, align: 'right' },
          { label: 'Stand', render: (i) => fmtDate(i.valueDate), hideMobile: true },
          { label: 'Beitrag', render: (i) => `${eur(i.premium, 2)} ${i.interval}`, align: 'right', hideMobile: true },
          { label: 'Ablauf', render: (i) => fmtDate(i.maturity), hideMobile: true },
          { label: 'Prognose', render: (i) => eur(i.expectedPayout), align: 'right', hideMobile: true },
        ]}
      />
    </div>
  );
}
