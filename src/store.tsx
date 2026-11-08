import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AppData, DocumentMeta } from './types';
import { IN_CLAUDE, capability, type CollRef, type Db, type UserCap } from './platform';
import { netWorth, uid } from './calc';

const KEY = 'finanzcockpit:v1';

const emptyTax = (year: number): AppData['tax'] => ({
  year,
  married: false,
  partnerTaxableIncome: 0,
  partnerWithheld: 0,
  churchMember: false,
  churchRate: 9,
  extrapolate: true,
  commuteKm: 0,
  commuteDays: 0,
  homeOfficeDays: 0,
  workEquipment: 0,
  training: 0,
  otherWerbungskosten: 0,
  donations: 0,
  craftsmanLabor: 0,
  householdServices: 0,
  otherSpecialExpenses: 0,
});

export function emptyData(): AppData {
  return {
    version: 1,
    profile: { name: '', monthlyLiving: 0, emergencyMonths: 3, apiKey: '' },
    payslips: [],
    positions: [],
    insurances: [],
    assets: [],
    contracts: [],
    goals: [],
    tax: emptyTax(new Date().getFullYear()),
    chat: [],
    history: [],
    documents: [],
  };
}

export function demoData(): AppData {
  const year = new Date().getFullYear();
  const months = Array.from({ length: new Date().getMonth() }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
  const payslips = months.map((m, i) => {
    const bonus = i === 5 ? 2400 : 0; // Urlaubsgeld im Juni
    const gross = 5200 + bonus;
    const pension = gross * 0.093;
    const health = gross * 0.0875;
    const care = gross * 0.018;
    const unemployment = gross * 0.013;
    const incomeTax = i === 5 ? 1648 : 846;
    const churchTax = incomeTax * 0.09;
    const net = gross - pension - health - care - unemployment - incomeTax - churchTax;
    return { id: uid(), month: m, employer: 'Muster GmbH', gross, incomeTax, soli: 0, churchTax: Math.round(churchTax * 100) / 100, pension: +pension.toFixed(2), health: +health.toFixed(2), care: +care.toFixed(2), unemployment: +unemployment.toFixed(2), net: +net.toFixed(2) };
  });
  const d: AppData = {
    version: 1,
    profile: { name: 'Alex', monthlyLiving: 900, emergencyMonths: 3, apiKey: '' },
    payslips,
    positions: [
      { id: uid(), name: 'Vanguard FTSE All-World', isin: 'IE00BK5BQT80', type: 'ETF', quantity: 210, buyPrice: 98.4, currentPrice: 141.2, savingsPlan: 400 },
      { id: uid(), name: 'iShares Core MSCI EM IMI', isin: 'IE00BKM4GZ66', type: 'ETF', quantity: 300, buyPrice: 29.1, currentPrice: 36.8, savingsPlan: 100 },
      { id: uid(), name: 'SAP SE', isin: 'DE0007164600', type: 'Aktie', quantity: 20, buyPrice: 132.0, currentPrice: 238.5, savingsPlan: 0 },
      { id: uid(), name: 'Allianz SE', isin: 'DE0008404005', type: 'Aktie', quantity: 15, buyPrice: 218.0, currentPrice: 342.1, savingsPlan: 0 },
    ],
    insurances: [
      { id: uid(), name: 'Kapitallebensversicherung', provider: 'Muster Leben AG', kind: 'Kapital-LV', surrenderValue: 18450, valueDate: `${year}-01-01`, premium: 100, interval: 'monatlich', maturity: '2041-12-01', expectedPayout: 42000 },
      { id: uid(), name: 'Betriebsrente', provider: 'Pensionskasse', kind: 'bAV', surrenderValue: 9200, valueDate: `${year}-01-01`, premium: 150, interval: 'monatlich', maturity: '2058-06-01', expectedPayout: 68000 },
    ],
    assets: [
      { id: uid(), name: 'Girokonto', category: 'Konto', value: 4200, debt: 0, monthlyIncome: 0 },
      { id: uid(), name: 'Tagesgeld', category: 'Tagesgeld', value: 9800, debt: 0, monthlyIncome: 0 },
      { id: uid(), name: 'Eigentumswohnung Leipzig (vermietet)', category: 'Immobilie', value: 240000, debt: 152000, monthlyIncome: 780 },
      { id: uid(), name: 'Beteiligung Bürgerwindpark', category: 'Beteiligung', value: 10000, debt: 0, monthlyIncome: 45 },
      { id: uid(), name: 'Auto', category: 'Fahrzeug', value: 14000, debt: 0, monthlyIncome: 0 },
    ],
    contracts: [
      { id: uid(), name: 'Miete inkl. NK', provider: 'Hausverwaltung Nord', category: 'Wohnen', amount: 1150, interval: 'monatlich', startDate: '2021-04-01', endDate: '', noticePeriod: '3 Monate', contractNo: 'MV-2021-114' },
      { id: uid(), name: 'Annuitätendarlehen ETW', provider: 'Sparkasse', category: 'Kredit', amount: 690, interval: 'monatlich', startDate: '2019-07-01', endDate: '2029-06-30', noticePeriod: '', contractNo: 'DA-77812' },
      { id: uid(), name: 'Haftpflicht', provider: 'HUK', category: 'Versicherung', amount: 58, interval: 'jährlich', startDate: '2020-01-01', endDate: `${year + 1}-01-01`, noticePeriod: '1 Monat', contractNo: 'PH-1234' },
      { id: uid(), name: 'Berufsunfähigkeit', provider: 'Alte Leipziger', category: 'Versicherung', amount: 72, interval: 'monatlich', startDate: '2018-03-01', endDate: '2058-03-01', noticePeriod: '1 Monat', contractNo: 'BU-55' },
      { id: uid(), name: 'Kfz-Versicherung', provider: 'Allianz', category: 'Versicherung', amount: 540, interval: 'jährlich', startDate: '2022-01-01', endDate: `${year + 1}-01-01`, noticePeriod: '1 Monat', contractNo: 'KFZ-8890' },
      { id: uid(), name: 'Strom', provider: 'Stadtwerke', category: 'Energie', amount: 78, interval: 'monatlich', startDate: '2024-02-01', endDate: `${year + 1}-01-31`, noticePeriod: '1 Monat', contractNo: 'ST-4411' },
      { id: uid(), name: 'Handyvertrag', provider: 'Telekom', category: 'Kommunikation', amount: 39.95, interval: 'monatlich', startDate: '2024-05-01', endDate: `${year + 1}-04-30`, noticePeriod: '1 Monat', contractNo: '' },
      { id: uid(), name: 'Internet', provider: 'Vodafone', category: 'Kommunikation', amount: 44.99, interval: 'monatlich', startDate: '2023-09-01', endDate: '', noticePeriod: '1 Monat', contractNo: '' },
      { id: uid(), name: 'Netflix', provider: 'Netflix', category: 'Abo', amount: 13.99, interval: 'monatlich', startDate: '2022-01-01', endDate: '', noticePeriod: '1 Monat', contractNo: '' },
      { id: uid(), name: 'Spotify', provider: 'Spotify', category: 'Abo', amount: 10.99, interval: 'monatlich', startDate: '2020-01-01', endDate: '', noticePeriod: '1 Monat', contractNo: '' },
      { id: uid(), name: 'Fitnessstudio', provider: 'FitX', category: 'Abo', amount: 24.99, interval: 'monatlich', startDate: '2023-01-01', endDate: `${year}-12-31`, noticePeriod: '1 Monat', contractNo: '' },
      { id: uid(), name: 'Amazon Prime', provider: 'Amazon', category: 'Abo', amount: 89.9, interval: 'jährlich', startDate: '2021-01-01', endDate: '', noticePeriod: '', contractNo: '' },
      { id: uid(), name: 'Deutschlandticket', provider: 'DB', category: 'Mobilität', amount: 63, interval: 'monatlich', startDate: '2025-01-01', endDate: '', noticePeriod: '1 Monat', contractNo: '' },
    ],
    goals: [
      { id: uid(), name: 'Notgroschen', emoji: '🛟', target: 15000, current: 9800, monthly: 300, deadline: `${year + 1}-12` },
      { id: uid(), name: 'Weltreise', emoji: '🌍', target: 12000, current: 3500, monthly: 250, deadline: `${year + 2}-06` },
      { id: uid(), name: 'Eigenkapital Eigenheim', emoji: '🏡', target: 80000, current: 22000, monthly: 600, deadline: `${year + 5}-12` },
    ],
    tax: { ...emptyTax(year), churchMember: true, churchRate: 9, commuteKm: 22, commuteDays: 120, homeOfficeDays: 90, workEquipment: 650, training: 400, donations: 250, craftsmanLabor: 1800 },
    chat: [],
    history: [],
    documents: [],
    demo: true,
  };
  // synthetische Historie für den Verlauf
  const nw = netWorth(d);
  d.history = Array.from({ length: 12 }, (_, i) => {
    const dt = new Date();
    dt.setMonth(dt.getMonth() - (11 - i));
    return { date: dt.toISOString().slice(0, 7), netWorth: Math.round(nw * (0.86 + i * 0.0127) + Math.sin(i) * 1500) };
  });
  return d;
}

export function normalize(parsed: Partial<AppData>): AppData {
  const base = emptyData();
  return { ...base, ...parsed, profile: { ...base.profile, ...parsed.profile }, tax: { ...base.tax, ...parsed.tax }, documents: parsed.documents ?? [] } as AppData;
}

function loadLocal(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normalize(JSON.parse(raw) as AppData);
  } catch {
    /* Browser-Speicher nicht verfügbar */
  }
  return demoData();
}

export type SyncState = 'loading' | 'saved' | 'saving' | 'error' | 'local';

interface Ctx {
  data: AppData;
  update: (fn: (d: AppData) => AppData) => void;
  replace: (d: AppData) => void;
  sync: SyncState;
  syncError: string;
}
const StoreCtx = createContext<Ctx | null>(null);

/** Speichern im Claude-Konto: ein Dokument für die Finanzdaten, eins je Beleg (privat, nur für dich sichtbar) */
function useClaudePersistence(data: AppData | null, setData: (d: AppData) => void, setPhase: (p: 'loading' | 'welcome' | 'ready') => void) {
  const coll = useRef<CollRef | null>(null);
  const last = useRef<{ app: string; docs: Map<string, string> }>({ app: '', docs: new Map() });
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [sync, setSync] = useState<SyncState>(IN_CLAUDE ? 'loading' : 'local');
  const [syncError, setSyncError] = useState('');

  // einmalig laden
  useEffect(() => {
    if (!IN_CLAUDE) return;
    let alive = true;
    const slow = setTimeout(() => alive && setSyncError('Die Verbindung zu Claude dauert länger als üblich …'), 10000);
    (async () => {
      const [db, user] = await Promise.all([capability<Db>('db'), capability<UserCap>('user')]);
      const uid = user ? await user.id() : null;
      if (!alive) return;
      if (!db || !uid) {
        clearTimeout(slow);
        setSync('local');
        setSyncError('Speichern im Claude-Konto ist in dieser Ansicht nicht möglich – deine Eingaben bleiben nur in diesem Browser.');
        setData(loadLocal());
        setPhase('ready');
        return;
      }
      coll.current = db.collection('data/users/' + uid);
      try {
        const snap = await coll.current.get();
        clearTimeout(slow);
        if (!alive) return;
        setSyncError('');
        const app = snap.docs.find((d) => d.id === 'app' && d.exists);
        const documents = snap.docs
          .filter((d) => d.id.startsWith('doc_') && d.exists)
          .map((d) => (d.data() as { meta: DocumentMeta }).meta)
          .filter(Boolean)
          .sort((a, b) => b.uploaded - a.uploaded);
        documents.forEach((doc) => last.current.docs.set(doc.id, JSON.stringify(doc)));
        if (app) {
          const state = (app.data() as { state: Partial<AppData> }).state;
          const d = normalize({ ...state, documents });
          last.current.app = JSON.stringify({ ...d, documents: undefined });
          setData(d);
          setPhase('ready');
        } else setPhase('welcome');
        setSync('saved');
      } catch (e) {
        clearTimeout(slow);
        setSync('error');
        setSyncError('Deine Daten konnten nicht aus Claude geladen werden. Bitte lade die Seite später neu.');
        void e;
      }
    })();
    return () => {
      alive = false;
      clearTimeout(slow);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Änderungen gebündelt speichern (eine Schreiboperation je Dokument nacheinander, nur bei Änderung)
  useEffect(() => {
    if (!IN_CLAUDE || !data || !coll.current) return;
    const t = setTimeout(() => {
      const c = coll.current!;
      const { documents, ...rest } = data;
      const state = { ...rest, chat: rest.chat.slice(-40) };
      const appStr = JSON.stringify({ ...data, documents: undefined });
      const jobs: (() => Promise<void>)[] = [];
      if (appStr !== last.current.app) {
        jobs.push(async () => {
          await c.doc('app').set({ v: 1, savedAt: Date.now(), state });
          last.current.app = appStr;
        });
      }
      const ids = new Set(documents.map((d) => d.id));
      documents.forEach((doc) => {
        const str = JSON.stringify(doc);
        if (last.current.docs.get(doc.id) !== str)
          jobs.push(async () => {
            await c.doc('doc_' + doc.id).set({ meta: doc });
            last.current.docs.set(doc.id, str);
          });
      });
      [...last.current.docs.keys()].filter((id) => !ids.has(id)).forEach((id) =>
        jobs.push(async () => {
          await c.doc('doc_' + id).delete();
          last.current.docs.delete(id);
        }),
      );
      if (!jobs.length) return;
      setSync('saving');
      queue.current = queue.current.then(async () => {
        try {
          for (const job of jobs) await job();
          setSync('saved');
          setSyncError('');
        } catch (e) {
          const code = (e as { code?: string }).code;
          setSync('error');
          setSyncError(
            code === 'quota_exceeded'
              ? 'Der Speicherplatz ist voll. Lösche alte Dokumente oder Chatverläufe.'
              : code === 'revoked'
                ? 'Der Zugriff auf deine gespeicherten Daten wurde beendet. Bitte lade die Seite neu.'
                : 'Speichern fehlgeschlagen – deine letzte Änderung wird beim nächsten Mal erneut gespeichert.',
          );
        }
      });
    }, 900);
    return () => clearTimeout(t);
  }, [data]);

  return { sync, syncError };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setDataRaw] = useState<AppData | null>(() => (IN_CLAUDE ? null : loadLocal()));
  const [phase, setPhase] = useState<'loading' | 'welcome' | 'ready'>(IN_CLAUDE ? 'loading' : 'ready');
  const setData = (d: AppData) => setDataRaw(d);
  const { sync, syncError } = useClaudePersistence(phase === 'ready' ? data : null, setData, setPhase);

  // lokal: im Browser speichern (auch als Notfall-Kopie in Claude)
  useEffect(() => {
    if (!data || phase !== 'ready') return;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* Browser-Speicher nicht verfügbar */
    }
  }, [data, phase]);

  // monatlichen Snapshot des Nettovermögens festhalten
  useEffect(() => {
    if (!data || phase !== 'ready') return;
    const month = new Date().toISOString().slice(0, 7);
    const nw = Math.round(netWorth(data));
    const last = data.history[data.history.length - 1];
    if (!last || last.date !== month || last.netWorth !== nw) {
      setDataRaw((d) => (d ? { ...d, history: [...d.history.filter((h) => h.date !== month), { date: month, netWorth: nw }].slice(-60) } : d));
    }
  }, [data, phase]);

  if (phase === 'loading' || !data && phase !== 'welcome')
    return (
      <div className="splash">
        <div className="logo big">€</div>
        <p>Finanzcockpit wird geladen …</p>
        {syncError && <p className="muted small">{syncError}</p>}
      </div>
    );
  if (phase === 'welcome')
    return (
      <Welcome
        onStart={(d) => {
          setDataRaw(d);
          setPhase('ready');
        }}
      />
    );

  return (
    <StoreCtx.Provider value={{ data: data!, update: (fn) => setDataRaw((d) => (d ? fn(d) : d)), replace: (d) => setDataRaw(d), sync, syncError }}>
      {children}
    </StoreCtx.Provider>
  );
}

function Welcome({ onStart }: { onStart: (d: AppData) => void }) {
  const [name, setName] = useState('');
  return (
    <div className="splash welcome">
      <div className="logo big">€</div>
      <h1>Willkommen im Finanzcockpit</h1>
      <p className="muted">Dein persönlicher Überblick über Einkommen, Vermögen, Verträge, Steuern und Ziele. Deine Daten werden privat in deinem Claude-Konto gespeichert – nur du kannst sie sehen, am PC und am Handy.</p>
      <label className="welcome-name">
        <span>Wie heißt du?</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Dein Vorname" autoFocus />
      </label>
      <div className="btn-row center">
        <button className="btn primary" onClick={() => onStart({ ...emptyData(), profile: { ...emptyData().profile, name: name.trim() } })}>
          Mit meinen eigenen Daten starten
        </button>
        <button className="btn" onClick={() => onStart({ ...demoData(), profile: { ...demoData().profile, name: name.trim() || 'Alex' } })}>
          Erst mal Beispieldaten ansehen
        </button>
      </div>
      <p className="muted small">Die Beispieldaten kannst du jederzeit mit einem Klick löschen.</p>
    </div>
  );
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('StoreProvider fehlt');
  return c;
}

/** Hilfsfunktion für CRUD auf Listen */
export function useCollection<K extends 'payslips' | 'positions' | 'insurances' | 'assets' | 'contracts' | 'goals'>(key: K) {
  const { data, update } = useStore();
  type Item = AppData[K][number];
  return {
    items: data[key] as Item[],
    save: (item: Item) =>
      update((d) => {
        const list = d[key] as Item[];
        const exists = list.some((x) => x.id === item.id);
        return { ...d, [key]: exists ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item] };
      }),
    remove: (id: string) => update((d) => ({ ...d, [key]: (d[key] as Item[]).filter((x) => x.id !== id) })),
  };
}
