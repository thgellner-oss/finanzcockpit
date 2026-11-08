import { useEffect, useState } from 'react';
import { BarChart3, Briefcase, FileText, FolderOpen, Goal, Landmark, LayoutDashboard, Moon, Settings as Cog, ShieldCheck, Sparkles, Sun, Wallet } from 'lucide-react';
import { StoreProvider, useStore } from './store';
import { eur, netWorth } from './calc';
import Overview from './pages/Overview';
import Income from './pages/Income';
import Portfolio from './pages/Portfolio';
import Insurance from './pages/Insurance';
import Assets from './pages/Assets';
import Contracts from './pages/Contracts';
import Tax from './pages/Tax';
import Goals from './pages/Goals';
import Assistant from './pages/Assistant';
import Settings from './pages/Settings';
import Documents from './pages/Documents';
import { DialogHost } from './dialogs';
import FileViewerHost from './docs/FileViewer';
import { Cloud, CloudOff, Loader2 } from 'lucide-react';

export type Page = 'overview' | 'income' | 'portfolio' | 'insurance' | 'assets' | 'contracts' | 'tax' | 'goals' | 'assistant' | 'settings' | 'documents';

const NAV: { id: Page; label: string; icon: typeof Wallet; mobile?: boolean }[] = [
  { id: 'overview', label: 'Übersicht', icon: LayoutDashboard, mobile: true },
  { id: 'documents', label: 'Dokumente', icon: FolderOpen, mobile: true },
  { id: 'income', label: 'Einkommen', icon: Wallet },
  { id: 'portfolio', label: 'Depot', icon: BarChart3 },
  { id: 'insurance', label: 'Vorsorge', icon: ShieldCheck },
  { id: 'assets', label: 'Vermögen', icon: Briefcase, mobile: true },
  { id: 'contracts', label: 'Verträge & Kosten', icon: FileText, mobile: true },
  { id: 'tax', label: 'Steuer-Forecast', icon: Landmark },
  { id: 'goals', label: 'Ziele', icon: Goal },
  { id: 'assistant', label: 'Assistent', icon: Sparkles, mobile: true },
  { id: 'settings', label: 'Einstellungen', icon: Cog },
];

const PAGES: Page[] = ['overview', 'income', 'portfolio', 'insurance', 'assets', 'contracts', 'tax', 'goals', 'assistant', 'settings', 'documents'];
// „settings“ ist in Claude als Adresse reserviert, daher deutsche Namen für die Adresse
const toHash = (p: Page) => (p === 'settings' ? 'einstellungen' : p);
function fromHash(): Page {
  const h = location.hash.slice(1);
  const p = (h === 'einstellungen' ? 'settings' : h) as Page;
  return PAGES.includes(p) ? p : 'overview';
}
function safeGet(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

function SyncBadge({ sync, error }: { sync: string; error: string }) {
  if (sync === 'local' && !error) return null;
  const label = sync === 'saving' ? 'Speichere …' : sync === 'saved' ? 'In Claude gespeichert' : sync === 'error' ? 'Nicht gespeichert' : sync === 'local' ? 'Nur in diesem Browser' : 'Lade …';
  return (
    <div className={`sync-badge ${sync}`} title={error || label}>
      {sync === 'saving' || sync === 'loading' ? <Loader2 size={14} className="spin" /> : sync === 'saved' ? <Cloud size={14} /> : <CloudOff size={14} />}
      <span>{label}</span>
    </div>
  );
}

function Shell() {
  const { data, sync, syncError } = useStore();
  const [page, setPage] = useState<Page>(() => fromHash());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (safeGet('finanzcockpit:theme') as 'light' | 'dark') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('finanzcockpit:theme', theme);
    } catch {
      /* ignorieren */
    }
  }, [theme]);
  useEffect(() => {
    try {
      if (location.hash.slice(1) !== toHash(page)) location.hash = toHash(page);
    } catch {
      /* Adresse in manchen Ansichten nicht änderbar */
    }
    window.scrollTo({ top: 0 });
    setMenu(false);
  }, [page]);
  useEffect(() => {
    const h = () => setPage(fromHash());
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);

  const go = (p: Page) => setPage(p);
  const view = {
    overview: <Overview go={go} />,
    income: <Income />,
    portfolio: <Portfolio />,
    insurance: <Insurance />,
    assets: <Assets />,
    contracts: <Contracts />,
    tax: <Tax />,
    goals: <Goals />,
    assistant: <Assistant go={go} />,
    settings: <Settings />,
    documents: <Documents />,
  }[page];

  return (
    <div className="app">
      <aside className={`sidebar ${menu ? 'open' : ''}`}>
        <div className="brand">
          <div className="logo">€</div>
          <div>
            <div className="brand-name">Finanzcockpit</div>
            <div className="brand-sub">{eur(netWorth(data))}</div>
          </div>
        </div>
        <nav>
          {NAV.map((n) => (
            <button key={n.id} className={`nav-item ${page === n.id ? 'active' : ''}`} onClick={() => go(n.id)}>
              <n.icon size={18} />
              {n.label}
              {n.id === 'documents' && data.documents.some((d) => d.status === 'neu') && <span className="nav-count">{data.documents.filter((d) => d.status === 'neu').length}</span>}
            </button>
          ))}
        </nav>
        <SyncBadge sync={sync} error={syncError} />
        <button className="nav-item theme-toggle" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          {theme === 'dark' ? 'Heller Modus' : 'Dunkler Modus'}
        </button>
      </aside>
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}

      <main className="main">
        <header className="topbar">
          <button className="icon-btn" onClick={() => setMenu(true)} aria-label="Menü">☰</button>
          <span className="brand-name">Finanzcockpit</span>
          <button className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Theme">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </header>
        {syncError && sync !== 'saved' && <div className="sync-error">{syncError}</div>}
        {view}
      </main>
      <DialogHost />
      <FileViewerHost />

      <nav className="bottom-nav">
        {NAV.filter((n) => n.mobile).map((n) => (
          <button key={n.id} className={page === n.id ? 'active' : ''} onClick={() => go(n.id)}>
            <n.icon size={20} />
            <span>{n.label.split(' ')[0]}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
