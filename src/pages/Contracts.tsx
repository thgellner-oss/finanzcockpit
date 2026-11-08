import { DocClip } from './Documents';
import { useState } from 'react';
import { AlarmClock, Car, CreditCard, Home, Phone, Shield, Tv, Zap, Package } from 'lucide-react';
import { useCollection } from '../store';
import { cancelDeadline, costsByCategory, daysUntil, eur, fmtDate, pct, toMonthly, toYearly } from '../calc';
import { Badge, Card, CrudTable, PageHeader, Stat, type FieldDef } from '../ui';
import type { Contract } from '../types';

const cats = ['Wohnen', 'Versicherung', 'Kredit', 'Abo', 'Mobilität', 'Kommunikation', 'Energie', 'Sonstiges'] as const;
const intervals = ['monatlich', 'vierteljährlich', 'halbjährlich', 'jährlich'] as const;
const icons: Record<string, typeof Home> = { Wohnen: Home, Versicherung: Shield, Kredit: CreditCard, Abo: Tv, Mobilität: Car, Kommunikation: Phone, Energie: Zap, Sonstiges: Package };

export const contractFields: FieldDef<Contract>[] = [
  { key: 'name', label: 'Bezeichnung', type: 'text' },
  { key: 'provider', label: 'Anbieter', type: 'text' },
  { key: 'category', label: 'Kategorie', type: 'select', options: cats },
  { key: 'contractNo', label: 'Vertragsnummer', type: 'text' },
  { key: 'amount', label: 'Betrag (€)', type: 'number' },
  { key: 'interval', label: 'Zahlweise', type: 'select', options: intervals },
  { key: 'startDate', label: 'Beginn', type: 'date' },
  { key: 'endDate', label: 'Laufzeitende / nächste Verlängerung', type: 'date' },
  { key: 'noticePeriod', label: 'Kündigungsfrist', type: 'text', placeholder: 'z. B. 3 Monate, 4 Wochen' },
  { key: 'note', label: 'Notiz', type: 'textarea' },
];

export default function Contracts() {
  const { items, save, remove } = useCollection('contracts');
  const [view, setView] = useState<'grob' | 'genau'>('grob');
  const [filter, setFilter] = useState<string>('Alle');
  const monthly = items.reduce((s, c) => s + toMonthly(c.amount, c.interval), 0);
  const byCat = costsByCategory(items);
  const upcoming = items
    .map((c) => ({ c, dl: cancelDeadline(c) }))
    .filter((x) => x.dl && daysUntil(x.dl) >= 0 && daysUntil(x.dl) <= 90)
    .sort((a, b) => a.dl!.getTime() - b.dl!.getTime());
  const shown = filter === 'Alle' ? items : items.filter((c) => c.category === filter);

  return (
    <div className="page">
      <PageHeader
        title="Verträge & laufende Kosten"
        subtitle="Versicherungen, Kredite, Miete und Abos – grob im Überblick oder genau im Detail."
        action={
          <div className="segmented">
            <button className={view === 'grob' ? 'on' : ''} onClick={() => setView('grob')}>Überblick</button>
            <button className={view === 'genau' ? 'on' : ''} onClick={() => setView('genau')}>Details</button>
          </div>
        }
      />
      <div className="stats-row">
        <Stat label="Pro Monat" value={eur(monthly)} />
        <Stat label="Pro Jahr" value={eur(monthly * 12)} />
        <Stat label="Verträge" value={String(items.length)} />
        <Stat label="Fristen in 90 Tagen" value={String(upcoming.length)} tone={upcoming.length ? 'neg' : undefined} />
      </div>

      {upcoming.length > 0 && (
        <Card title={<><AlarmClock size={16} /> Bald kündbar / Verlängerung</>}>
          <ul className="deadline-list">
            {upcoming.map(({ c, dl }) => {
              const d = daysUntil(dl!);
              return (
                <li key={c.id}>
                  <div><strong>{c.name}</strong> <span className="muted">· {c.provider}</span></div>
                  <div className="muted small">Kündigen bis {dl!.toLocaleDateString('de-DE')} (Frist {c.noticePeriod}) · Ende {fmtDate(c.endDate)}</div>
                  <Badge tone={d <= 30 ? 'neg' : 'warn'}>noch {d} Tage</Badge>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {view === 'grob' ? (
        <div className="cat-grid">
          {byCat.map((cat) => {
            const Icon = icons[cat.name] ?? Package;
            const list = items.filter((c) => c.category === cat.name);
            return (
              <button key={cat.name} className="cat-card" onClick={() => { setFilter(cat.name); setView('genau'); }}>
                <div className="cat-icon"><Icon size={20} /></div>
                <div className="cat-name">{cat.name}</div>
                <div className="cat-value">{eur(cat.value)}<span className="muted small"> / Monat</span></div>
                <div className="cat-bar"><div style={{ width: `${(cat.value / monthly) * 100}%` }} /></div>
                <div className="muted small">{list.length} {list.length === 1 ? 'Vertrag' : 'Verträge'} · {pct(cat.value / monthly, 0)} · {eur(cat.value * 12)}/Jahr</div>
              </button>
            );
          })}
          {byCat.length === 0 && <p className="muted">Noch keine Verträge – wechsle zu „Details“, um welche anzulegen.</p>}
        </div>
      ) : (
        <>
          <div className="chips">
            {['Alle', ...cats].map((c) => (
              <button key={c} className={`chip ${filter === c ? 'on' : ''}`} onClick={() => setFilter(c)}>{c}</button>
            ))}
          </div>
          <CrudTable
            title={filter === 'Alle' ? 'Alle Verträge' : filter}
            items={shown}
            fields={contractFields}
            onSave={save}
            onRemove={remove}
            addLabel="Vertrag"
            blank={() => ({ name: '', provider: '', category: filter === 'Alle' ? 'Abo' : (filter as Contract['category']), amount: 0, interval: 'monatlich' as const, startDate: '', endDate: '', noticePeriod: '', contractNo: '', note: '' })}
            columns={[
          { label: '', render: (c) => <DocClip entityId={c.id} /> },
              { label: 'Vertrag', render: (c) => (<div><strong>{c.name}</strong><div className="muted small">{c.provider}{c.contractNo && ` · Nr. ${c.contractNo}`}</div></div>) },
              { label: 'Kategorie', render: (c) => <Badge tone="info">{c.category}</Badge>, hideMobile: true },
              { label: 'Betrag', render: (c) => `${eur(c.amount, 2)}`, align: 'right' },
              { label: 'Zahlweise', render: (c) => c.interval, hideMobile: true },
              { label: '/ Jahr', render: (c) => eur(toYearly(c.amount, c.interval)), align: 'right', hideMobile: true },
              { label: 'Laufzeit bis', render: (c) => fmtDate(c.endDate), hideMobile: true },
              { label: 'Frist', render: (c) => c.noticePeriod || '–', hideMobile: true },
            ]}
            footer={
              <tfoot>
                <tr>
                  <td />
                  <td>Summe</td>
                  <td className="hide-m" />
                  <td className="right num">{eur(shown.reduce((s, c) => s + toMonthly(c.amount, c.interval), 0), 2)} / M</td>
                  <td className="hide-m" />
                  <td className="right num hide-m">{eur(shown.reduce((s, c) => s + toYearly(c.amount, c.interval), 0))}</td>
                  <td className="hide-m" colSpan={3} />
                </tr>
              </tfoot>
            }
          />
        </>
      )}
    </div>
  );
}
