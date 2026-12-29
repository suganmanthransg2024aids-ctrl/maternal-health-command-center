import { useEffect, useState, useCallback } from 'react';
import { pressable } from '../pressable';
import {
  RefreshCw, Brain, AlertTriangle,
  ChevronDown, ChevronUp, Search,
  Zap, ShieldAlert, CheckCircle, Phone, PhoneOff,
 List,
} from 'lucide-react';
import { apiFetch } from '../api';

const API = '/api';



const GRADE_META = {
  A: { color: 'var(--ccmc-good)', bg: 'var(--ccmc-good-bg)',  border: 'color-mix(in srgb, var(--ccmc-good) 35%, transparent)',  label: 'Low Burden' },
  B: { color: 'var(--ccmc-info)', bg: 'var(--ccmc-info-bg)', border: 'color-mix(in srgb, var(--ccmc-info) 35%, transparent)', label: 'Moderate' },
  C: { color: 'var(--ccmc-warning)', bg: 'var(--ccmc-warning-bg)', border: 'color-mix(in srgb, var(--ccmc-warning) 35%, transparent)', label: 'High' },
  D: { color: 'var(--ccmc-critical)', bg: 'var(--ccmc-critical-bg)',  border: 'color-mix(in srgb, var(--ccmc-critical) 35%, transparent)',  label: 'Critical' },
};

const ALERT_META = {
  'Delivery Surge':      { color: 'var(--ccmc-info)', bg: 'var(--ccmc-surface)', icon: Zap },
  'Intervention Needed': { color: 'var(--ccmc-warning)', bg: 'var(--ccmc-warning-bg)', icon: ShieldAlert },
  'At-Risk':             { color: 'var(--ccmc-critical)', bg: 'var(--ccmc-critical-bg)', icon: AlertTriangle },
  'Stable':              { color: 'var(--ccmc-good)', bg: 'var(--ccmc-good-bg)',  icon: CheckCircle },
};

function GradeBadge({ grade }) {
  const m = GRADE_META[grade] || GRADE_META.B;
  return (
    <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-semibold flex-shrink-0"
      style={{ background: m.bg, border: `1px solid ${m.border}`, color: m.color }}>
      {grade}
    </span>
  );
}

function AlertPill({ alert }) {
  const m = ALERT_META[alert] || ALERT_META['Stable'];
  const Icon = m.icon;
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold"
      style={{ background: m.bg, color: m.color }}>
      <Icon className="w-3 h-3" />
      {alert}
    </span>
  );
}

function ScoreBar({ score }) {
  const color = (score >= 60 ? 'var(--ccmc-critical)' : score >= 40 ? 'var(--ccmc-warning)' : score >= 20 ? 'var(--ccmc-info)' : 'var(--ccmc-good)');
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 rounded-full" style={{ background: 'var(--ccmc-border-s)' }}>
        <div className="h-full rounded-full transition-all"
          style={{ width: `${score}%`, background: color }} />
      </div>
      <span className="text-xs font-semibold w-8 text-right" style={{ color }}>{score}</span>
    </div>
  );
}

const RISK_COLOR = {
  'Critical':  'var(--ccmc-critical)',
  'Very High': 'var(--ccmc-warning)',
  'High':      'var(--ccmc-warning)',
  'Moderate':  'var(--ccmc-info)',
  'Low':       'var(--ccmc-good)',
};

function DaysChip({ days, delivered }) {
  if (delivered) return <span className="text-xs font-semibold px-2 py-0.5 rounded" style={{ background: 'var(--ccmc-good-bg)', color: 'var(--ccmc-good)' }}>Delivered</span>;
  if (days === null || days === undefined) return <span className="text-slate-600 text-xs">—</span>;
  if (days < 0)  return <span className="text-xs font-semibold px-2 py-0.5 rounded" style={{ background: 'var(--ccmc-critical-bg)', color: 'var(--ccmc-critical)' }}>Overdue {Math.abs(days)}d</span>;
  if (days <= 7) return <span className="text-xs font-semibold px-2 py-0.5 rounded" style={{ background: 'var(--ccmc-surface)', color: 'var(--ccmc-info)' }}>{days}d</span>;
  if (days <= 30)return <span className="text-xs font-semibold px-2 py-0.5 rounded" style={{ background: 'var(--ccmc-warning-bg)', color: 'var(--ccmc-warning)' }}>{days}d</span>;
  return <span className="text-xs text-slate-400">{days}d</span>;
}

function PHCCard({ p, expanded, onToggle, openPatient }) {
  const color  = 'var(--ccmc-text-sec)';
  const grade  = GRADE_META[p.grade]    || GRADE_META.B;
  const [mothers,     setMothers]     = useState(null);
  const [loadingM,    setLoadingM]    = useState(true);
  const [search,      setSearch]      = useState('');
  const [motherTab,   setMotherTab]   = useState('all'); // all | overdue | due7 | nophone

  const loadMothers = useCallback(() => {
    if (mothers !== null) return;
    apiFetch(`${API}/phc/${p.phc_key}/mothers`)
      .then(r => r.json())
      .then(d => { setMothers(d); setLoadingM(false); })
      .catch(() => setLoadingM(false));
  }, [p.phc_key, mothers]);

  useEffect(() => {
    if (expanded) loadMothers();
  }, [expanded, loadMothers]);

  const filteredMothers = (mothers || []).filter(m => {
    const q = search.toLowerCase();
    const matchSearch = !q ||
      m.mother_name.toLowerCase().includes(q) ||
      m.cell_no.includes(q) ||
      m.rch_id?.includes(q);
    if (!matchSearch) return false;
    if (motherTab === 'overdue') return !m.is_delivered && m.days_to_edd !== null && m.days_to_edd < 0;
    if (motherTab === 'due7')    return !m.is_delivered && m.days_to_edd !== null && m.days_to_edd >= 0 && m.days_to_edd <= 7;
    if (motherTab === 'nophone') return !m.cell_no || m.cell_no === '';
    return true;
  });

  return (
    <div className="rounded-xl overflow-hidden transition-all"
      style={{ background: 'var(--ccmc-panel)', border: `1px solid ${expanded ? grade.border : 'var(--ccmc-border)'}` }}>

      {/* Main row */}
      <div className="flex items-center gap-3 px-4 py-3 cursor-pointer" {...pressable(onToggle)}>
        <GradeBadge grade={p.grade} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold truncate" style={{ color: 'var(--ccmc-text)' }}>{p.phc_display}</span>
            <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
              style={{ background: `color-mix(in srgb, ${color} 8%, transparent)`, color }}>
              {p.hrt_code} · {p.hrt_name}
            </span>
          </div>
          <div className="mt-1.5"><ScoreBar score={p.risk_score} /></div>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          <AlertPill alert={p.alert} />
          <div className="text-right hidden sm:block">
            <div className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)' }}>{p.total}</div>
            <div className="text-xs text-slate-500">mothers</div>
          </div>
          <div className="text-slate-500">
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </div>
      </div>

      {/* Expanded section */}
      {expanded && (
        <div className="border-t" style={{ borderColor: 'var(--ccmc-border)' }}>

          {/* Stats row */}
          <div className="px-4 pt-3 pb-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Risk %',   value: `${p.risk_pct}%`, color: (p.risk_pct > 50 ? 'var(--ccmc-critical)' : p.risk_pct > 25 ? 'var(--ccmc-warning)' : 'var(--ccmc-good)') },
              { label: 'Due ≤7d',  value: p.due_soon,       color: p.due_soon >= 5 ? 'var(--ccmc-info)' : 'var(--ccmc-text-sec)' },
              { label: 'No Phone', value: p.no_phone,       color: p.no_phone >= 5 ? 'var(--ccmc-warning)' : 'var(--ccmc-text-sec)' },
              { label: 'Overdue',  value: p.overdue,        color: p.overdue  >= 3 ? 'var(--ccmc-critical)' : 'var(--ccmc-text-sec)' },
            ].map(s => (
              <div key={s.label} className="rounded-lg p-3 text-center"
                style={{ background: 'var(--ccmc-surface)', border: '1px solid var(--ccmc-border)' }}>
                <div className="text-lg font-semibold" style={{ color: s.color, }}>{s.value}</div>
                <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>

          {/* Top factors + AI summary */}
          <div className="px-4 pb-3 space-y-3">
            {p.top_factors?.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {p.top_factors.map((f, i) => (
                  <span key={i} className="px-2.5 py-1 rounded-lg text-xs font-semibold"
                    style={{
                      background: i === 0 ? 'var(--ccmc-critical-bg)' : i === 1 ? 'var(--ccmc-warning-bg)' : 'var(--ccmc-info-bg)',
                      color:      i === 0 ? 'var(--ccmc-critical)' : i === 1 ? 'var(--ccmc-warning)' : 'var(--ccmc-info)',
                      border:     `1px solid ${i === 0 ? 'color-mix(in srgb, var(--ccmc-critical) 35%, transparent)' : i === 1 ? 'color-mix(in srgb, var(--ccmc-warning) 35%, transparent)' : 'color-mix(in srgb, var(--ccmc-info) 35%, transparent)'}`,
                    }}>
                    #{i + 1} {f.name} ({f.count})
                  </span>
                ))}
              </div>
            )}
            <div className="rounded-lg p-3" style={{ background: 'var(--ccmc-surface)', border: '1px solid var(--ccmc-border)' }}>
              <div className="flex items-center gap-2 mb-1.5">
                <Brain className="w-3.5 h-3.5" style={{ color: 'var(--ccmc-info)' }} />
                <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-info)' }}>Summary</span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--ccmc-text-sec)' }}>{p.summary}</p>
            </div>
          </div>

          {/* ── Mother Records ─────────────────────────────────── */}
          <div className="border-t" style={{ borderColor: 'var(--ccmc-border)' }}>
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-2.5 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <List className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-text)' }}>All Mothers</span>
                {mothers && <span className="text-xs text-slate-500">({filteredMothers.length} / {mothers.length})</span>}
              </div>
              {/* Filter tabs */}
              <div className="flex gap-1.5 flex-wrap">
                {[
                  { id: 'all',     label: 'All' },
                  { id: 'overdue', label: '⚠ Overdue' },
                  { id: 'due7',    label: '🔔 Due ≤7d' },
                  { id: 'nophone', label: '📵 No Phone' },
                ].map(t => (
                  <button key={t.id} onClick={() => setMotherTab(t.id)}
                    className="px-2 py-0.5 rounded text-xs font-semibold"
                    style={{
                      background: motherTab === t.id ? 'var(--ccmc-pill-info-bg)' : 'transparent',
                      color:      motherTab === t.id ? 'var(--ccmc-pill-info-text)' : 'var(--ccmc-text-hint)',
                      border:     `1px solid ${motherTab === t.id ? 'color-mix(in srgb, var(--ccmc-info) 35%, transparent)' : 'var(--ccmc-border)'}`,
                    }}>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search */}
            <div className="px-4 pb-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
                <input aria-label="Search name or phone"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search name or phone..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs placeholder-slate-600 outline-none"
                  style={{ background: 'var(--ccmc-input-bg)', border: '1px solid var(--ccmc-input-border)', color: 'var(--ccmc-text)' }}
                />
              </div>
            </div>

            {/* Table */}
            {loadingM ? (
              <div className="flex items-center justify-center py-8">
                <div className="w-6 h-6 border-2 rounded-full animate-spin" style={{ borderColor: 'var(--ccmc-border-s)', borderTopColor: 'var(--ccmc-info)' }} />
              </div>
            ) : (
              <div className="overflow-x-auto" style={{ maxHeight: '420px', overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                    <tr style={{ background: 'var(--ccmc-surface)', borderBottom: '1px solid var(--ccmc-border)' }}>
                      {['#', 'Name', 'Phone', 'EDD', 'Days', 'Hb', 'Weeks', 'Risk', 'Last Visit'].map(h => (
                        <th key={h} style={{ padding: '7px 10px', textAlign: 'left', color: 'var(--ccmc-text-hint)', fontWeight: 600, whiteSpace: 'nowrap', fontSize: 12 }}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMothers.length === 0 ? (
                      <tr><td colSpan={9} style={{ padding: '16px', textAlign: 'center', color: 'var(--ccmc-text-hint)', fontSize: 12 }}>No records match</td></tr>
                    ) : filteredMothers.map((m, i) => {
                      const riskColor = RISK_COLOR[m.risk_category] || 'var(--ccmc-text-hint)';
                      const rowBg = m.is_delivered
                        ? 'var(--ccmc-good-bg)'
                        : m.days_to_edd !== null && m.days_to_edd < 0
                          ? 'var(--ccmc-critical-bg)'
                          : m.days_to_edd !== null && m.days_to_edd <= 7
                            ? 'var(--ccmc-surface)'
                            : 'transparent';
                      return (
                        <tr key={m.uid}
                          {...pressable(() => openPatient && openPatient(m.uid), null)}
                          style={{ background: rowBg, borderBottom: '1px solid var(--ccmc-border)', cursor: openPatient ? 'pointer' : 'default' }}
                          onMouseEnter={e => e.currentTarget.style.background = 'var(--ccmc-hover)'}
                          onMouseLeave={e => e.currentTarget.style.background = rowBg}>
                          <td style={{ padding: '6px 10px', color: 'var(--ccmc-text-hint)', fontVariantNumeric: 'tabular-nums' }}>{i + 1}</td>
                          <td style={{ padding: '6px 10px', color: 'var(--ccmc-text)', fontWeight: 600, whiteSpace: 'nowrap', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {m.mother_name || '—'}
                          </td>
                          <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }}>
                            {m.cell_no ? (
                              <span style={{ color: 'var(--ccmc-text-sec)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                <Phone style={{ width: 10, height: 10 }} />{m.cell_no}
                              </span>
                            ) : (
                              <span style={{ color: 'var(--ccmc-warning)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                <PhoneOff style={{ width: 10, height: 10 }} />No phone
                              </span>
                            )}
                          </td>
                          <td style={{ padding: '6px 10px', color: 'var(--ccmc-text-sec)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                            {m.edd || '—'}
                          </td>
                          <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }}>
                            <DaysChip days={m.days_to_edd} delivered={m.is_delivered} />
                          </td>
                          <td style={{ padding: '6px 10px', color: 'var(--ccmc-text)', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                            {m.hb || '—'}
                          </td>
                          <td style={{ padding: '6px 10px', color: 'var(--ccmc-text-sec)', fontVariantNumeric: 'tabular-nums' }}>
                            {m.weeks || '—'}
                          </td>
                          <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }}>
                            <span style={{ color: riskColor, fontWeight: 600, fontSize: 12 }}>
                              {m.risk_category || '—'}
                            </span>
                          </td>
                          <td style={{ padding: '6px 10px', color: 'var(--ccmc-text-hint)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                            {m.last_visit_date || '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function PHCAnalytics({ user, openPatient, refreshTrigger }) {
  const [insights,   setInsights]   = useState([]);
  const [basicData,  setBasicData]  = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [filterHRT,  setFilterHRT]  = useState('');
  const [sortBy,     setSortBy]     = useState('risk_score');
  const [expanded,   setExpanded]   = useState({});
  const [tab,        setTab]        = useState('ai');  // 'ai' | 'table'

  const load = useCallback(() => {
    Promise.all([
      apiFetch(`${API}/phc/ai-insights`).then(r => r.json()),
      apiFetch(`${API}/phc-analytics`).then(r => r.json()),
    ])
      .then(([ai, basic]) => { setInsights(ai); setBasicData(basic); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load, refreshTrigger]);

  const toggleExpand = (key) => setExpanded(prev => ({ ...prev, [key]: !prev[key] }));

  // HRT summary from basic data
  const hrtGroups = {};
  basicData.forEach(p => {
    const k = p.hrt_code;
    if (!hrtGroups[k]) hrtGroups[k] = { hrt_code: k, hrt_name: p.hrt_name, total: 0, delivered: 0, due_soon: 0, phcs: [] };
    hrtGroups[k].total    += p.total;
    hrtGroups[k].delivered += p.delivered;
    hrtGroups[k].due_soon  += p.due_soon;
    hrtGroups[k].phcs.push(p.phc_display);
  });
  const hrtSummary = Object.values(hrtGroups).sort((a, b) => b.total - a.total);

  const filtered = insights
    .filter(p => !filterHRT || p.hrt_code === filterHRT)
    .sort((a, b) => {
      if (sortBy === 'risk_score') return b.risk_score - a.risk_score;
      if (sortBy === 'total')      return b.total      - a.total;
      if (sortBy === 'due_soon')   return b.due_soon   - a.due_soon;
      if (sortBy === 'no_phone')   return b.no_phone   - a.no_phone;
      return 0;
    });

  const top3 = [...insights].sort((a, b) => b.risk_score - a.risk_score).slice(0, 3);

  const totalMothers = basicData.reduce((s, d) => s + d.total, 0);
  const gradeCount = { A: 0, B: 0, C: 0, D: 0 };
  insights.forEach(p => { if (gradeCount[p.grade] !== undefined) gradeCount[p.grade]++; });

  return (
    <div className="space-y-5">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Brain className="w-5 h-5" style={{ color: 'var(--ccmc-info)' }} />
            PHC Analytics
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {filtered.length} PHC / UPHCs · {totalMothers.toLocaleString()} mothers · graded by fixed rules
          </p>
        </div>
        <button onClick={() => { setLoading(true); load(); }} disabled={loading} className="btn-ghost">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Grade summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Object.entries(GRADE_META).map(([g, m]) => (
          <div key={g} className="rounded-xl p-3 text-center"
            style={{ background: m.bg, border: `1px solid ${m.border}` }}>
            <div className="text-2xl font-semibold" style={{ color: m.color, }}>
              {gradeCount[g]}
            </div>
            <div className="text-xs font-semibold mt-0.5" style={{ color: m.color }}>Grade {g}</div>
            <div className="text-xs text-slate-500">{m.label}</div>
          </div>
        ))}
      </div>

      {/* Top 3 At-Risk PHCs */}
      {top3.length > 0 && (
        <div className="rounded-xl p-4"
          style={{ background: 'var(--ccmc-pill-critical-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-critical) 35%, transparent)' }}>
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="w-4 h-4" style={{ color: 'var(--ccmc-critical)' }} />
            <span className="text-sm font-semibold" style={{ color: 'var(--ccmc-pill-critical-text)' }}>Top 3 Priority PHCs</span>
            <span className="text-xs text-slate-600">· highest scores</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {top3.map((p, i) => {
              const grade = GRADE_META[p.grade] || GRADE_META.B;
              return (
                <div key={p.phc_key} className="rounded-lg p-3"
                  style={{ background: 'var(--ccmc-surface)', border: `1px solid ${grade.border}` }}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-critical)' }}>#{i + 1}</span>
                    <GradeBadge grade={p.grade} />
                    <span className="text-xs font-semibold truncate" style={{ color: 'var(--ccmc-text)' }}>{p.phc_display}</span>
                  </div>
                  <AlertPill alert={p.alert} />
                  <div className="mt-2">
                    <ScoreBar score={p.risk_score} />
                  </div>
                  <div className="flex gap-3 mt-2 text-xs text-slate-500">
                    <span style={{ color: 'var(--ccmc-info)' }}>{p.due_soon} due soon</span>
                    <span style={{ color: 'var(--ccmc-critical)' }}>{p.risk_pct}% risk</span>
                    {p.no_phone > 0 && <span style={{ color: 'var(--ccmc-warning)' }}>{p.no_phone} no phone</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* HRT Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {hrtSummary.map(h => {
          const color = 'var(--ccmc-text-sec)';
          return (
            <div key={h.hrt_code}
              {...pressable(() => setFilterHRT(filterHRT === h.hrt_code ? '' : h.hrt_code))}
              className="rounded-xl p-4 cursor-pointer transition-all"
              style={{
                background: filterHRT === h.hrt_code ? `color-mix(in srgb, ${color} 8%, transparent)` : 'var(--ccmc-panel)',
                border: `1px solid ${filterHRT === h.hrt_code ? `color-mix(in srgb, ${color} 25%, transparent)` : 'var(--ccmc-border)'}`,
              }}>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-semibold text-white"
                  style={{ background: color }}>{h.hrt_code.slice(-1)}</div>
                <div>
                  <div className="text-xs font-semibold" style={{ color: 'var(--ccmc-text)' }}>{h.hrt_code}</div>
                  <div className="text-xs text-slate-500">{h.hrt_name}</div>
                </div>
              </div>
              <div className="text-xl font-semibold" style={{ color }}>{h.total.toLocaleString()}</div>
              <div className="text-xs text-slate-500 mt-1">
                {h.phcs.length} PHC{h.phcs.length !== 1 ? 's' : ''} ·
                <span style={{ color: 'var(--ccmc-info)' }}> {h.due_soon} due soon</span>
              </div>
              <div className="mt-2 h-1 rounded-full" style={{ background: 'var(--ccmc-border-s)' }}>
                <div className="h-full rounded-full"
                  style={{ width: `${Math.round(h.delivered / (h.total || 1) * 100)}%`, background: color }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* View tabs */}
      <div className="flex items-center gap-2">
        {[
          { id: 'ai',    label: 'Summaries' },
          { id: 'table', label: 'Table View' },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold"
            style={{
              background: tab === t.id ? 'var(--ccmc-pill-info-bg)' : 'transparent',
              color:      tab === t.id ? 'var(--ccmc-pill-info-text)' : 'var(--ccmc-text-hint)',
              border:     `1px solid ${tab === t.id ? 'color-mix(in srgb, var(--ccmc-info) 35%, transparent)' : 'var(--ccmc-border)'}`,
            }}>
            {t.label}
          </button>
        ))}
        <div className="flex-1" />
        <span className="text-xs text-slate-500">Sort:</span>
        {['risk_score', 'total', 'due_soon', 'no_phone'].map(s => (
          <button key={s} onClick={() => setSortBy(s)}
            className="px-2.5 py-1 rounded-lg text-xs font-semibold"
            style={{
              background: sortBy === s ? 'var(--ccmc-pill-info-bg)' : 'transparent',
              color:      sortBy === s ? 'var(--ccmc-pill-info-text)' : 'var(--ccmc-text-hint)',
              border:     `1px solid ${sortBy === s ? 'color-mix(in srgb, var(--ccmc-info) 35%, transparent)' : 'var(--ccmc-border)'}`,
            }}>
            {s.replace('_', ' ')}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="w-8 h-8 border-2 rounded-full animate-spin"
            style={{ borderColor: 'var(--ccmc-border-s)', borderTopColor: 'var(--ccmc-info)' }} />
        </div>
      ) : tab === 'ai' ? (
        /* AI Cards view */
        <div className="space-y-2">
          {filtered.map(p => (
            <PHCCard
              key={p.phc_key}
              p={p}
              expanded={!!expanded[p.phc_key]}
              onToggle={() => toggleExpand(p.phc_key)}
              user={user}
              openPatient={openPatient}
            />
          ))}
        </div>
      ) : (
        /* Table view */
        <div className="rounded-xl overflow-hidden"
          style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
          <div className="px-5 py-3 border-b" style={{ borderColor: 'var(--ccmc-border)' }}>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)' }}>Detailed PHC Table</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Grade</th><th>PHC / UPHC</th><th>HRT</th>
                  <th className="text-right">Score</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Risk %</th>
                  <th className="text-right">Due ≤7d</th>
                  <th className="text-right">No Phone</th>
                  <th className="text-right">Overdue</th>
                  <th>Alert</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(p => {
                  const hc = 'var(--ccmc-text-sec)';
                  return (
                  <tr key={p.phc_key}>
                    <td><GradeBadge grade={p.grade} /></td>
                    <td className="font-semibold" style={{ color: 'var(--ccmc-text)' }}>{p.phc_display}</td>
                    <td>
                      <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
                        style={{ background: `color-mix(in srgb, ${hc} 8%, transparent)`, color: hc }}>
                        {p.hrt_code}
                      </span>
                    </td>
                    <td className="text-right">
                      <span className="font-semibold" style={{
                        color: (p.risk_score >= 60 ? 'var(--ccmc-critical)' : p.risk_score >= 40 ? 'var(--ccmc-warning)' : p.risk_score >= 20 ? 'var(--ccmc-info)' : 'var(--ccmc-good)')
                      }}>{p.risk_score}</span>
                    </td>
                    <td className="text-right font-semibold" style={{ color: 'var(--ccmc-text)' }}>{p.total}</td>
                    <td className="text-right">
                      <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
                        style={{
                          background: p.risk_pct > 50 ? 'var(--ccmc-pill-critical-bg)' : p.risk_pct > 25 ? 'var(--ccmc-pill-warning-bg)' : 'var(--ccmc-pill-success-bg)',
                          color:      p.risk_pct > 50 ? 'var(--ccmc-pill-critical-text)' : p.risk_pct > 25 ? 'var(--ccmc-pill-warning-text)' : 'var(--ccmc-pill-success-text)',
                        }}>{p.risk_pct}%</span>
                    </td>
                    <td className="text-right" style={{ color: 'var(--ccmc-info)' }}>{p.due_soon}</td>
                    <td className="text-right" style={{ color: 'var(--ccmc-warning)' }}>{p.no_phone}</td>
                    <td className="text-right" style={{ color: p.overdue > 0 ? 'var(--ccmc-critical)' : 'var(--ccmc-text-hint)' }}>{p.overdue}</td>
                    <td><AlertPill alert={p.alert} /></td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
