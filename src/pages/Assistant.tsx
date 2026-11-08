import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, Lightbulb, Send, Sparkles, Trash2 } from 'lucide-react';
import { useStore } from '../store';
import { generateTips, type Tip } from '../tips';

import { Badge, Card, PageHeader } from '../ui';
import type { ChatMessage } from '../types';
import type { Page } from '../App';
import { confirmDialog } from '../dialogs';
import { askClaude, useAiAvailable } from '../ai';
import { IN_CLAUDE } from '../platform';

const SUGGESTIONS = [
  'Wie kann ich meine Steuererstattung erhöhen?',
  'Wo kann ich bei meinen Fixkosten sparen?',
  'Erreiche ich meine Ziele – was sollte ich ändern?',
  'Ist mein Depot sinnvoll aufgestellt?',
  'Wie hoch sollte mein Notgroschen sein?',
];

const keywordMap: Record<string, string[]> = {
  Steuern: ['steuer', 'erstattung', 'werbungskosten', 'finanzamt'],
  Kosten: ['kosten', 'sparen', 'abo', 'fixkosten', 'ausgaben'],
  Verträge: ['vertrag', 'kündig', 'frist', 'versicherung'],
  Ziele: ['ziel', 'urlaub', 'reise', 'eigenheim'],
  Depot: ['depot', 'aktie', 'etf', 'invest', 'anlage'],
  Liquidität: ['notgroschen', 'reserve', 'liquid', 'tagesgeld'],
  Cashflow: ['sparquote', 'einkommen', 'gehalt', 'cashflow'],
  Absicherung: ['absicher', 'bu', 'haftpflicht', 'risiko'],
  Vorsorge: ['rente', 'vorsorge', 'lebensversicherung', 'altersvorsorge'],
};

function offlineAnswer(q: string, tips: Tip[]): string {
  const ql = q.toLowerCase();
  const areas = Object.entries(keywordMap)
    .filter(([, kws]) => kws.some((k) => ql.includes(k)))
    .map(([a]) => a);
  const relevant = areas.length ? tips.filter((t) => areas.includes(t.area)) : tips.filter((t) => t.level !== 'gut').slice(0, 3);
  if (!relevant.length) return 'Dazu habe ich anhand deiner Daten gerade keinen konkreten Hinweis. Ergänze ggf. weitere Daten, dann kann ich gezielter helfen.';
  return `Hier ist, was mir in deinen Daten auffällt:\n\n${relevant.map((t) => `- **${t.title}** – ${t.text}`).join('\n')}${IN_CLAUDE ? '' : '\n\n_Tipp: Mit einem Claude-API-Schlüssel (Einstellungen) beantworte ich auch individuelle Fragen ausführlich._'}`;
}

/** Minimaler Markdown-Renderer (fett, kursiv, Listen, Absätze) */
function Md({ text }: { text: string }) {
  const inline = (s: string): ReactNode[] =>
    s.split(/(\*\*[^*]+\*\*|_[^_]+_|`[^`]+`)/g).map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
      if (part.startsWith('_') && part.endsWith('_') && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>;
      if (part.startsWith('`') && part.endsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
      return part;
    });
  const blocks = text.split(/\n{2,}/);
  return (
    <>
      {blocks.map((b, i) => {
        const lines = b.split('\n');
        if (lines.every((l) => /^\s*([-*•]|\d+\.)\s/.test(l)))
          return <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*([-*•]|\d+\.)\s/, ''))}</li>)}</ul>;
        const h = b.match(/^#{1,4}\s+(.*)/);
        if (h) return <h4 key={i}>{inline(h[1])}</h4>;
        return <p key={i}>{lines.map((l, j) => <span key={j}>{inline(l)}{j < lines.length - 1 && <br />}</span>)}</p>;
      })}
    </>
  );
}

export default function Assistant({ go }: { go: (p: Page) => void }) {
  const { data, update } = useStore();
  const tips = generateTips(data);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const hasKey = !!useAiAvailable(data);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [data.chat.length, streaming]);

  const push = (m: ChatMessage) => update((d) => ({ ...d, chat: [...d.chat, m].slice(-100) }));

  async function send(q: string) {
    if (!q.trim() || busy) return;
    setInput('');
    const userMsg: ChatMessage = { role: 'user', content: q.trim(), ts: Date.now() };
    push(userMsg);
    if (!hasKey) {
      setTimeout(() => push({ role: 'assistant', content: offlineAnswer(q, tips), ts: Date.now() }), 350);
      return;
    }
    setBusy(true);
    setStreaming('');
    try {
      const history = [...data.chat, userMsg].map(({ role, content }) => ({ role, content }));
      const answer = await askClaude(data, history, (t) => setStreaming((s) => s + t));
      push({ role: 'assistant', content: answer, ts: Date.now() });
    } catch (e) {
      push({ role: 'assistant', content: `⚠️ ${(e as Error).message}`, ts: Date.now() });
    } finally {
      setStreaming('');
      setBusy(false);
    }
  }

  const icon = (t: Tip) => (t.level === 'gut' ? <CheckCircle2 size={16} /> : t.level === 'wichtig' ? <AlertTriangle size={16} /> : <Lightbulb size={16} />);

  return (
    <div className="page">
      <PageHeader title="Finny – dein Finanz-Assistent" subtitle="Regelmäßiger Check-up deiner Finanzen und Antworten auf deine Fragen." />
      <div className="grid-assistant">
        <Card className="chat-card" title={<><Sparkles size={16} /> Frag Finny</>} action={
          <div className="row gap">
            <Badge tone={hasKey ? 'pos' : 'neutral'}>{hasKey ? (IN_CLAUDE ? 'KI über Claude' : 'KI aktiv') : 'Offline-Modus'}</Badge>
            {data.chat.length > 0 && <button className="icon-btn" title="Verlauf löschen" onClick={async () => (await confirmDialog('Den Chatverlauf löschen?', { danger: true, ok: 'Löschen' })) && update((d) => ({ ...d, chat: [] }))}><Trash2 size={15} /></button>}
          </div>
        }>
          <div className="chat">
            {data.chat.length === 0 && (
              <div className="chat-empty">
                <div className="finny">🦉</div>
                <p>Hi! Ich bin Finny. Ich kenne deine Zahlen und gebe dir Tipps zu Steuern, Kosten, Zielen und Vermögensaufbau.</p>
                {!hasKey && (IN_CLAUDE ? <p className="muted small">Gerade kann ich nur mit Hinweisen aus deinem Check-up antworten.</p> : <p className="muted small">Im Offline-Modus antworte ich mit Hinweisen aus deinem Check-up. <button className="link" onClick={() => go('settings')}>Claude-API-Schlüssel hinterlegen</button> für freie Antworten.</p>)}
              </div>
            )}
            {data.chat.map((m, i) => (
              <div key={i} className={`msg ${m.role}`}>
                <div className="bubble">{m.role === 'assistant' ? <Md text={m.content} /> : m.content}</div>
              </div>
            ))}
            {busy && (
              <div className="msg assistant">
                <div className="bubble">{streaming ? <Md text={streaming} /> : <span className="typing"><i /><i /><i /></span>}</div>
              </div>
            )}
            <div ref={endRef} />
          </div>
          <div className="suggestions">
            {SUGGESTIONS.map((s) => <button key={s} className="chip" disabled={busy} onClick={() => send(s)}>{s}</button>)}
          </div>
          <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Stell eine Frage zu deinen Finanzen …" disabled={busy} />
            <button className="btn primary" disabled={busy || !input.trim()} aria-label="Senden"><Send size={16} /></button>
          </form>
        </Card>

        <Card title={`Dein Check-up (${tips.length})`}>
          <ul className="tip-list">
            {tips.map((t) => (
              <li key={t.id} className={`tip ${t.level}`}>
                <div className="tip-title">{icon(t)} {t.title} <span className="tip-area">{t.area}</span></div>
                <div className="small">{t.text}</div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <p className="disclaimer">Finny liefert allgemeine Finanzinformationen und ersetzt keine Anlage-, Steuer- oder Rechtsberatung.</p>
    </div>
  );
}
