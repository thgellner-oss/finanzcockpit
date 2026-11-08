import { confirmDialog } from '../dialogs';
import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useCollection } from '../store';
import { eur, fmtMonth, goalProjection, pct, uid } from '../calc';
import { Badge, EntityForm, Modal, PageHeader, Progress, type FieldDef } from '../ui';
import type { Goal } from '../types';

const fields: FieldDef<Goal>[] = [
  { key: 'emoji', label: 'Emoji', type: 'text' },
  { key: 'name', label: 'Ziel', type: 'text' },
  { key: 'target', label: 'Zielbetrag (€)', type: 'number' },
  { key: 'current', label: 'Bereits angespart (€)', type: 'number' },
  { key: 'monthly', label: 'Sparrate pro Monat (€)', type: 'number' },
  { key: 'deadline', label: 'Zieldatum', type: 'month' },
];

export default function Goals() {
  const { items, save, remove } = useCollection('goals');
  const [editing, setEditing] = useState<Goal | null>(null);
  const [deposit, setDeposit] = useState<Goal | null>(null);
  const [amount, setAmount] = useState(0);

  return (
    <div className="page">
      <PageHeader
        title="Ziele"
        subtitle="Was willst du dir leisten? Wir zeigen dir, ob du im Plan bist."
        action={<button className="btn primary" onClick={() => setEditing({ id: uid(), name: '', emoji: '🎯', target: 5000, current: 0, monthly: 200, deadline: '' })}><Plus size={16} /> Neues Ziel</button>}
      />
      <div className="goal-grid">
        {items.map((g) => {
          const p = goalProjection(g);
          return (
            <div key={g.id} className="card goal-card">
              <div className="goal-head">
                <span className="goal-emoji">{g.emoji}</span>
                <div className="grow">
                  <h3>{g.name}</h3>
                  <div className="muted small">{g.deadline ? `bis ${fmtMonth(g.deadline)}` : 'ohne Zieldatum'}</div>
                </div>
                <Badge tone={p.remaining === 0 ? 'pos' : p.onTrack ? 'pos' : 'warn'}>{p.remaining === 0 ? 'erreicht 🎉' : p.onTrack ? 'im Plan' : 'aufholen'}</Badge>
              </div>
              <div className="goal-amount">
                <strong>{eur(g.current)}</strong> <span className="muted">von {eur(g.target)}</span>
              </div>
              <Progress value={p.progress} tone={p.onTrack ? 'pos' : 'warn'} />
              <div className="goal-facts">
                <div><span className="muted small">Fortschritt</span><strong>{pct(p.progress, 0)}</strong></div>
                <div><span className="muted small">Sparrate</span><strong>{eur(g.monthly)}</strong></div>
                <div><span className="muted small">Voraussichtlich</span><strong>{p.remaining === 0 ? 'jetzt' : p.eta ? p.eta.toLocaleDateString('de-DE', { month: 'short', year: 'numeric' }) : 'nie'}</strong></div>
              </div>
              {!p.onTrack && p.remaining > 0 && g.deadline && (
                <p className="small warn-text">Für {fmtMonth(g.deadline)} bräuchtest du {eur(p.requiredMonthly)} / Monat (+{eur(p.requiredMonthly - g.monthly)}).</p>
              )}
              <div className="goal-actions">
                <button className="btn sm" onClick={() => { setDeposit(g); setAmount(g.monthly); }}>+ Einzahlung</button>
                <button className="icon-btn" onClick={() => setEditing(g)} aria-label="Bearbeiten"><Pencil size={15} /></button>
                <button className="icon-btn danger" onClick={async () => (await confirmDialog('Dieses Ziel löschen?', { danger: true, ok: 'Löschen' })) && remove(g.id)} aria-label="Löschen"><Trash2 size={15} /></button>
              </div>
            </div>
          );
        })}
        {items.length === 0 && <div className="empty">Noch keine Ziele – Notgroschen, Urlaub, Eigenheim? Leg dein erstes Ziel an!</div>}
      </div>

      {editing && (
        <Modal title={items.some((i) => i.id === editing.id) ? 'Ziel bearbeiten' : 'Neues Ziel'} onClose={() => setEditing(null)}>
          <EntityForm fields={fields} initial={editing} onCancel={() => setEditing(null)} onSave={(g) => { save(g); setEditing(null); }} />
        </Modal>
      )}
      {deposit && (
        <Modal title={`Einzahlung: ${deposit.name}`} onClose={() => setDeposit(null)}>
          <form onSubmit={(e) => { e.preventDefault(); save({ ...deposit, current: deposit.current + amount }); setDeposit(null); }}>
            <div className="form-grid">
              <label className="full"><span>Betrag (€)</span><input type="number" autoFocus value={amount || ''} onChange={(e) => setAmount(Number(e.target.value))} /></label>
            </div>
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setDeposit(null)}>Abbrechen</button>
              <button className="btn primary">Hinzufügen</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
