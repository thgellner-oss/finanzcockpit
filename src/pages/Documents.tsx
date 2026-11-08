import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { CheckCircle2, Eye, FileImage, FileText, Inbox, Loader2, Paperclip, Search, Sparkles, Trash2, UploadCloud } from 'lucide-react';
import { useStore } from '../store';
import { eur, fmtDate } from '../calc';
import { Badge, Card, EntityForm, Modal, PageHeader, Stat } from '../ui';
import type { Contract, DocType, DocumentMeta, Insurance, Payslip, Position, TaxReceiptKind } from '../types';
import { ACCEPT, applyEntity, applyPositions, applyTaxReceipt, draftEntity, importFile, reExtractWithAi, removeDocument } from '../docs/importer';
import { getFile, openFile } from '../docs/fileStore';
import { IN_CLAUDE } from '../platform';
import PdfPreview from '../docs/PdfPreview';
import { confirmDialog } from '../dialogs';
import { useAiAvailable } from '../ai';
import { payslipFields } from './Income';
import { insuranceFields } from './Insurance';
import { contractFields } from './Contracts';

const TYPES: DocType[] = ['Gehaltsabrechnung', 'Versicherung', 'Vertrag', 'Rechnung', 'Steuerbeleg', 'Depotauszug', 'Sonstiges'];
const TAX_KINDS: TaxReceiptKind[] = ['Spende', 'Handwerker', 'Haushaltshilfe', 'Arbeitsmittel', 'Fortbildung', 'Sonstige Werbungskosten'];
const TARGET: Partial<Record<DocType, string>> = { Gehaltsabrechnung: 'Einkommen', Versicherung: 'Vorsorge', Vertrag: 'Verträge', Rechnung: 'Verträge', Steuerbeleg: 'Steuer-Forecast', Depotauszug: 'Depot' };

type Job = { name: string; state: 'läuft' | 'fertig' | 'fehler'; msg?: string };

export default function Documents() {
  const { data, update } = useStore();
  const aiOn = !!useAiAvailable(data);
  const ai = { on: aiOn, apiKey: data.profile.apiKey };
  const [jobs, setJobs] = useState<Job[]>([]);
  const [drag, setDrag] = useState(false);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'Alle' | DocType>('Alle');
  const [statusFilter, setStatusFilter] = useState<'Alle' | DocumentMeta['status']>('Alle');
  const [reviewId, setReviewId] = useState<string | null>(null);
  const docs = data.documents;
  const review = docs.find((d) => d.id === reviewId) ?? null;

  async function handleFiles(files: FileList | File[]) {
    const list = Array.from(files);
    setJobs((j) => [...list.map((f) => ({ name: f.name, state: 'läuft' as const })), ...j].slice(0, 12));
    for (const f of list) {
      try {
        const { doc, warning } = await importFile(f, ai);
        update((d) => ({ ...d, documents: [doc, ...d.documents] }));
        setJobs((j) => j.map((x) => (x.name === f.name && x.state === 'läuft' ? { ...x, state: 'fertig', msg: warning || `erkannt als ${doc.docType}` } : x)));
        if (list.length === 1) setReviewId(doc.id);
      } catch (e) {
        setJobs((j) => j.map((x) => (x.name === f.name && x.state === 'läuft' ? { ...x, state: 'fehler', msg: (e as Error).message } : x)));
      }
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return docs.filter(
      (d) =>
        (typeFilter === 'Alle' || d.docType === typeFilter) &&
        (statusFilter === 'Alle' || d.status === statusFilter) &&
        (!q || [d.title, d.issuer, d.fileName, d.text, d.tags.join(' ')].join(' ').toLowerCase().includes(q)),
    );
  }, [docs, query, typeFilter, statusFilter]);

  const open = docs.filter((d) => d.status !== 'übernommen').length;
  const taxSum = docs.filter((d) => d.status === 'übernommen' && d.tax && d.tax.year === data.tax.year).reduce((s, d) => s + (d.tax?.amount ?? 0), 0);

  return (
    <div className="page">
      <PageHeader title="Dokumente & Belege" subtitle="Gehaltsabrechnungen, Versicherungspolicen, Verträge, Rechnungen und Steuerbelege hochladen – wir lesen sie aus und ordnen sie zu." />

      <div className="stats-row">
        <Stat label="Dokumente" value={String(docs.length)} />
        <Stat label="Zu prüfen" value={String(open)} tone={open ? 'neg' : undefined} hint="im Eingang" />
        <Stat label="Übernommen" value={String(docs.length - open)} tone="pos" />
        <Stat label={`Steuerbelege ${data.tax.year}`} value={eur(taxSum)} hint="fließen in den Forecast" />
      </div>

      <label className={`dropzone ${drag ? 'drag' : ''}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
        <input type="file" accept={ACCEPT} multiple hidden onChange={(e) => { if (e.target.files?.length) handleFiles(e.target.files); e.target.value = ''; }} />
        <UploadCloud size={36} />
        <strong>Dateien hierher ziehen oder klicken</strong>
        <span className="muted small">PDF, JPG oder PNG · auf dem Handy direkt fotografieren · mehrere Dateien gleichzeitig möglich</span>
        <span className="small">
          {aiOn ? (
            <Badge tone="pos"><Sparkles size={12} /> KI-Erkennung aktiv – auch Scans und Fotos</Badge>
          ) : (
            <Badge tone="neutral">Texterkennung für digitale PDFs · Scans und Fotos bitte von Hand ergänzen</Badge>
          )}
        </span>
      </label>

      {jobs.length > 0 && (
        <Card title="Verarbeitung" action={<button className="link" onClick={() => setJobs([])}>ausblenden</button>}>
          <ul className="job-list">
            {jobs.map((j, i) => (
              <li key={i}>
                {j.state === 'läuft' ? <Loader2 size={16} className="spin" /> : j.state === 'fertig' ? <CheckCircle2 size={16} className="pos" /> : <span className="neg">✕</span>}
                <span className="grow">{j.name}</span>
                <span className={`small ${j.state === 'fehler' ? 'neg' : 'muted'}`}>{j.state === 'läuft' ? 'wird gelesen …' : j.msg}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card
        title={<><Inbox size={16} /> Ablage</>}
        action={
          <div className="search">
            <Search size={15} />
            <input placeholder="Suchen in Titel, Absender, Inhalt …" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        }
      >
        <div className="chips" style={{ marginBottom: 8 }}>
          {(['Alle', ...TYPES] as const).map((t) => (
            <button key={t} className={`chip ${typeFilter === t ? 'on' : ''}`} onClick={() => setTypeFilter(t)}>
              {t}
            </button>
          ))}
        </div>
        <div className="chips" style={{ marginBottom: 14 }}>
          {(['Alle', 'neu', 'geprüft', 'übernommen'] as const).map((s) => (
            <button key={s} className={`chip ${statusFilter === s ? 'on' : ''}`} onClick={() => setStatusFilter(s)}>
              {s === 'Alle' ? 'Jeder Status' : s}
            </button>
          ))}
        </div>
        {filtered.length === 0 ? (
          <div className="empty">{docs.length ? 'Keine Treffer.' : 'Noch keine Dokumente. Lade deine erste Gehaltsabrechnung oder Versicherungs-Standmitteilung hoch.'}</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Dokument</th>
                  <th className="hide-m">Art</th>
                  <th className="hide-m">Datum</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((d) => (
                  <tr key={d.id} onDoubleClick={() => setReviewId(d.id)}>
                    <td>
                      <div className="doc-cell">
                        <span className="doc-icon">{d.mime === 'application/pdf' ? <FileText size={18} /> : <FileImage size={18} />}</span>
                        <div>
                          <strong>{d.title}</strong>
                          <div className="muted small">
                            {d.issuer || d.fileName}
                            {d.tags.length > 0 && ` · ${d.tags.join(', ')}`}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="hide-m"><Badge tone="info">{d.docType}</Badge></td>
                    <td className="hide-m">{fmtDate(d.date)}</td>
                    <td>
                      <Badge tone={d.status === 'übernommen' ? 'pos' : d.status === 'geprüft' ? 'info' : 'warn'}>{d.status}</Badge>
                    </td>
                    <td className="row-actions">
                      <button className="btn sm" onClick={() => setReviewId(d.id)}>{d.status === 'übernommen' ? 'Ansehen' : 'Prüfen'}</button>
                      <button className="icon-btn" onClick={() => openFile(d)} aria-label="Original öffnen"><Eye size={15} /></button>
                      <button
                        className="icon-btn danger"
                        aria-label="Löschen"
                        onClick={async () => {
                          if (!(await confirmDialog('Dieses Dokument löschen? Bereits übernommene Werte bleiben erhalten.', { danger: true, ok: 'Löschen' }))) return;
                          removeDocument(d);
                          update((x) => ({ ...x, documents: x.documents.filter((y) => y.id !== d.id) }));
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="disclaimer">{IN_CLAUDE ? 'Die Originaldateien werden privat im Finanzcockpit in deinem Claude-Konto gespeichert.' : 'Die Originaldateien werden nur in diesem Browser gespeichert (nicht im JSON-Export enthalten).'} Ausgelesene Werte bitte immer kurz prüfen.</p>

      {review && <ReviewDialog key={review.id + review.docType + review.extractedVia} doc={review} onClose={() => setReviewId(null)} />}
    </div>
  );
}

function ReviewDialog({ doc, onClose }: { doc: DocumentMeta; onClose: () => void }) {
  const { data, update } = useStore();
  const aiOn = !!useAiAvailable(data);
  const [url, setUrl] = useState('');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tax, setTax] = useState(doc.tax ?? { kind: 'Handwerker' as TaxReceiptKind, amount: Number((doc.draft as { amount?: number }).amount ?? 0), year: Number((doc.date || String(data.tax.year)).slice(0, 4)) });

  useEffect(() => {
    let u = '';
    getFile(doc).then((b) => {
      if (!b) return;
      setBlob(b);
      setUrl((u = URL.createObjectURL(b)));
    });
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [doc.id, doc.assetId]);

  const setDoc = (patch: Partial<DocumentMeta>) => update((d) => ({ ...d, documents: d.documents.map((x) => (x.id === doc.id ? { ...x, ...patch } : x)) }));
  const entity = draftEntity(doc, data);
  const positions = ((doc.draft as { positions?: Partial<Position>[] }).positions ?? []) as Partial<Position>[];

  async function aiAgain() {
    setBusy(true);
    setError('');
    try {
      const next = await reExtractWithAi(doc, { on: aiOn, apiKey: data.profile.apiKey });
      update((d) => ({ ...d, documents: d.documents.map((x) => (x.id === doc.id ? next : x)) }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const target = TARGET[doc.docType];
  const linkedLabel = doc.linked ? 'bereits übernommen – Änderungen aktualisieren den Eintrag' : '';

  return (
    <Modal title="Dokument prüfen" onClose={onClose} wide>
      <div className="review">
        <div className="review-preview">
          {!url || !blob ? <div className="empty">Lade Vorschau …</div> : doc.mime === 'application/pdf' ? <PdfPreview blob={blob} /> : <img src={url} alt={doc.fileName} />}
        </div>
        <div className="review-form">
          <div className="review-meta">
            <Badge tone={doc.extractedVia === 'KI' ? 'pos' : 'neutral'}>
              {doc.extractedVia === 'KI' ? <><Sparkles size={12} /> KI-erkannt</> : doc.extractedVia}
            </Badge>
            <Badge tone={doc.confidence >= 0.7 ? 'pos' : doc.confidence >= 0.4 ? 'warn' : 'neg'}>Sicherheit {Math.round(doc.confidence * 100)} %</Badge>
            {aiOn && (
              <button className="btn sm" disabled={busy} onClick={aiAgain}>
                {busy ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} Mit KI neu auslesen
              </button>
            )}
          </div>
          {error && <p className="neg small">{error}</p>}

          <div className="form-grid">
            <label>
              <span>Dokumentart</span>
              <select value={doc.docType} onChange={(e) => setDoc({ docType: e.target.value as DocType, status: 'neu', linked: undefined })}>
                {TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label>
              <span>Datum</span>
              <input type="date" value={doc.date} onChange={(e) => setDoc({ date: e.target.value })} />
            </label>
            <label>
              <span>Titel</span>
              <input value={doc.title} onChange={(e) => setDoc({ title: e.target.value })} />
            </label>
            <label>
              <span>Absender</span>
              <input value={doc.issuer} onChange={(e) => setDoc({ issuer: e.target.value })} />
            </label>
            <label className="full">
              <span>Schlagwörter (mit Komma getrennt)</span>
              <input value={doc.tags.join(', ')} onChange={(e) => setDoc({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} />
            </label>
          </div>

          <h4 className="section-title">
            {target ? <>Übernehmen nach „{target}“</> : 'Nur archivieren'} {linkedLabel && <span className="muted small"> · {linkedLabel}</span>}
          </h4>

          {doc.docType === 'Gehaltsabrechnung' && entity && !doc.linked && data.payslips.some((p) => p.id === entity.id) && (
            <p className="doc-note small">Für {(entity as Payslip).month} gibt es schon eine Abrechnung – sie wird durch dieses Dokument ersetzt.</p>
          )}
          {doc.docType === 'Gehaltsabrechnung' && entity && (
            <EntityForm fields={payslipFields} initial={entity as Payslip} submitLabel={doc.linked ? 'Aktualisieren' : 'In Einkommen übernehmen'} onCancel={onClose} onSave={(p) => { update((d) => applyEntity(d, doc, p)); onClose(); }} />
          )}
          {doc.docType === 'Versicherung' && entity && (
            <>
              {data.insurances.some((i) => i.id === entity.id) && !doc.linked && <p className="doc-note small">Passende Police gefunden: „{(entity as Insurance).name}“ – der Rückkaufswert wird aktualisiert.</p>}
              <EntityForm fields={insuranceFields} initial={entity as Insurance} submitLabel={doc.linked ? 'Aktualisieren' : 'In Vorsorge übernehmen'} onCancel={onClose} onSave={(i) => { update((d) => applyEntity(d, doc, i)); onClose(); }} />
            </>
          )}
          {(doc.docType === 'Vertrag' || doc.docType === 'Rechnung') && entity && (
            <EntityForm fields={contractFields} initial={entity as Contract} submitLabel={doc.linked ? 'Aktualisieren' : 'In Verträge übernehmen'} onCancel={onClose} onSave={(c) => { update((d) => applyEntity(d, doc, c)); onClose(); }} />
          )}
          {doc.docType === 'Steuerbeleg' && (
            <form onSubmit={(e) => { e.preventDefault(); update((d) => applyTaxReceipt(d, doc, tax)); onClose(); }}>
              <div className="form-grid">
                <label>
                  <span>Art</span>
                  <select value={tax.kind} onChange={(e) => setTax({ ...tax, kind: e.target.value as TaxReceiptKind })}>
                    {TAX_KINDS.map((k) => <option key={k}>{k}</option>)}
                  </select>
                </label>
                <label>
                  <span>Steuerjahr</span>
                  <input type="number" value={tax.year} onChange={(e) => setTax({ ...tax, year: Number(e.target.value) })} />
                </label>
                <label className="full">
                  <span>{tax.kind === 'Handwerker' || tax.kind === 'Haushaltshilfe' ? 'Arbeits- und Fahrtkosten inkl. MwSt. (€)' : 'Betrag (€)'}</span>
                  <input type="number" step="0.01" value={tax.amount || ''} onChange={(e) => setTax({ ...tax, amount: Number(e.target.value) })} />
                  <small className="muted">{tax.kind === 'Handwerker' || tax.kind === 'Haushaltshilfe' ? '20 % davon mindern direkt die Steuer. Material zählt nicht.' : 'Wird im Steuer-Forecast automatisch berücksichtigt.'}</small>
                </label>
              </div>
              <div className="form-actions">
                <button type="button" className="btn ghost" onClick={onClose}>Abbrechen</button>
                <button className="btn primary">{doc.status === 'übernommen' ? 'Aktualisieren' : 'Für Steuer übernehmen'}</button>
              </div>
            </form>
          )}
          {doc.docType === 'Depotauszug' && (
            <>
              {positions.length ? (
                <table className="calc-table">
                  <tbody>
                    {positions.map((p, i) => (
                      <tr key={i}>
                        <td>{p.name}<div className="muted small">{p.isin}</div></td>
                        <td className="right num">{p.quantity ?? '–'} Stk.</td>
                        <td className="right num">{p.currentPrice != null ? eur(p.currentPrice, 2) : '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="muted small">Keine Positionen erkannt. Depotauszüge werden mit der KI-Erkennung ausgelesen.</p>
              )}
              <div className="form-actions">
                <button className="btn ghost" onClick={onClose}>Schließen</button>
                <button className="btn primary" disabled={!positions.length} onClick={() => { update((d) => applyPositions(d, doc, positions)); onClose(); }}>Bestände im Depot aktualisieren</button>
              </div>
            </>
          )}
          {doc.docType === 'Sonstiges' && (
            <div className="form-actions">
              <button className="btn primary" onClick={() => { setDoc({ status: 'geprüft' }); onClose(); }}>Als geprüft ablegen</button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** Büroklammer-Symbol in den Fachbereichen: öffnet das verknüpfte Originaldokument */
export function DocClip({ entityId }: { entityId: string }) {
  const { data } = useStore();
  const doc = data.documents.find((d) => d.linked?.id === entityId);
  if (!doc) return null;
  return (
    <button className="icon-btn" title={`Beleg öffnen: ${doc.fileName}`} onClick={() => openFile(doc)}>
      <Paperclip size={15} />
    </button>
  );
}
