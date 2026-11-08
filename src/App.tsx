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

function Shell() {
  const { data } = useStore();
  const [page, setPage] = useState<Page>(() => (location.hash.slice(1) as Page) || 'overview');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem('finanzcockpit:theme') as 'light' | 'dark') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('finanzcockpit:theme', theme);
  }, [theme]);
  useEffect(() => {
    location.hash = page;
    window.scrollTo({ top: 0 });
    setMenu(false);
  }, [page]);
  useEffect(() => {
    const h = () => setPage((location.hash.slice(1) as Page) || 'overview');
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
        {view}
      </main>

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
