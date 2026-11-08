import { useRef } from 'react';
import { Download, Upload, RotateCcw, Trash2, ShieldCheck } from 'lucide-react';
import { demoData, emptyData, useStore } from '../store';
import { Card, PageHeader } from '../ui';
import type { AppData, Profile } from '../types';
import { clearFiles } from '../docs/fileStore';

export default function Settings() {
  const { data, update, replace } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => update((d) => ({ ...d, profile: { ...d.profile, [k]: v } }));

  const exportData = () => {
    const { profile, ...rest } = data;
    const blob = new Blob([JSON.stringify({ ...rest, profile: { ...profile, apiKey: '' } }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `finanzcockpit-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };
  const importData = async (f: File) => {
    try {
      const parsed = JSON.parse(await f.text()) as AppData;
      if (!parsed.version) throw new Error();
      const base = emptyData();
      replace({ ...base, ...parsed, profile: { ...base.profile, ...parsed.profile, apiKey: data.profile.apiKey }, tax: { ...base.tax, ...parsed.tax } });
      alert('Daten importiert ✅');
    } catch {
      alert('Die Datei konnte nicht gelesen werden.');
    }
  };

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

        <Card title="KI-Assistent (Claude)">
          <div className="form-grid">
            <label className="full">
              <span>Anthropic API-Schlüssel</span>
              <input type="password" placeholder="sk-ant-…" value={data.profile.apiKey} onChange={(e) => set('apiKey', e.target.value.trim())} autoComplete="off" />
              <small className="muted">Optional. Ohne Schlüssel arbeitet Finny im Offline-Modus mit regelbasierten Tipps. Der Schlüssel bleibt nur in diesem Browser gespeichert und wird nicht exportiert. Bei einer Frage wird eine Zusammenfassung deiner Finanzdaten an die Claude-API übertragen.</small>
            </label>
          </div>
        </Card>

        <Card title="Datensicherung">
          <p className="muted small"><ShieldCheck size={14} /> Alle Daten liegen ausschließlich lokal in deinem Browser. Exportiere sie regelmäßig als Backup.</p>
          <div className="btn-row">
            <button className="btn" onClick={exportData}><Download size={16} /> Exportieren</button>
            <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={16} /> Importieren</button>
            <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
          </div>
        </Card>

        <Card title="Zurücksetzen">
          <div className="btn-row">
            <button className="btn" onClick={() => confirm('Alle Daten durch Beispieldaten ersetzen?') && replace({ ...demoData(), profile: { ...demoData().profile, apiKey: data.profile.apiKey } })}><RotateCcw size={16} /> Beispieldaten laden</button>
            <button className="btn danger" onClick={() => confirm('Wirklich ALLE Daten löschen? Das kann nicht rückgängig gemacht werden.') && (clearFiles(), true) && replace({ ...emptyData(), profile: { ...emptyData().profile, apiKey: data.profile.apiKey } })}><Trash2 size={16} /> Alles löschen & neu starten</button>
          </div>
        </Card>
      </div>
    </div>
  );
}
