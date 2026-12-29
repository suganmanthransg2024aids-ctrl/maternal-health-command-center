import { useState, useCallback, useEffect } from 'react';
import Dialog from './Dialog';
import { Phone, RefreshCw, ChevronDown, ChevronUp, X, AlertTriangle, Calendar, BarChart2 } from 'lucide-react';
import { apiFetch } from '../api';
import { useTheme } from '../theme';

const API = '/api';


const STAT_COLS = [
  { key: 'total_mothers',     label: 'Assigned',    color: 'var(--ccmc-info)', drillStatus: null },
  { key: 'calls_attempted',   label: 'Attempted',   color: 'var(--ccmc-info)', drillStatus: '' },
  { key: 'calls_connected',   label: 'Connected',   color: 'var(--ccmc-good)', drillStatus: 'Connected' },
  { key: 'no_response',       label: 'No Response', color: 'var(--ccmc-critical)', drillStatus: 'No Response' },
  { key: 'switched_off',      label: 'Switched Off',color: 'var(--ccmc-text-hint)', drillStatus: 'Switched Off' },
  { key: 'wrong_number',      label: 'Wrong No.',   color: 'var(--ccmc-warning)', drillStatus: 'Wrong Number' },
  { key: 'call_back_later',   label: 'Call Back',   color: 'var(--ccmc-info)', drillStatus: 'Call Back Later' },
  { key: 'followup_required', label: 'Follow-Up',   color: 'var(--ccmc-info)', drillStatus: 'Follow-Up Required' },
  { key: 'resolved',          label: 'Resolved',    color: 'var(--ccmc-good)', drillStatus: 'Resolved' },
  { key: 'calls_pending',     label: 'Pending',     color: 'var(--ccmc-text-hint)', drillStatus: 'Pending' },
  { key: 'followups_due',     label: 'FU Due',      color: 'var(--ccmc-warning)', drillStatus: null },
];

const STATUS_COLORS = {
  'Connected': 'var(--ccmc-good)', 'No Response': 'var(--ccmc-critical)',
  'Switched Off': 'var(--ccmc-text-hint)', 'Wrong Number': 'var(--ccmc-warning)',
  'Call Back Later': 'var(--ccmc-info)', 'Follow-Up Required': 'var(--ccmc-info)',
  'Resolved': 'var(--ccmc-good)', 'Pending': 'var(--ccmc-text-hint)',
};

const NON_CONNECTED_KEYS = ['no_response', 'switched_off', 'wrong_number'];

/* ── Drill-down modal ─────────────────────────────────────────────────────── */
function DrillModal({ hrtCode, hrtName, status, date, role, onClose }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const p = new URLSearchParams();
    p.set('hrt', hrtCode);
    if (status) p.set('status', status);
    if (date)   p.set('date',   date);
    apiFetch(`${API}/calls?${p}`)
      .then(r => r.json())
      .then(d => { setRows(d.records || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [hrtCode, status, date, role]);

  return (
    <Dialog label="Call details" onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'var(--ccmc-modal-backdrop)' }}>
      <div className="w-full max-w-5xl rounded-xl flex flex-col" style={{ maxHeight: '88vh', background: 'var(--ccmc-panel)', border: `1px solid ${'var(--ccmc-border)'}` }}>
        <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: 'var(--ccmc-border)' }}>
          <div>
            <h3 className="text-sm font-semibold text-white">{hrtName} — {status || 'All Calls'}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{rows.length} mothers · {date || 'All dates'}</p>
          </div>
          <button aria-label="Close" onClick={onClose}><X className="w-4 h-4 text-slate-400" /></button>
        </div>
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="w-6 h-6 border-2 rounded-full animate-spin" style={{ borderColor: 'var(--ccmc-border)', borderTopColor: 'var(--ccmc-info)' }} />
            </div>
          ) : rows.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-500">No records found</div>
          ) : (
            <table className="data-table">
              <thead><tr>
                <th>Mother Name</th><th>PHC</th><th>Phone</th>
                <th>Call Status</th><th>Call Date</th><th>Caller</th><th>Remarks</th><th>Next Follow-Up</th>
              </tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.uid}>
                    <td><div className="font-semibold text-white max-w-[160px] truncate">{r.mother_name || '—'}</div></td>
                    <td className="text-xs text-slate-400">{r.phc_display}</td>
                    <td className="text-xs text-slate-400">{r.cell_no || '—'}</td>
                    <td>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                        style={{ background: `color-mix(in srgb, ${STATUS_COLORS[r.call_status] || 'var(--ccmc-text-hint)'} 9%, transparent)`, color: STATUS_COLORS[r.call_status] || 'var(--ccmc-text-hint)', border: `1px solid color-mix(in srgb, ${STATUS_COLORS[r.call_status] || 'var(--ccmc-border)'} 19%, transparent)` }}>
                        {r.call_status || 'Pending'}
                      </span>
                    </td>
                    <td className="text-xs text-slate-400">{r.last_call_date || '—'}</td>
                    <td className="text-xs text-slate-400">{r.caller_name || '—'}</td>
                    <td><div className="text-xs text-slate-400 max-w-[140px] truncate">{r.remarks || '—'}</div></td>
                    <td className="text-xs text-blue-300">{r.next_followup_date || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </Dialog>
  );
}

/* ── Weekly card for one HRT ─────────────────────────────────────────────── */
function WeeklyCard({ hrt, maxDay }) {
  const color  = 'var(--ccmc-text-sec)';
  const todayD = hrt.daily.find(d => d.is_today);
  const ncToday = todayD ? todayD.not_connected : 0;
  const hasAlert = ncToday >= 5;
  // Augment week_connected with DEO calls for days where system has no data
  const deoWeekConnected = hrt.daily.reduce(
    (s, d) => s + (d.attempted === 0 && d.deo_calls > 0 ? d.deo_calls : 0), 0
  );
  const totalConnected = hrt.week_connected + deoWeekConnected;
  const pct = hrt.total_mothers > 0 ? Math.round((totalConnected / hrt.total_mothers) * 100) : 0;

  return (
    <div className="rounded-xl p-4"
      style={{
        background: 'var(--ccmc-panel)',
        border: hasAlert
          ? '1px solid color-mix(in srgb, var(--ccmc-critical) 35%, transparent)'
          : `1px solid color-mix(in srgb, ${color} 15%, transparent)`,
      }}>

      {/* HRT header */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold px-2 py-0.5 rounded"
              style={{ background: `color-mix(in srgb, ${color} 13%, transparent)`, color }}>
              {hrt.hrt_code}
            </span>
            <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-text)' }}>
              {hrt.hrt_name}
            </span>
            {hasAlert && (
              <span className="flex items-center gap-1 text-xs font-semibold px-1.5 py-0.5 rounded-full"
                style={{ background: 'var(--ccmc-critical-bg)', color: 'var(--ccmc-critical)' }}>
                <AlertTriangle className="w-2.5 h-2.5" /> {ncToday} missed today
              </span>
            )}
          </div>
          <div className="text-xs mt-0.5" style={{ color: 'var(--ccmc-text-hint)' }}>
            {hrt.phcs.slice(0, 3).join(' · ')}{hrt.phcs.length > 3 ? ` +${hrt.phcs.length - 3}` : ''}
          </div>
        </div>
        {/* Week progress */}
        <div className="text-right flex-shrink-0">
          <div className="text-xs font-semibold" style={{ color }}>
            {hrt.week_attempted + deoWeekConnected}{' '}
            <span style={{ color: 'var(--ccmc-text-hint)', fontWeight: 400 }}>calls</span>
          </div>
          <div className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
            <span style={{ color: 'var(--ccmc-good)' }}>{totalConnected}✓</span>
            {' '}
            <span style={{ color: 'var(--ccmc-critical)' }}>{hrt.week_not_connected}✗</span>
          </div>
        </div>
      </div>

      {/* Progress bar — weekly connected vs total mothers */}
      <div className="mb-3">
        <div className="flex justify-between text-xs mb-1" style={{ color: 'var(--ccmc-text-hint)' }}>
          <span>Week: {totalConnected} connected of {hrt.total_mothers} assigned{deoWeekConnected > 0 ? ` (incl. ${deoWeekConnected} DEO)` : ''}</span>
          <span style={{ color }}>{pct}%</span>
        </div>
        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--ccmc-surface2)' }}>
          <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(pct, 100)}%`, background: `var(--ccmc-surface2)` }} />
        </div>
      </div>

      {/* 7-day mini chart */}
      <div className="grid grid-cols-7 gap-1">
        {hrt.daily.map(d => {
          const isDeoBased = d.attempted === 0 && (d.deo_calls || 0) > 0;
          const effective  = d.attempted > 0 ? d.attempted : (d.deo_calls || 0);
          const barMax     = maxDay || 1;
          const totalH     = Math.round((effective / barMax) * 44);
          const connH      = d.attempted > 0
            ? Math.round((d.connected     / d.attempted) * totalH)
            : (isDeoBased ? totalH : 0);
          const ncH        = d.attempted > 0
            ? Math.round((d.not_connected / d.attempted) * totalH)
            : 0;
          const otherH     = Math.max(totalH - connH - ncH, 0);

          return (
            <div key={d.date} className="flex flex-col items-center gap-0.5">
              {/* Day label */}
              <div className="text-xs font-semibold"
                style={{
                  color: d.is_today ? color : 'var(--ccmc-text-hint)',
                  textDecoration: d.is_today ? 'underline' : 'none',
                }}>
                {d.day}
              </div>
              {/* Bar */}
              <div className="w-full flex flex-col-reverse justify-start overflow-hidden rounded"
                style={{ height: 44, background: 'var(--ccmc-surface)', position: 'relative' }}>
                {d.is_future ? (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-xs" style={{ color: 'var(--ccmc-text-sec)' }}>—</span>
                  </div>
                ) : effective === 0 ? (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-xs" style={{ color: 'var(--ccmc-text-sec)' }}>0</span>
                  </div>
                ) : (
                  <>
                    {connH > 0  && <div style={{ height: connH,  background: isDeoBased ? 'var(--ccmc-accent-fill)' : 'var(--ccmc-good)', width: '100%', flexShrink: 0 }} />}
                    {otherH > 0 && <div style={{ height: otherH, background: 'var(--ccmc-accent-fill)',                          width: '100%', flexShrink: 0 }} />}
                    {ncH > 0    && <div style={{ height: ncH,    background: 'var(--ccmc-critical)',                          width: '100%', flexShrink: 0 }} />}
                  </>
                )}
              </div>
              {/* Attempt / DEO count */}
              <div className="text-xs font-semibold"
                style={{ color: isDeoBased ? 'var(--ccmc-info)' : (d.is_today ? color : 'var(--ccmc-text-sec)') }}>
                {d.is_future ? '' : effective}
              </div>
              {/* Connected / missed */}
              {!d.is_future && effective > 0 && (
                <div className="text-xs leading-none text-center">
                  <div style={{ color: isDeoBased ? 'var(--ccmc-info)' : 'var(--ccmc-good)' }}>
                    {isDeoBased ? effective : d.connected}✓
                  </div>
                  {!isDeoBased && d.not_connected > 0 && (
                    <div style={{ color: 'var(--ccmc-critical)' }}>{d.not_connected}✗</div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Main component ─────────────────────────────────────────────────────── */
export default function HRTCallPerformance({ user, defaultDate }) {
  const { theme } = useTheme();
  const bright = theme === 'bright';

  const today = new Date().toISOString().slice(0, 10);
  const [tab,      setTab]      = useState('daily');   // 'daily' | 'weekly'
  const [data,     setData]     = useState([]);
  const [weekly,   setWeekly]   = useState({ hrts: [], week_start: '', week_end: '' });
  const [loading,  setLoading]  = useState(false);
  const [date,     setDate]     = useState(defaultDate || today);
  const [drill,    setDrill]    = useState(null);
  const [expanded, setExpanded] = useState(true);

  const loadDaily = useCallback(() => {
    const p = new URLSearchParams();
    if (date) p.set('date', date);
    apiFetch(`${API}/hrt-call-performance?${p}`)
      .then(r => r.json())
      .then(d => { setData(d.hrts || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [date]);

  const loadWeekly = useCallback(() => {
    apiFetch(`${API}/hrt-weekly-performance`)
      .then(r => r.json())
      .then(d => { setWeekly(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (tab === 'daily')  loadDaily();
    else                  loadWeekly();
  }, [tab, loadDaily, loadWeekly]);

  const openDrill = (hrt, col) => {
    if (col.drillStatus === null) return;
    setDrill({ hrtCode: hrt.hrt_code, hrtName: hrt.hrt_name, status: col.drillStatus });
  };

  const totals = STAT_COLS.reduce((acc, c) => {
    acc[c.key] = data.reduce((s, h) => s + (h[c.key] || 0), 0);
    return acc;
  }, {});

  /* max daily calls for weekly scaling — include DEO data when system has none */
  const maxDay = Math.max(
    1,
    ...weekly.hrts.flatMap(h => h.daily.map(d =>
      d.attempted > 0 ? d.attempted : (d.deo_calls || 0)
    ))
  );

  const panelBorder = '1px solid var(--ccmc-info-bg)';
  const panelBg     = 'var(--ccmc-panel)';

  return (
    <div className="rounded-xl overflow-hidden"
      style={{ background: panelBg, border: panelBorder }}>

      {/* ── Toolbar ───────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-5 py-3 border-b"
        style={{ borderColor: 'var(--ccmc-border)' }}>
        <div className="flex items-center gap-3">
          <Phone className="w-4 h-4" style={{ color: 'var(--ccmc-info)' }} />
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)' }}>
            HRT Call Performance
          </h2>
          <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
            style={{ background: 'var(--ccmc-info-bg)', color: 'var(--ccmc-info)' }}>
            {data.some(h => h.deo_source) ? 'INCLUDES JUNE 2026 RECORDS' : 'APP RECORDS'}
          </span>
          {/* Daily/Weekly tabs */}
          <div className="flex rounded-lg overflow-hidden ml-2"
            style={{ border: '1px solid var(--ccmc-border)' }}>
            {[['daily', BarChart2, 'Daily'], ['weekly', Calendar, 'Weekly']].map(([t, Icon, label]) => (
              <button key={t} onClick={() => setTab(t)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-all"
                style={{
                  background: tab === t ? 'var(--ccmc-accent-fill)' : 'transparent',
                  color:      tab === t ? 'var(--ccmc-on-accent)' : 'var(--ccmc-text-hint)',
                }}>
                <Icon className="w-3 h-3" /> {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {tab === 'daily' && (
            <input type="date" aria-label="Date" value={date} onChange={e => setDate(e.target.value)}
              className="px-2 py-1 rounded text-xs outline-none"
              style={{
                background: 'var(--ccmc-surface)',
                border:     '1px solid var(--ccmc-border)',
                color:      'var(--ccmc-text-sec)',
                
              }} />
          )}
          {tab === 'weekly' && weekly.week_start && (
            <span className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
              {weekly.week_start} → {weekly.week_end}
            </span>
          )}
          <button aria-label="Refresh call figures" onClick={() => { setLoading(true); (tab === 'daily' ? loadDaily : loadWeekly)(); }} disabled={loading}
            className="p-1.5 rounded transition-all"
            style={{ background: 'var(--ccmc-info-bg)', color: 'var(--ccmc-info)' }}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button aria-label="Show or hide call figures" aria-expanded={expanded} onClick={() => setExpanded(v => !v)} className="p-1.5 rounded"
            style={{ color: 'var(--ccmc-text-hint)' }}>
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {expanded && (
        <>
          {/* ── DAILY TAB ───────────────────────────────────────────── */}
          {tab === 'daily' && (
            <>
              {/* Summary strip */}
              {data.length > 0 && (
                <div className="grid px-5 py-2.5 border-b gap-2"
                  style={{
                    borderColor: 'var(--ccmc-border)',
                    gridTemplateColumns: `repeat(${STAT_COLS.length}, minmax(0,1fr))`,
                  }}>
                  {STAT_COLS.map(c => (
                    <div key={c.key} className="text-center">
                      <div className="text-sm font-semibold" style={{ color: c.color }}>{totals[c.key] ?? 0}</div>
                      <div className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>{c.label}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* Table */}
              <div className="overflow-x-auto">
                {loading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="w-5 h-5 border-2 rounded-full animate-spin"
                      style={{ borderColor: 'var(--ccmc-border)', borderTopColor: 'var(--ccmc-info)' }} />
                  </div>
                ) : data.length === 0 ? (
                  <div className="text-center py-8 text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                    No call data for selected date
                  </div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--ccmc-border)' }}>
                        <th className="text-left px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
                          style={{ color: 'var(--ccmc-text-hint)' }}>HRT</th>
                        <th className="text-left px-3 py-2.5 text-xs font-semibold"
                          style={{ color: 'var(--ccmc-text-hint)' }}>PHCs</th>
                        {STAT_COLS.map(c => (
                          <th key={c.key} className="text-center px-2 py-2.5 text-xs font-semibold whitespace-nowrap"
                            style={{ color: c.color }}>{c.label}</th>
                        ))}
                        <th className="text-center px-2 py-2.5 text-xs font-semibold whitespace-nowrap"
                          style={{ color: 'var(--ccmc-good)' }}>DEO Calls</th>
                        <th className="px-3 py-2.5 text-xs font-semibold whitespace-nowrap"
                          style={{ color: 'var(--ccmc-text-hint)' }}>Last Call</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.map(hrt => {
                        const hrtColor = 'var(--ccmc-text-sec)';
                        const ncToday  = (hrt.no_response || 0) + (hrt.switched_off || 0) + (hrt.wrong_number || 0);
                        const hasAlert = ncToday >= 5;
                        return (
                          <tr key={hrt.hrt_code}
                            style={{
                              borderBottom: '1px solid var(--ccmc-border)',
                              background: hasAlert ? 'var(--ccmc-critical-bg)' : 'transparent',
                            }}
                            onMouseEnter={e => e.currentTarget.style.background = 'var(--ccmc-surface)'}
                            onMouseLeave={e => e.currentTarget.style.background = hasAlert ? 'var(--ccmc-critical-bg)' : 'transparent'}>

                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
                                  style={{ background: `color-mix(in srgb, ${hrtColor} 13%, transparent)`, color: hrtColor }}>{hrt.hrt_code}</span>
                                <span className="text-xs font-semibold whitespace-nowrap"
                                  style={{ color: 'var(--ccmc-text)' }}>{hrt.hrt_name}</span>
                                {hasAlert && (
                                  <span className="flex items-center gap-0.5 text-xs font-semibold"
                                    style={{ color: 'var(--ccmc-critical)' }}>
                                    <AlertTriangle className="w-2.5 h-2.5" /> {ncToday} missed
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="px-3 py-3">
                              <div className="text-xs max-w-[200px] leading-relaxed" style={{ color: 'var(--ccmc-text-hint)' }}>
                                {hrt.phcs.join(' · ')}
                              </div>
                            </td>

                            {STAT_COLS.map(c => {
                              const val = hrt[c.key] ?? 0;
                              const isDrillable = c.drillStatus !== null;
                              const isNcCol = NON_CONNECTED_KEYS.includes(c.key);
                              return (
                                <td key={c.key} className="px-2 py-3 text-center">
                                  {isDrillable ? (
                                    <button onClick={() => openDrill(hrt, c)}
                                      className="text-sm font-semibold px-2 py-0.5 rounded transition-all min-w-[32px]"
                                      style={{
                                        color:      isNcCol && val >= 5 ? 'var(--ccmc-critical)' : c.color,
                                        background: isNcCol && val >= 5 ? 'var(--ccmc-critical-bg)' : `color-mix(in srgb, ${c.color} 8%, transparent)`,
                                        fontWeight: isNcCol && val >= 5 ? 900 : 700,
                                      }}
                                      onMouseEnter={e => { e.currentTarget.style.background = `color-mix(in srgb, ${c.color} 16%, transparent)`; e.currentTarget.style.transform = 'scale(1.1)'; }}
                                      onMouseLeave={e => { e.currentTarget.style.background = isNcCol && val >= 5 ? 'var(--ccmc-critical-bg)' : `color-mix(in srgb, ${c.color} 8%, transparent)`; e.currentTarget.style.transform = 'scale(1)'; }}>
                                      {val}
                                    </button>
                                  ) : (
                                    <span className="text-sm font-semibold" style={{ color: c.color }}>{val}</span>
                                  )}
                                </td>
                              );
                            })}

                            <td className="px-2 py-3 text-center">
                              {hrt.deo_calls != null ? (
                                <span className="text-sm font-semibold px-2 py-0.5 rounded"
                                  style={{ background: 'var(--ccmc-good-bg)', color: 'var(--ccmc-good)' }}>
                                  {hrt.deo_calls}
                                </span>
                              ) : (
                                <span className="text-xs" style={{ color: 'var(--ccmc-text-sec)' }}>—</span>
                              )}
                            </td>
                            <td className="px-3 py-3">
                              <div className="text-xs whitespace-nowrap" style={{ color: 'var(--ccmc-text-hint)' }}>
                                {hrt.last_call_date
                                  ? <>{hrt.last_call_date}{hrt.last_call_time && <span className="ml-1">{hrt.last_call_time}</span>}</>
                                  : '—'}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}

          {/* ── WEEKLY TAB ──────────────────────────────────────────── */}
          {tab === 'weekly' && (
            <div className="p-4">
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="w-6 h-6 border-2 rounded-full animate-spin"
                    style={{ borderColor: 'var(--ccmc-border)', borderTopColor: 'var(--ccmc-info)' }} />
                </div>
              ) : weekly.hrts.length === 0 ? (
                <div className="text-center py-10 text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                  No weekly call data available
                </div>
              ) : (
                <>
                  {/* Legend */}
                  <div className="flex items-center gap-4 mb-4 text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: 'var(--ccmc-good)' }} /> Connected</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: 'var(--ccmc-critical)' }} /> Not Connected</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: 'var(--ccmc-accent-fill)' }} /> Other</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: 'var(--ccmc-accent-fill)' }} /> DEO-sourced (no system log)</span>
                    <span className="flex items-center gap-1.5 ml-2">
                      <AlertTriangle className="w-3 h-3" style={{ color: 'var(--ccmc-critical)' }} />
                      Red border = ≥5 missed calls today
                    </span>
                  </div>
                  {/* HRT grid — 2 columns */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {weekly.hrts.map(hrt => (
                      <WeeklyCard key={hrt.hrt_code} hrt={hrt} maxDay={maxDay} bright={bright} />
                    ))}
                  </div>
                  {/* Weekly totals row */}
                  <div className="mt-4 rounded-xl px-5 py-3 flex flex-wrap gap-5"
                    style={{
                      background: 'var(--ccmc-info-bg)',
                      border:     '1px solid var(--ccmc-border)',
                    }}>
                    <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-info)' }}>
                      Week Totals (all HRTs)
                    </span>
                    {[
                      ['Total Calls', weekly.hrts.reduce((s, h) => {
                        const deo = h.daily.reduce((d2, d) => d2 + (d.attempted === 0 && d.deo_calls > 0 ? d.deo_calls : 0), 0);
                        return s + h.week_attempted + deo;
                      }, 0), 'var(--ccmc-info)'],
                      ['Connected', weekly.hrts.reduce((s, h) => {
                        const deo = h.daily.reduce((d2, d) => d2 + (d.attempted === 0 && d.deo_calls > 0 ? d.deo_calls : 0), 0);
                        return s + h.week_connected + deo;
                      }, 0), 'var(--ccmc-good)'],
                      ['Not Connected', weekly.hrts.reduce((s, h) => s + h.week_not_connected, 0), 'var(--ccmc-critical)'],
                    ].map(([label, val, color]) => (
                      <span key={label} className="text-xs" style={{ color: 'var(--ccmc-text-sec)' }}>
                        {label}: <strong style={{ color }}>{val}</strong>
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}

      {drill && (
        <DrillModal
          hrtCode={drill.hrtCode} hrtName={drill.hrtName}
          status={drill.status}  date={tab === 'daily' ? date : ''}
          role={user.role}       onClose={() => setDrill(null)}
          bright={bright}
        />
      )}
    </div>
  );
}
