import { useRef, useState } from 'react';
import { Download, Upload, RotateCcw, Trash2, ShieldCheck, Sparkles } from 'lucide-react';
import { demoData, emptyData, normalize, useStore } from '../store';
import { Card, PageHeader } from '../ui';
import type { AppData, Profile } from '../types';
import { clearFiles } from '../docs/fileStore';
import { confirmDialog, infoDialog } from '../dialogs';
import { IN_CLAUDE, capability, type DownloadsCap } from '../platform';

export default function Settings() {
  const { data, update, replace } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => update((d) => ({ ...d, profile: { ...d.profile, [k]: v } }));

  const exportData = async () => {
    const { profile, ...rest } = data;
    const json = JSON.stringify({ ...rest, profile: { ...profile, apiKey: '' } }, null, 2);
    const filename = `finanzcockpit-${new Date().toISOString().slice(0, 10)}.json`;
    if (IN_CLAUDE) {
      const downloads = await capability<DownloadsCap>('downloads');
      if (!downloads) return setMsg('Herunterladen ist in dieser Ansicht nicht möglich.');
      try {
        await downloads.save({ filename, data: json });
        setMsg('Sicherung gespeichert ✅');
      } catch (e) {
        const code = (e as { code?: string }).code;
        setMsg(code === 'declined' ? '' : 'Die Sicherung konnte nicht gespeichert werden.');
      }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.download = filename;
    a.click();
  };

  const importData = async (f: File) => {
    try {
      const parsed = JSON.parse(await f.text()) as AppData;
      if (!parsed.version) throw new Error();
      if (!(await confirmDialog('Die Sicherung ersetzt alle aktuellen Daten im Finanzcockpit. Fortfahren?', { ok: 'Ersetzen' }))) return;
      const d = normalize(parsed);
      replace({ ...d, profile: { ...d.profile, apiKey: data.profile.apiKey } });
      await infoDialog('Deine Daten wurden importiert ✅');
    } catch {
      await infoDialog('Die Datei konnte nicht gelesen werden. Bitte wähle eine Sicherung des Finanzcockpits (.json).');
    }
  };

  const keep = (d: AppData) => ({ ...d, profile: { ...d.profile, apiKey: data.profile.apiKey } });

  return (
    <div className="page">
      <PageHeader title="Einstellungen" subtitle="Profil, KI-Assistent und deine Daten." />
      <div className="grid-2">
        <Card title="Profil">
          <div className="form-grid">
            <label className="full"><span>Dein Vorname</span><input value={data.profile.name} onChange={(e) => set('name', e.target.value)} /></label>
            <label><span>Variable Lebenshaltung / Monat (€)</span><input type="number" value={data.profile.monthlyLiving || ''} onChange={(e) => set('monthlyLiving', Number(e.target.value))} /><small className="muted">Lebensmittel, Freizeit, Kleidung … (ohne Verträge)</small></label>
            <label><span>Notgroschen-Ziel (Monate)</span><input type="number" value={data.profile.emergencyMonths} onChange={(e) => set('emergencyMonths', Number(e.target.value))} /></label>
          </div>
        </Card>

        <Card title={<><Sparkles size={16} /> KI-Assistent</>}>
          {IN_CLAUDE ? (
            <p className="muted small">
              Finny und die Dokumentenerkennung nutzen dein Claude-Konto – du musst nichts einrichten. Beim ersten Mal fragt Claude, ob die Seite die KI verwenden darf. Für eine Antwort wird eine Zusammenfassung deiner Finanzdaten an Claude übermittelt; das zählt wie eine normale Chatnachricht zu deinem Claude-Kontingent.
            </p>
          ) : (
            <div className="form-grid">
              <label className="full">
                <span>Anthropic API-Schlüssel</span>
                <input type="password" placeholder="sk-ant-…" value={data.profile.apiKey} onChange={(e) => set('apiKey', e.target.value.trim())} autoComplete="off" />
                <small className="muted">Optional. Ohne Schlüssel arbeitet Finny im Offline-Modus mit regelbasierten Tipps. Der Schlüssel bleibt nur in diesem Browser gespeichert und wird nicht exportiert. Bei einer Frage wird eine Zusammenfassung deiner Finanzdaten an die Claude-API übertragen.</small>
              </label>
            </div>
          )}
        </Card>

        <Card title="Datensicherung">
          <p className="muted small">
            <ShieldCheck size={14} />{' '}
            {IN_CLAUDE
              ? 'Deine Daten werden automatisch und privat in deinem Claude-Konto gespeichert – nur du kannst sie sehen, auf jedem Gerät, auf dem du bei Claude angemeldet bist. Eine zusätzliche Sicherung als Datei ist trotzdem sinnvoll.'
              : 'Alle Daten liegen ausschließlich lokal in deinem Browser. Exportiere sie regelmäßig als Backup.'}
          </p>
          <div className="btn-row">
            <button className="btn" onClick={exportData}><Download size={16} /> Sicherung herunterladen</button>
            <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={16} /> Sicherung einspielen</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { if (e.target.files?.[0]) importData(e.target.files[0]); e.target.value = ''; }} />
          </div>
          {msg && <p className="small">{msg}</p>}
        </Card>

        <Card title="Zurücksetzen">
          <div className="btn-row">
            <button className="btn" onClick={async () => (await confirmDialog('Alle Daten durch Beispieldaten ersetzen?', { ok: 'Beispieldaten laden' })) && replace(keep(demoData()))}><RotateCcw size={16} /> Beispieldaten laden</button>
            <button
              className="btn danger"
              onClick={async () => {
                if (!(await confirmDialog('Wirklich ALLE Daten und Dokumente löschen? Das kann nicht rückgängig gemacht werden.', { danger: true, ok: 'Alles löschen' }))) return;
                await clearFiles(data.documents);
                replace(keep({ ...emptyData(), profile: { ...emptyData().profile, name: data.profile.name } }));
              }}
            >
              <Trash2 size={16} /> Alles löschen & neu starten
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
