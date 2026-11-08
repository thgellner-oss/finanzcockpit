import { Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, Landmark, PiggyBank, Receipt, TrendingUp, Wallet } from 'lucide-react';
import { useStore } from '../store';
import { allocation, cashflow, eur, fmtMonth, goalProjection, netWorth, pct, taxForecast, totalDebt } from '../calc';
import { generateTips } from '../tips';
import { Badge, Card, CHART_COLORS, Progress, Stat } from '../ui';
import type { Page } from '../App';

export default function Overview({ go }: { go: (p: Page) => void }) {
  const { data } = useStore();
  const nw = netWorth(data);
  const alloc = allocation(data);
  const allocTotal = alloc.reduce((s, a) => s + a.value, 0);
  const cf = cashflow(data);
  const tax = taxForecast(data);
  const tips = generateTips(data).filter((t) => t.level !== 'gut').slice(0, 3);
  const hist = data.history;
  const change = hist.length > 1 ? hist[hist.length - 1].netWorth - hist[0].netWorth : 0;
  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';

  return (
    <div className="page">
      <div className="hero">
        <div>
          <p className="hero-greet">
            {greet}
            {data.profile.name ? `, ${data.profile.name}` : ''} 👋
          </p>
          <div className="hero-label">Dein Nettovermögen</div>
          <div className="hero-value">{eur(nw)}</div>
          {hist.length > 1 && (
            <div className={`hero-change ${change >= 0 ? 'pos' : 'neg'}`}>
              {change >= 0 ? '▲' : '▼'} {eur(Math.abs(change))} seit {fmtMonth(hist[0].date)}
            </div>
          )}
        </div>
        <div className="hero-chart">
          <ResponsiveContainer width="100%" height={140}>
            <AreaChart data={hist} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="nwg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fff" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#fff" stopOpacity={0} />
                </linearGradient>
              </defs>
              <Tooltip
                formatter={(v) => [eur(Number(v)), 'Nettovermögen']}
                labelFormatter={(l) => fmtMonth(String(l))}
                contentStyle={{ borderRadius: 10, border: 'none', boxShadow: '0 4px 16px rgba(0,0,0,.15)' }}
                cursor={{ stroke: 'rgba(255,255,255,.6)' }}
              />
              <XAxis dataKey="date" hide />
              <YAxis hide domain={['dataMin', 'dataMax']} />
              <Area isAnimationActive={false} type="monotone" dataKey="netWorth" stroke="#fff" strokeWidth={2} fill="url(#nwg)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="stats-row">
        <Stat icon={<Wallet size={16} />} label="Ø Netto-Einkommen" value={eur(cf.income)} hint="inkl. passiver Erträge / Monat" />
        <Stat icon={<Receipt size={16} />} label="Fixkosten" value={eur(cf.fixed + cf.premiums)} hint="Verträge & Vorsorge / Monat" />
        <Stat icon={<PiggyBank size={16} />} label="Sparquote" value={pct(cf.savingsRate)} tone={cf.savingsRate >= 0.15 ? 'pos' : cf.savingsRate < 0.05 ? 'neg' : undefined} hint={`${eur(cf.free)} frei / Monat`} />
        <Stat
          icon={<Landmark size={16} />}
          label={`Steuer ${data.tax.year}`}
          value={(tax.refund >= 0 ? '+' : '−') + eur(Math.abs(tax.refund))}
          tone={tax.refund >= 0 ? 'pos' : 'neg'}
          hint={tax.refund >= 0 ? 'erwartete Erstattung' : 'erwartete Nachzahlung'}
        />
      </div>

      <div className="grid-2">
        <Card title="Vermögensaufteilung" action={<button className="link" onClick={() => go('assets')}>Details <ArrowRight size={14} /></button>}>
          {alloc.length ? (
            <div className="donut-wrap">
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie isAnimationActive={false} data={alloc} dataKey="value" nameKey="name" innerRadius={62} outerRadius={95} paddingAngle={2} stroke="var(--surface)" strokeWidth={2} cornerRadius={4}>
                    {alloc.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v, n) => [`${eur(Number(v))} (${pct(Number(v) / allocTotal)})`, String(n)]} />
                </PieChart>
              </ResponsiveContainer>
              <ul className="legend">
                {alloc.map((a, i) => (
                  <li key={a.name}>
                    <span className="dot" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                    <span>{a.name}</span>
                    <span className="num muted">{pct(a.value / allocTotal, 0)}</span>
                    <span className="num">{eur(a.value)}</span>
                  </li>
                ))}
                {totalDebt(data) > 0 && (
                  <li className="debt">
                    <span className="dot" style={{ background: 'var(--muted)' }} />
                    <span>Verbindlichkeiten</span>
                    <span />
                    <span className="num">−{eur(totalDebt(data))}</span>
                  </li>
                )}
              </ul>
            </div>
          ) : (
            <p className="muted">Erfasse Konten, Depot oder Immobilien, um deine Aufteilung zu sehen.</p>
          )}
        </Card>

        <Card title="Monatlicher Cashflow">
          <div className="flow">
            {[
              { label: 'Einnahmen', v: cf.income, cls: 'pos' },
              { label: 'Fixkosten (Verträge)', v: -cf.fixed },
              { label: 'Vorsorge-Beiträge', v: -cf.premiums },
              { label: 'Lebenshaltung', v: -cf.living },
            ].map((r) => (
              <div className="flow-row" key={r.label}>
                <span>{r.label}</span>
                <div className="flow-bar">
                  <div className={r.v >= 0 ? 'in' : 'out'} style={{ width: `${cf.income ? Math.min(100, (Math.abs(r.v) / cf.income) * 100) : 0}%` }} />
                </div>
                <span className={`num ${r.cls ?? ''}`}>{eur(r.v)}</span>
              </div>
            ))}
            <div className="flow-row total">
              <span>Frei verfügbar</span>
              <div />
              <span className={`num ${cf.free >= 0 ? 'pos' : 'neg'}`}>{eur(cf.free)}</span>
            </div>
            <p className="muted small">Davon fließen bereits {eur(cf.investing)} / Monat in Sparpläne & Vorsorge.</p>
          </div>
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Deine Ziele" action={<button className="link" onClick={() => go('goals')}>Alle Ziele <ArrowRight size={14} /></button>}>
          {data.goals.length === 0 && <p className="muted">Noch keine Ziele angelegt.</p>}
          <div className="goal-mini-list">
            {data.goals.slice(0, 4).map((g) => {
              const p = goalProjection(g);
              return (
                <div key={g.id} className="goal-mini">
                  <div className="goal-mini-head">
                    <span>
                      {g.emoji} {g.name}
                    </span>
                    <Badge tone={p.onTrack ? 'pos' : 'warn'}>{p.onTrack ? 'im Plan' : 'aufholen'}</Badge>
                  </div>
                  <Progress value={p.progress} tone={p.onTrack ? 'pos' : 'warn'} />
                  <div className="goal-mini-foot muted small">
                    {eur(g.current)} von {eur(g.target)} · {pct(p.progress, 0)}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card title="Finnys Hinweise für dich" action={<button className="link" onClick={() => go('assistant')}>Assistent <ArrowRight size={14} /></button>}>
          {tips.length === 0 ? (
            <p className="muted">Alles im grünen Bereich. 🎉</p>
          ) : (
            <ul className="tip-list">
              {tips.map((t) => (
                <li key={t.id} className={`tip ${t.level}`}>
                  <div className="tip-title">
                    <TrendingUp size={14} /> {t.title}
                  </div>
                  <div className="small">{t.text}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
