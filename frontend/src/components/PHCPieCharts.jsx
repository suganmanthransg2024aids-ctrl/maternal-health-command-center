import { useEffect, useState } from 'react';
import { apiFetch } from '../api';

const HIGH_RISK = ['critical', 'very_high', 'high'];

/** Ranked bars: with more than 30 centres, a pie chart cannot be read. */
export default function PHCPieCharts({ user }) {
  const [centres, setCentres] = useState([]);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!user.full_access) return;
    apiFetch('/api/phc-analytics').then((r) => r.json()).then(setCentres).catch(() => {});
  }, [user]);

  if (!user.full_access || centres.length === 0) return null;

  const ranked = centres
    .map((c) => ({ ...c, highRisk: HIGH_RISK.reduce((sum, key) => sum + (c[key] || 0), 0) }))
    .sort((a, b) => b.total - a.total);
  const shown = showAll ? ranked : ranked.slice(0, 12);
  const widest = ranked[0].total || 1;

  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 className="text-base font-semibold">Mothers by health centre</h2>
        <div className="flex gap-4 text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ background: 'var(--ccmc-accent-fill)' }} />High risk
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ background: 'var(--ccmc-border-s)' }} />Other mothers
          </span>
        </div>
      </div>

      <ol className="mt-4 grid gap-x-10 gap-y-2.5 lg:grid-cols-2">
        {shown.map((c) => (
          <li key={c.phc_key} className="grid grid-cols-[9rem_1fr_auto] items-center gap-3 text-sm">
            <span className="truncate" title={c.phc_display}>{c.phc_display}</span>
            <span className="h-2 flex rounded-sm overflow-hidden" style={{ width: `${Math.max(2, (c.total / widest) * 100)}%` }}>
              <span style={{ width: `${(c.highRisk / (c.total || 1)) * 100}%`, background: 'var(--ccmc-accent-fill)' }} />
              <span className="flex-1" style={{ background: 'var(--ccmc-border-s)' }} />
            </span>
            <span className="tabular-nums text-right">
              {c.total.toLocaleString()}
              <span className="ml-2" style={{ color: 'var(--ccmc-text-hint)' }}>{c.highRisk.toLocaleString()} high risk</span>
            </span>
          </li>
        ))}
      </ol>
      {ranked.length > 12 && (
        <button onClick={() => setShowAll(!showAll)} className="btn-ghost mt-4">
          {showAll ? 'Show fewer' : `Show all ${ranked.length} centres`}
        </button>
      )}
    </section>
  );
}
