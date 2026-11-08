import { useEffect, useState } from 'react';
import { Modal } from './ui';

/**
 * Eigene Bestätigungs- und Hinweisdialoge statt confirm()/alert()
 * (in Claude sind die Browser-Dialoge gesperrt; so sehen sie überall gleich aus).
 */
type Ask = { kind: 'confirm' | 'info'; text: string; danger?: boolean; ok?: string; resolve: (v: boolean) => void };
let push: ((a: Ask) => void) | null = null;

export function confirmDialog(text: string, opts: { danger?: boolean; ok?: string } = {}): Promise<boolean> {
  return new Promise((resolve) => (push ? push({ kind: 'confirm', text, resolve, ...opts }) : resolve(false)));
}
export function infoDialog(text: string): Promise<boolean> {
  return new Promise((resolve) => (push ? push({ kind: 'info', text, resolve }) : resolve(true)));
}

export function DialogHost() {
  const [queue, setQueue] = useState<Ask[]>([]);
  useEffect(() => {
    push = (a) => setQueue((q) => [...q, a]);
    return () => {
      push = null;
    };
  }, []);
  const cur = queue[0];
  if (!cur) return null;
  const close = (v: boolean) => {
    cur.resolve(v);
    setQueue((q) => q.slice(1));
  };
  return (
    <Modal title={cur.kind === 'confirm' ? 'Bist du sicher?' : 'Hinweis'} onClose={() => close(false)}>
      <p style={{ marginTop: 0, lineHeight: 1.5 }}>{cur.text}</p>
      <div className="form-actions">
        {cur.kind === 'confirm' && (
          <button className="btn ghost" onClick={() => close(false)}>
            Abbrechen
          </button>
        )}
        <button className={`btn ${cur.danger ? 'danger-solid' : 'primary'}`} autoFocus onClick={() => close(true)}>
          {cur.ok ?? (cur.kind === 'confirm' ? 'Ja' : 'OK')}
        </button>
      </div>
    </Modal>
  );
}
