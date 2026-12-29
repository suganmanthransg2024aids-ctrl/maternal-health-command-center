import { useEffect, useState, useCallback } from 'react';
import { pressable } from '../pressable';
import Dialog from './Dialog';
import { useTheme } from '../theme';
import {
  Activity, X, Users, ChevronRight, Search,
  BarChart2, PieChart as PieIcon, RefreshCw,
 TrendingUp, Filter, Table2,
} from 'lucide-react';
import { apiFetch } from '../api';

const API = '/api';

const GROUP_ORDER = [
  'Surgical','Obstetric','Fetal','Hemorrhage','Maternal',
  'Hypertensive','Metabolic','Blood','Cardiac','Neurological',
  'Infection','Renal','Hepatic','Respiratory','Autoimmune','Mental',
];

/* ── Polar / Arc helpers ─────────────────────────────────────────────────── */
function polar(cx, cy, r, deg) {
  const rad = (deg - 90) * Math.PI / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}
function arc(cx, cy, r, s, e) {
  if (e - s >= 360) e = s + 359.99;
  const p1 = polar(cx, cy, r, s), p2 = polar(cx, cy, r, e);
  return `M ${cx} ${cy} L ${p1.x} ${p1.y} A ${r} ${r} 0 ${e - s > 180 ? 1 : 0} 1 ${p2.x} ${p2.y} Z`;
}

/* ── Donut chart ─────────────────────────────────────────────────────────── */
function DonutChart({ factors, selected, onSelect }) {
  const [hov, setHov] = useState(null);
  const top = factors.slice(0, 14);
  const total = top.reduce((s, f) => s + f.total, 0) || 1;
  const slices = top.reduce((done, f) => {
    const s = done.at(-1)?.e ?? 0;
    return [...done, { ...f, s, e: s + (f.total / total) * 360 }];
  }, []);
  const active = hov ?? (selected ? slices.find(s => s.factor === selected) : null);
  return (
    <div className="flex gap-6 items-start flex-wrap">
      <div className="flex-shrink-0">
        <svg viewBox="0 0 220 220" width="220" height="220" style={{ overflow: 'visible' }}>
          {slices.map(sl => {
            const isSel = selected === sl.factor || hov?.factor === sl.factor;
            return (
              <path key={sl.factor} d={arc(110, 110, isSel ? 96 : 88, sl.s, sl.e)}
                fill={sl.color} opacity={isSel ? 1 : (hov || selected) ? 0.4 : 0.88}
                stroke="var(--ccmc-panel)" strokeWidth={2}
                style={{ cursor: 'pointer', transition: 'all 0.15s' }}
                onMouseEnter={() => setHov(sl)} onMouseLeave={() => setHov(null)}
                {...pressable(() => onSelect(selected === sl.factor ? null : sl.factor))} />
            );
          })}
          <circle cx="110" cy="110" r="54" fill="var(--ccmc-panel)" />
          {active ? (
            <>
              <text x="110" y="103" textAnchor="middle" fontSize="20" fontWeight="800"
                fill={active.color}>{active.total.toLocaleString()}</text>
              <text x="110" y="116" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--ccmc-text-hint)">
                {active.factor.length > 16 ? active.factor.slice(0, 15) + '…' : active.factor}
              </text>
              <text x="110" y="127" textAnchor="middle" fontSize="11" fill="var(--ccmc-text-hint)">
                {Math.round((active.total / total) * 100)}% of total
              </text>
            </>
          ) : (
            <>
              <text x="110" y="106" textAnchor="middle" fontSize="22" fontWeight="800"
                fill="var(--ccmc-text)">{total.toLocaleString()}</text>
              <text x="110" y="120" textAnchor="middle" fontSize="11" fill="var(--ccmc-text-hint)">patient-factor instances</text>
            </>
          )}
        </svg>
      </div>
      <div className="flex-1 grid grid-cols-2 gap-1 min-w-0 self-center">
        {slices.map(sl => {
          const isSel = selected === sl.factor;
          return (
            <button key={sl.factor} onClick={() => onSelect(isSel ? null : sl.factor)}
              className="flex items-center gap-2 text-left px-2 py-1.5 rounded-lg transition-all"
              style={{
                background: isSel ? `color-mix(in srgb, ${sl.color} 8%, transparent)` : 'transparent',
                border: isSel ? `1px solid color-mix(in srgb, ${sl.color} 19%, transparent)` : '1px solid transparent',
              }}
              onMouseEnter={e => { if (!isSel) e.currentTarget.style.background = `color-mix(in srgb, ${sl.color} 8%, transparent)`; }}
              onMouseLeave={e => { e.currentTarget.style.background = isSel ? `color-mix(in srgb, ${sl.color} 8%, transparent)` : 'transparent'; }}>
              <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: sl.color }} />
              <span className="text-xs truncate" style={{ color: 'var(--ccmc-text-sec)' }}>{sl.factor}</span>
              <span className="text-xs font-semibold ml-auto flex-shrink-0" style={{ color: sl.color }}>{sl.total}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ── Bar chart ───────────────────────────────────────────────────────────── */
function BarChartView({ factors, selected, onSelect }) {
  const [hov, setHov] = useState(null);
  const max = factors[0]?.total || 1;
  return (
    <div className="space-y-1.5">
      {factors.map((f, i) => {
        const isSel = selected === f.factor;
        const isHov = hov === f.factor;
        const barW  = Math.max((f.total / max) * 100, 1);
        const active = isSel || isHov;
        return (
          <div key={f.factor}
            {...pressable(() => onSelect(isSel ? null : f.factor))}
            onMouseEnter={() => setHov(f.factor)}
            onMouseLeave={() => setHov(null)}
            className="flex items-center gap-3 px-3 py-2 rounded-xl cursor-pointer transition-all"
            style={{
              background: isSel ? `color-mix(in srgb, ${f.color} 8%, transparent)` : isHov ? 'var(--ccmc-surface)' : 'transparent',
              border: isSel ? `1px solid color-mix(in srgb, ${f.color} 21%, transparent)` : '1px solid transparent',
            }}>
            <span className="text-xs font-semibold w-5 text-right flex-shrink-0"
              style={{ color: active ? f.color : 'var(--ccmc-text-hint)' }}>{i + 1}</span>
            <div className="w-44 flex-shrink-0">
              <div className="text-xs font-semibold leading-tight truncate"
                style={{ color: active ? f.color : 'var(--ccmc-text)' }}>{f.factor}</div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--ccmc-text-hint)' }}>{f.group}</div>
            </div>
            <div className="flex-1 relative rounded-full overflow-hidden"
              style={{ height: 18, background: 'var(--ccmc-surface2)' }}>
              <div className="absolute top-0 left-0 h-full rounded-full transition-all"
                style={{ width: `${barW}%`, background: f.color, opacity: active ? 1 : 0.78 }} />
              {barW > 25 && (
                <span className="absolute right-2 top-0 bottom-0 flex items-center text-xs font-semibold z-10"
                  style={{ color: 'var(--ccmc-text)', mixBlendMode: 'overlay' }}>
                  {f.total.toLocaleString()}
                </span>
              )}
            </div>
            <span className="text-xs font-semibold w-14 text-right flex-shrink-0"
              style={{ color: active ? f.color : 'var(--ccmc-text-sec)' }}>
              {f.total.toLocaleString()}
            </span>
            <ChevronRight className="w-3.5 h-3.5 flex-shrink-0"
              style={{ color: f.color, opacity: active ? 0.8 : 0, transition: 'opacity 0.15s' }} />
          </div>
        );
      })}
    </div>
  );
}

/* ── Official Count Table ────────────────────────────────────────────────── */
function CountTable({ factors, totalMothers, selected, onSelect }) {
  const displayed = factors.map(f => ({ ...f, displayCount: f.total }));


  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr style={{ background: 'var(--ccmc-surface)' }}>
            <th className="px-4 py-3 text-xs font-semibold"
              style={{ color: 'var(--ccmc-text-hint)', borderBottom: '1px solid var(--ccmc-border)', width: 40 }}>
              #
            </th>
            <th className="px-4 py-3 text-xs font-semibold"
              style={{ color: 'var(--ccmc-text-hint)', borderBottom: '1px solid var(--ccmc-border)' }}>
              Risk Factor / Category
            </th>
            <th className="px-4 py-3 text-xs font-semibold"
              style={{ color: 'var(--ccmc-text-hint)', borderBottom: '1px solid var(--ccmc-border)', textAlign: 'right' }}>
              Mothers
            </th>
            <th className="px-4 py-3 text-xs font-semibold hidden md:table-cell"
              style={{ color: 'var(--ccmc-text-hint)', borderBottom: '1px solid var(--ccmc-border)', textAlign: 'right' }}>
              % of DB
            </th>
            <th className="px-4 py-3 text-xs font-semibold"
              style={{ color: 'var(--ccmc-text-hint)', borderBottom: '1px solid var(--ccmc-border)' }}>
            </th>
          </tr>
        </thead>
        <tbody>
          {displayed.map((f, i) => {
            const isSel = selected === f.factor;
            const dbPct = (totalMothers ? (f.displayCount / totalMothers) * 100 : 0).toFixed(1);
            return (
              <tr key={f.factor}
                {...pressable(() => onSelect(isSel ? null : f.factor), null)}
                style={{
                  background: isSel
                    ? `color-mix(in srgb, ${f.color} 8%, transparent)`
                    : (i % 2 === 0 ? 'transparent' : 'var(--ccmc-text-hint)'),
                  cursor: 'pointer',
                  borderBottom: '1px solid var(--ccmc-border)',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={e => { if (!isSel) e.currentTarget.style.background = `color-mix(in srgb, ${f.color} 8%, transparent)`; }}
                onMouseLeave={e => {
                  if (!isSel) e.currentTarget.style.background = i % 2 === 0 ? 'transparent' : 'var(--ccmc-surface)';
                }}>
                {/* # */}
                <td className="px-4 py-3 text-xs font-semibold" style={{ color: 'var(--ccmc-text-hint)' }}>{i + 1}</td>
                {/* Name */}
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: f.color }} />
                    <span className="text-xs font-semibold" style={{ color: isSel ? f.color : 'var(--ccmc-text)' }}>
                      {f.factor}
                    </span>
                    <span className="text-xs px-1.5 py-0.5 rounded-full hidden md:inline"
                      style={{ background: 'var(--ccmc-surface)', color: 'var(--ccmc-text-hint)' }}>
                      {f.group}
                    </span>
                  </div>
                </td>
                {/* Count */}
                <td className="px-4 py-3 text-right">
                  <span className="text-sm font-semibold" style={{ color: f.color, }}>
                    {f.displayCount.toLocaleString()}
                  </span>
                </td>
                {/* % */}
                <td className="px-4 py-3 text-right hidden md:table-cell">
                  <div className="flex items-center justify-end gap-2">
                    <div className="w-16 h-1.5 rounded-full overflow-hidden"
                      style={{ background: 'var(--ccmc-surface2)' }}>
                      <div className="h-full rounded-full transition-all"
                        style={{ width: `${Math.min(parseFloat(dbPct) * 3, 100)}%`, background: f.color }} />
                    </div>
                    <span className="text-xs font-semibold w-10 text-right"
                      style={{ color: 'var(--ccmc-text-sec)' }}>
                      {dbPct}%
                    </span>
                  </div>
                </td>
                {/* Action */}
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1 text-xs font-semibold"
                    style={{ color: isSel ? f.color : 'var(--ccmc-text-hint)' }}>
                    <Users className="w-3 h-3" />
                    <span className="hidden sm:inline">View</span>
                    <ChevronRight className="w-3 h-3" />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ── Patient drawer (fixed overlay) ─────────────────────────────────────── */
function PatientPanel({ factor, factorColor, openPatient, onClear }) {
  const [patients, setPatients] = useState([]);
  const [total,    setTotal]    = useState(0);
  const [page,     setPage]     = useState(1);
  const [loading,  setLoading]  = useState(false);
  const [search,   setSearch]   = useState('');
  const PER = 20;

  const load = useCallback(() => {
    const params = new URLSearchParams({ page, per_page: PER });
    if (factor) params.set('risk_factor', factor);
    if (search)  params.set('search',     search);
    apiFetch(`${API}/patients?${params}`)
      .then(r => r.json())
      .then(d => { setPatients(d.patients || []); setTotal(d.total || 0); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [factor, page, search]);

  useEffect(() => { load(); }, [load]);

  const headerColor = factorColor || 'var(--ccmc-info)';
  const pages = Math.ceil(total / PER);

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClear}
        style={{
          position: 'fixed', inset: 0, zIndex: 49,
          background: 'var(--ccmc-surface)',
        }}
      />
      {/* Drawer */}
      <Dialog label="Patients with this risk factor" onClose={onClear} style={{
        position: 'fixed', top: 0, right: 0, bottom: 0,
        width: 500, zIndex: 50,
        background: 'var(--ccmc-panel)',
        borderLeft: `2px solid color-mix(in srgb, ${headerColor} 19%, transparent)`,
        display: 'flex', flexDirection: 'column',
      }}>
        {/* Header */}
        <div className="px-5 py-4 flex-shrink-0"
          style={{
            background: `var(--ccmc-surface2)`,
            borderBottom: `1px solid color-mix(in srgb, ${headerColor} 13%, transparent)`,
          }}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: headerColor }} />
                <h3 className="text-sm font-semibold leading-snug" style={{ color: 'var(--ccmc-text)' }}>
                  {factor || 'Patients'}
                </h3>
              </div>
              <div className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                {loading ? 'Loading…' : `${total.toLocaleString()} patients matched`}
              </div>
            </div>
            <button onClick={onClear}
              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ background: 'var(--ccmc-surface)' }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--ccmc-surface2)'}
              onMouseLeave={e => e.currentTarget.style.background = 'var(--ccmc-surface)'}>
              <X className="w-4 h-4" style={{ color: 'var(--ccmc-text-hint)' }} />
            </button>
          </div>
          <div className="relative mt-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5" style={{ color: 'var(--ccmc-text-hint)' }} />
            <input aria-label="Search by name, phone, PHC" type="text" placeholder="Search by name, phone, PHC…"
              value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
              className="w-full pl-9 pr-3 py-2 rounded-lg text-xs outline-none"
              style={{
                background: 'var(--ccmc-surface)',
                border: '1px solid var(--ccmc-border)',
                color: 'var(--ccmc-text)',
              }} />
          </div>
        </div>

        {/* Patient list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <RefreshCw className="w-6 h-6 animate-spin" style={{ color: headerColor }} />
            </div>
          ) : patients.length === 0 ? (
            <div className="text-center py-16 text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>No patients found</div>
          ) : patients.map(pt => (
            <button key={pt.uid} onClick={() => openPatient(pt.uid)}
              className="w-full text-left rounded-xl p-4 transition-all"
              style={{
                background: 'var(--ccmc-panel)',
                border: '1px solid var(--ccmc-border)',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = 'var(--ccmc-surface)';
                e.currentTarget.style.boxShadow = '0 4px 16px var(--ccmc-surface)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = 'var(--ccmc-panel)';
                e.currentTarget.style.boxShadow = '0 1px 4px var(--ccmc-surface)';
              }}>
              <div className="mb-1.5">
                <div className="text-sm font-semibold leading-tight" style={{ color: 'var(--ccmc-text)' }}>
                  {pt.mother_name || 'Unknown'}
                </div>
              </div>
              <div className="text-xs mb-2.5" style={{ color: 'var(--ccmc-text-hint)' }}>
                {pt.phc_display} · {pt.hrt_name}
              </div>
              {(pt.risk_factors || []).length > 0 && (
                <div className="flex flex-wrap gap-1 mb-2.5">
                  {(pt.risk_factors || []).map((f2, idx) => (
                    <span key={idx} className="text-xs px-1.5 py-0.5 rounded font-semibold"
                      style={{
                        background: 'var(--ccmc-surface)',
                        color: 'var(--ccmc-text-sec)',
                        border: '1px solid var(--ccmc-border)',
                      }}>
                      {f2}
                    </span>
                  ))}
                </div>
              )}
              <div className="flex justify-between text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                <span>{pt.cell_no || 'No phone'}</span>
                <span>EDD: {pt.edd || '—'}{pt.days_to_edd != null ? ` (${pt.days_to_edd}d)` : ''}</span>
              </div>
            </button>
          ))}
        </div>

        {/* Pagination */}
        {pages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 flex-shrink-0"
            style={{ borderTop: '1px solid var(--ccmc-border)' }}>
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40"
              style={{ background: 'var(--ccmc-info-bg)', color: 'var(--ccmc-info)' }}>
              Prev
            </button>
            <span className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
              {page} / {pages} · {total.toLocaleString()} patients
            </span>
            <button onClick={() => setPage(p => Math.min(pages, p + 1))} disabled={page === pages}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40"
              style={{ background: 'var(--ccmc-info-bg)', color: 'var(--ccmc-info)' }}>
              Next
            </button>
          </div>
        )}
      </Dialog>
    </>
  );
}

/* ── Main Component ──────────────────────────────────────────────────────── */
export default function RiskIntelligence({ user, openPatient, refreshTrigger }) {
  const { theme } = useTheme();
  const bright = theme === 'bright';

  const [factors,      setFactors]      = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [totalMothers, setTotalMothers] = useState(0);
  const [viewMode,     setViewMode]     = useState('table'); // 'table' | 'bar' | 'pie'
  const [filterGroup,  setFilterGroup]  = useState(null);
  const [selectedFact, setSelectedFact] = useState(null);
  const [showAll,      setShowAll]      = useState(false);

  useEffect(() => {
    if (!user) return;
    apiFetch(`${API}/stats`).then(r => r.json()).then(d => setTotalMothers(d.total_mothers)).catch(() => {});
    apiFetch(`${API}/risk-factor-analytics`)
      .then(r => r.json())
      .then(d => setFactors(Array.isArray(d) ? d.map((f, i) => ({ ...f, color: `var(--chart-${(i % 8) + 1})` })) : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user, refreshTrigger]);

  const groups = [...new Set(factors.map(f => f.group))].sort(
    (a, b) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b)
  );

  const displayed = factors
    .filter(f => filterGroup ? f.group === filterGroup : true)
    .sort((a, b) => b.total - a.total);

  const visibleFactors = showAll ? displayed : displayed.slice(0, 25);
  const grandTotal  = factors.reduce((s, f) => s + f.total, 0);
  const selectedObj = factors.find(f => f.factor === selectedFact);
  const showPanel   = !!selectedFact;

  const cardStyle = {
    background: 'var(--ccmc-panel)',
    border: '1px solid var(--ccmc-border)',
  };

  return (
    <div className="space-y-5 fade-in">

      {/* ── Header ──────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="page-title">
            Risk Factors
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--ccmc-text-hint)' }}>
            {loading ? 'Loading…'
              : `Official CCMC classification · ${factors.length} categories · ${totalMothers.toLocaleString()} mothers screened · click any row to view patients`
            }
          </p>
        </div>
        {/* View mode toggle */}
        <div className="flex rounded-xl overflow-hidden flex-shrink-0"
          style={{ border: '1px solid var(--ccmc-border)' }}>
          {[['table', Table2, 'Table'], ['bar', BarChart2, 'Bar'], ['pie', PieIcon, 'Pie']].map(([mode, Icon, label]) => (
            <button key={mode} onClick={() => setViewMode(mode)}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold transition-all"
              style={{
                background: viewMode === mode ? 'var(--ccmc-accent-fill)' : 'var(--ccmc-panel)',
                color: viewMode === mode ? 'var(--ccmc-on-accent)' : 'var(--ccmc-text-hint)',
              }}>
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>
      </div>

      {/* ── KPI summary ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Mothers Screened',       value: totalMothers.toLocaleString(),    color: 'var(--ccmc-info)', icon: Users },
          { label: 'Risk Factor Categories', value: factors.length,             color: 'var(--ccmc-info)', icon: BarChart2 },
          { label: 'Total Factor Instances', value: grandTotal.toLocaleString(), color: 'var(--ccmc-info)', icon: TrendingUp },
        ].map(({ label, value, color, icon: Icon }) => (
          <div key={label} className="rounded-xl p-5" style={cardStyle}>
            <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-3"
              style={{ background: `color-mix(in srgb, ${color} 8%, transparent)` }}>
              <Icon className="w-4 h-4" style={{ color }} />
            </div>
            <div className="text-[28px] font-semibold leading-none mb-1"
              style={{ color, fontVariantNumeric: 'tabular-nums' }}>
              {value}
            </div>
            <div className="text-xs font-semibold" style={{ color: 'var(--ccmc-text-hint)' }}>{label}</div>
          </div>
        ))}
      </div>

      {/* ── Filters ─────────────────────────────────────────────────── */}
      <div className="rounded-xl p-4" style={cardStyle}>
        <div className="flex items-center gap-2 mb-3">
          <Filter className="w-3.5 h-3.5" style={{ color: 'var(--ccmc-info)' }} />
          <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-text)' }}>Filter by Category</span>
          {filterGroup && (
            <button onClick={() => { setFilterGroup(null); setSelectedFact(null); }}
              className="text-xs font-semibold ml-2 px-2 py-0.5 rounded-lg"
              style={{ background: 'var(--ccmc-critical-bg)', color: 'var(--ccmc-critical)' }}>
              Clear
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {groups.map(g => {
            const sel = filterGroup === g;
            return (
              <button key={g}
                onClick={() => { setFilterGroup(sel ? null : g); setSelectedFact(null); }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                style={{
                  background: sel ? 'var(--ccmc-accent-fill)' : 'var(--ccmc-surface)',
                  color: sel ? 'var(--ccmc-on-accent)' : 'var(--ccmc-text-hint)',
                  border: `1px solid ${sel ? 'transparent' : 'var(--ccmc-border)'}`,
                }}>
                {g}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Main chart/table ────────────────────────────────────────── */}
      <div className="rounded-xl overflow-hidden" style={cardStyle}>
        <div className="flex items-center justify-between px-5 py-4"
          style={{ borderBottom: '1px solid var(--ccmc-border)' }}>
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4" style={{ color: 'var(--ccmc-info)' }} />
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)' }}>
              {filterGroup ?? 'All Factors'}
            </h2>
            <span className="text-xs px-2 py-0.5 rounded-full font-semibold"
              style={{ background: 'var(--ccmc-info-bg)', color: 'var(--ccmc-info)' }}>
              {displayed.length} categories
            </span>
          </div>
          {selectedFact && (
            <button onClick={() => setSelectedFact(null)}
              className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg"
              style={{ background: 'var(--ccmc-info-bg)', color: 'var(--ccmc-info)' }}>
              <X className="w-3 h-3" /> Clear selection
            </button>
          )}
        </div>

        <div className="p-5">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <RefreshCw className="w-6 h-6 animate-spin" style={{ color: 'var(--ccmc-info)' }} />
            </div>
          ) : viewMode === 'table' ? (
            <CountTable factors={visibleFactors} totalMothers={totalMothers} selected={selectedFact}
              onSelect={f => setSelectedFact(f === selectedFact ? null : f)} bright={bright} />
          ) : viewMode === 'bar' ? (
            <>
              <BarChartView factors={visibleFactors} selected={selectedFact}
                onSelect={f => setSelectedFact(f === selectedFact ? null : f)} bright={bright} />
              {displayed.length > 25 && (
                <button onClick={() => setShowAll(v => !v)}
                  className="mt-4 mx-auto block text-xs font-semibold"
                  style={{ color: 'var(--ccmc-info)' }}>
                  {showAll ? 'Show fewer' : `Show all ${displayed.length} factors`}
                </button>
              )}
            </>
          ) : (
            <DonutChart factors={visibleFactors} selected={selectedFact}
              onSelect={f => setSelectedFact(f === selectedFact ? null : f)} bright={bright} />
          )}
        </div>
      </div>

      {/* Patient drawer — fixed overlay, renders on top immediately */}
      {showPanel && (
        <PatientPanel
          key={selectedFact}
          factor={selectedFact}
          factorColor={selectedObj?.color}
          user={user}
          openPatient={openPatient}
          bright={bright}
          onClear={() => setSelectedFact(null)}
        />
      )}
    </div>
  );
}
