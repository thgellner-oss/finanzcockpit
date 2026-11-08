import { confirmDialog } from './dialogs';
import { useEffect, useState, type ReactNode } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { uid } from './calc';

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Card({ title, children, action, className = '' }: { title?: ReactNode; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <div className="card-head">
          {title && <h3>{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, tone, icon }: { label: string; value: string; hint?: ReactNode; tone?: 'pos' | 'neg' | 'neutral'; icon?: ReactNode }) {
  return (
    <div className="stat">
      <div className="stat-label">
        {icon && <span className="stat-icon">{icon}</span>}
        {label}
      </div>
      <div className={`stat-value ${tone ?? ''}`}>{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

export function Progress({ value, tone }: { value: number; tone?: 'pos' | 'warn' | 'neg' }) {
  return (
    <div className="progress">
      <div className={`progress-bar ${tone ?? ''}`} style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }} />
    </div>
  );
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'pos' | 'warn' | 'neg' | 'neutral' | 'info' }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className={`modal ${wide ? 'wide' : ''}`} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Schließen">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------- Schema-basiertes Formular ---------- */

export type FieldDef<T> = {
  key: keyof T & string;
  label: string;
  type: 'text' | 'number' | 'date' | 'month' | 'select' | 'textarea';
  options?: readonly string[];
  step?: string;
  placeholder?: string;
  full?: boolean;
  help?: string;
};

export function EntityForm<T extends { id: string }>({ fields, initial, onSave, onCancel, submitLabel = 'Speichern' }: { fields: FieldDef<T>[]; initial: T; onSave: (t: T) => void; onCancel: () => void; submitLabel?: string }) {
  const [v, setV] = useState<T>(initial);
  const set = (k: keyof T, val: unknown) => setV((x) => ({ ...x, [k]: val }));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(v);
      }}
    >
      <div className="form-grid">
        {fields.map((f) => {
          const val = v[f.key] as unknown as string | number;
          return (
            <label key={f.key} className={f.full || f.type === 'textarea' ? 'full' : ''}>
              <span>{f.label}</span>
              {f.type === 'select' ? (
                <select value={String(val ?? '')} onChange={(e) => set(f.key, e.target.value)}>
                  {f.options!.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea value={String(val ?? '')} onChange={(e) => set(f.key, e.target.value)} rows={3} />
              ) : (
                <input
                  type={f.type}
                  step={f.type === 'number' ? (f.step ?? '0.01') : undefined}
                  placeholder={f.placeholder}
                  value={val ?? ''}
                  onChange={(e) => set(f.key, f.type === 'number' ? (e.target.value === '' ? 0 : Number(e.target.value)) : e.target.value)}
                />
              )}
              {f.help && <small className="muted">{f.help}</small>}
            </label>
          );
        })}
      </div>
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Abbrechen
        </button>
        <button type="submit" className="btn primary">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

/* ---------- Generische Liste mit Bearbeiten ---------- */

export type Column<T> = { label: string; render: (t: T) => ReactNode; align?: 'right'; hideMobile?: boolean };

export function CrudTable<T extends { id: string }>({
  title,
  items,
  columns,
  fields,
  blank,
  onSave,
  onRemove,
  addLabel = 'Hinzufügen',
  empty,
  footer,
}: {
  title?: ReactNode;
  items: T[];
  columns: Column<T>[];
  fields: FieldDef<T>[];
  blank: () => Omit<T, 'id'>;
  onSave: (t: T) => void;
  onRemove: (id: string) => void;
  addLabel?: string;
  empty?: ReactNode;
  footer?: ReactNode;
}) {
  const [editing, setEditing] = useState<T | null>(null);
  return (
    <Card
      title={title}
      action={
        <button className="btn primary sm" onClick={() => setEditing({ ...(blank() as object), id: uid() } as T)}>
          <Plus size={16} /> {addLabel}
        </button>
      }
    >
      {items.length === 0 ? (
        <Empty>{empty ?? 'Noch keine Einträge – leg gleich los!'}</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {columns.map((c, i) => (
                  <th key={i} className={`${c.align === 'right' ? 'right' : ''} ${c.hideMobile ? 'hide-m' : ''}`}>
                    {c.label}
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.id} onDoubleClick={() => setEditing(it)}>
                  {columns.map((c, i) => (
                    <td key={i} className={`${c.align === 'right' ? 'right num' : ''} ${c.hideMobile ? 'hide-m' : ''}`}>
                      {c.render(it)}
                    </td>
                  ))}
                  <td className="row-actions">
                    <button className="icon-btn" onClick={() => setEditing(it)} aria-label="Bearbeiten">
                      <Pencil size={15} />
                    </button>
                    <button
                      className="icon-btn danger"
                      onClick={async () => (await confirmDialog('Diesen Eintrag wirklich löschen?', { danger: true, ok: 'Löschen' })) && onRemove(it.id)}
                      aria-label="Löschen"
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            {footer}
          </table>
        </div>
      )}
      {editing && (
        <Modal title={items.some((i) => i.id === editing.id) ? 'Eintrag bearbeiten' : 'Neuer Eintrag'} onClose={() => setEditing(null)}>
          <EntityForm
            fields={fields}
            initial={editing}
            onCancel={() => setEditing(null)}
            onSave={(t) => {
              onSave(t);
              setEditing(null);
            }}
          />
        </Modal>
      )}
    </Card>
  );
}

export const CHART_COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
