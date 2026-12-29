import { useEffect, useState } from 'react';
import { pressable } from '../pressable';
import { useTheme } from '../theme';
import {
 Phone,

  BarChart2, Bell,
} from 'lucide-react';
import { apiFetch } from '../api';
import PostdatedEDDModal  from './PostdatedEDDModal';
import DrillDownModal     from './DrillDownModal';
import HRTCallPerformance from './HRTCallPerformance';
import DeliveryTimeline   from './DeliveryTimeline';
import PHCPieCharts       from './PHCPieCharts';

const API = '/api';




function Figure({ label, value, note, tone = 'text', onClick }) {
  return (
    <button onClick={onClick} className="card card-press flex flex-col items-start text-left p-4 sm:p-5">
      <span className="block text-sm font-medium" style={{ color: 'var(--ccmc-text-sec)' }}>{label}</span>
      <span className="metric block mt-1" style={{ color: `var(--ccmc-${value > 0 ? tone : 'text'})` }}>
        {value?.toLocaleString() ?? '…'}
      </span>
      <span className="block mt-1 text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>{note}</span>
    </button>
  );
}

function FigureGroup({ title, columns, children }) {
  return (
    <section>
      <h2 className="text-base font-semibold mb-3">{title}</h2>
      <div className={`grid grid-cols-2 gap-3 ${columns}`}>{children}</div>
    </section>
  );
}

/* ── Main Dashboard ───────────────────────────────────────────────────────── */
export default function DashboardOverview({ stats, user, setActivePage, openPatient, refreshTrigger }) {
  const { theme } = useTheme();
  const bright = theme === 'bright';

  const [alerts,        setAlerts]        = useState([]);
  const [phcData,       setPHCData]       = useState([]);
  const [hrtCallData,   setHrtCallData]   = useState([]);
  const [showPostdated, setShowPostdated] = useState(false);
  const [drillDown,     setDrillDown]     = useState(null);
  const [autoSync,      setAutoSync]      = useState(null); // null until loaded
  const [toggling,      setToggling]      = useState(false);

  const isAdmin = Boolean(user?.full_access);

  useEffect(() => {
    if (!isAdmin) return;
    apiFetch(`${API}/sync-status`)
      .then(r => r.json())
      .then(d => setAutoSync(Boolean(d.auto_enabled)))
      .catch(() => {});
  }, [isAdmin]);

  const setSyncMode = async (enabled) => {
    if (toggling || autoSync === enabled) return;
    setToggling(true);
    try {
      const r = await apiFetch(`${API}/sync-auto`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled, role: user.role }),
      });
      if (r.ok) {
        const d = await r.json();
        setAutoSync(Boolean(d.auto_enabled));
      }
    } catch { /* keep previous mode on failure */ } finally {
      setToggling(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    apiFetch(`${API}/alerts`)
      .then(r => r.json()).then(d => setAlerts(d.alerts || [])).catch(() => {});
    apiFetch(`${API}/phc-analytics`)
      .then(r => r.json()).then(d => setPHCData(d.slice(0, 10))).catch(() => {});
    apiFetch(`${API}/hrt-call-performance`)
      .then(r => r.json()).then(d => setHrtCallData(d.hrts || [])).catch(() => {});
  }, [user, refreshTrigger]);

  const s        = stats || {};
  const p1Alerts = alerts.filter(a => a.priority === 'P1').slice(0, 8);
  const drill    = (metric, title) => () => setDrillDown({ metric, title });

  const C = {
    blue: 'var(--ccmc-info)', red: 'var(--ccmc-critical)', green: 'var(--ccmc-good)',
    amber: 'var(--ccmc-warning)', teal: 'var(--ccmc-text-hint)',
  };

  // PHC table value colors
  const phcClr = bright
    ? { critical: 'var(--ccmc-critical)', veryHigh: 'var(--ccmc-warning)', dueSoon: 'var(--ccmc-info)', delivered: 'var(--ccmc-good)' }
    : { critical: 'var(--ccmc-critical)', veryHigh: 'var(--ccmc-warning)', dueSoon: 'var(--ccmc-info)', delivered: 'var(--ccmc-good)' };

  const hrtChipBg  = 'var(--ccmc-info-bg)';
  const hrtChipClr = 'var(--ccmc-info)';
  const hrtChipBd  = '1px solid var(--ccmc-info-bg)';

  const cardStyle = {
    background: 'var(--ccmc-panel)',
    border: '1px solid var(--ccmc-border)',
  };


  return (
    <div className="space-y-5 fade-in">

      {/* ── Page header ─────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle mt-1">Select any figure to see the mothers behind it.</p>
        </div>
        <div className="flex items-center gap-3">
          {isAdmin && autoSync !== null && (
            <div className="flex items-center rounded-full p-0.5"
              title={autoSync
                ? 'Auto: the spreadsheet is fetched on a schedule'
                : 'Manual: spreadsheet is fetched only when you click Sync Data'}
              style={{ border: '1px solid var(--ccmc-border)', background: 'var(--ccmc-panel)', opacity: toggling ? 0.6 : 1 }}>
              <button onClick={() => setSyncMode(true)} disabled={toggling}
                className="rounded-full px-3 py-1 transition-colors"
                style={{ fontSize: 12, fontWeight: 600,
                  background: autoSync ? 'var(--ccmc-surface2)' : 'transparent',
                  color: autoSync ? 'var(--ccmc-text)' : 'var(--ccmc-text-hint)' }} aria-pressed={autoSync}>
                Auto
              </button>
              <button onClick={() => setSyncMode(false)} disabled={toggling}
                className="rounded-full px-3 py-1 transition-colors"
                style={{ fontSize: 12, fontWeight: 600,
                  background: autoSync ? 'transparent' : 'var(--ccmc-surface2)',
                  color: autoSync ? 'var(--ccmc-text-hint)' : 'var(--ccmc-text)' }} aria-pressed={!autoSync}>
                Manual
              </button>
            </div>
          )}
        </div>
      </div>

      <FigureGroup title="Needs attention" columns="lg:grid-cols-4">
        <Figure label="Due today" value={s.due_today} tone="critical" note="Expected to deliver today" onClick={drill('due_today', 'Mothers Due Today')} />
        <Figure label="Overdue" value={s.overdue_edd} tone="critical" note="Past the due date, no delivery recorded" onClick={() => setShowPostdated(true)} />
        <Figure label="Calls pending" value={s.calls_pending_today} tone="warning" note="Call-backs planned for today" onClick={drill('calls_pending', 'Calls Pending Today')} />
        <Figure label="Follow-ups due" value={s.followups_due_today} tone="warning" note="Visits planned for today" onClick={drill('followups_today', 'Follow-Ups Due Today')} />
      </FigureGroup>

      <FigureGroup title="All mothers" columns="md:grid-cols-3 xl:grid-cols-6">
        <Figure label="Registered" value={s.total_mothers} note="All records" onClick={drill('total', 'All Mothers')} />
        <Figure label="Due in 7 days" value={s.due_7_days} note="Including today" onClick={drill('due_7_days', 'Mothers Due in 7 Days')} />
        <Figure label="Due in 30 days" value={s.due_30_days} note="Including today" onClick={drill('due_30_days', 'Mothers Due in 30 Days')} />
        <Figure label="Delivered" value={s.delivered} note="Now in postnatal care" onClick={drill('delivered', 'Delivered Mothers')} />
        <Figure label="No phone number" value={s.missing_phone} note="Need a field visit" onClick={drill('missing_phone', 'Mothers Without a Phone Number')} />
        <Figure label="Data issues" value={s.validation_issues} note="Missing or invalid details" onClick={() => setActivePage('validation')} />
      </FigureGroup>

      {/* ── Delivery Timeline ──────────────────────────────────────── */}
      <DeliveryTimeline user={user} setActivePage={setActivePage} />

      {/* ── PHC Pie Charts (CHO / DMCHO only) ──────────────────────── */}
      <PHCPieCharts user={user} />

      {/* ── Priority Alerts (full width) ─────────────────────────── */}
      <div>

        {/* Priority alerts */}
        <div className="rounded-xl overflow-hidden" style={cardStyle}>
          <div className="flex items-center justify-between px-6 py-4"
            style={{ borderBottom: '1px solid var(--ccmc-border)' }}>
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4" style={{ color: C.red }} />
              <h2 className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)' }}>Priority Alerts</h2>
            </div>
            <span className="chip"
              style={{
                background: 'var(--ccmc-critical-bg)',
                color: 'var(--ccmc-critical)',
                border: '1px solid var(--ccmc-border)',
              }}>
              P1 · {alerts.filter(a => a.priority === 'P1').length}
            </span>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--ccmc-border)', maxHeight: 256, overflowY: 'auto' }}>
            {p1Alerts.length === 0 ? (
              <div className="px-6 py-8 text-center text-sm" style={{ color: 'var(--ccmc-text-hint)' }}>No urgent alerts</div>
            ) : p1Alerts.map((a, i) => (
              <div key={i} {...pressable(() => openPatient(a.uid))}
                className="flex items-center gap-3 px-5 py-3.5 cursor-pointer transition-colors"
                onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--ccmc-critical-bg)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: C.red }} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold truncate" style={{ color: 'var(--ccmc-text)' }}>{a.mother_name || 'Unknown'}</div>
                  <div className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>{a.phc_display} · {a.alert_type}</div>
                </div>
                {a.days_to_edd != null && (
                  <span className="text-xs font-semibold flex-shrink-0"
                    style={{ color: a.days_to_edd < 0 ? 'var(--ccmc-critical)' : a.days_to_edd < 7 ? 'var(--ccmc-warning)' : 'var(--ccmc-text-hint)' }}>
                    {a.days_to_edd < 0 ? `${Math.abs(a.days_to_edd)}d over` : `${a.days_to_edd}d`}
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="px-5 py-3.5" style={{ borderTop: '1px solid var(--ccmc-border)' }}>
            <button onClick={() => setActivePage('alerts')} className="btn-ghost w-full text-center text-xs py-2">
              View all {alerts.length} alerts →
            </button>
          </div>
        </div>
      </div>

      {/* ── HRT Performance strip ───────────────────────────────────── */}
      {hrtCallData.length > 0 && (
        <div className="rounded-xl overflow-hidden" style={cardStyle}>
          <div className="flex items-center justify-between px-6 py-4"
            style={{ borderBottom: '1px solid var(--ccmc-border)' }}>
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4" style={{ color: C.teal }} />
              <h2 className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)' }}>HRT Performance — Today</h2>
            </div>
            <span className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>Connected · Pending · Follow-ups</span>
          </div>
          <div className="p-5 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
            {hrtCallData.map(h => {
              const c   = 'var(--ccmc-text-sec)';
              const pct = h.total_mothers > 0 ? Math.round((h.calls_connected / h.total_mothers) * 100) : 0;
              const connColor = h.deo_source ? 'var(--ccmc-info)' : 'var(--ccmc-good)';
              return (
                <div key={h.hrt_code} className="rounded-xl p-3 text-center"
                  style={{ background: `color-mix(in srgb, ${c} 8%, transparent)`, border: `1px solid ${c}${'30'}` }}>
                  <div className="text-xs font-semibold mb-0.5" style={{ color: c }}>{h.hrt_code}</div>
                  <div className="text-xs truncate" style={{ color: 'var(--ccmc-text-hint)' }}>{h.hrt_name}</div>
                  {h.deo_source && (
                    <div className="text-xs font-semibold mb-1" style={{ color: 'var(--ccmc-info)' }}>MCH Record</div>
                  )}
                  <div className={`space-y-1.5 text-left ${h.deo_source ? '' : 'mt-3'}`}>
                    {[
                      { label: 'Connected', value: h.calls_connected, color: connColor },
                      { label: 'Pending',   value: h.calls_pending,   color: 'var(--ccmc-text-hint)' },
                      { label: 'FU Due',    value: h.followups_due,   color: 'var(--ccmc-warning)' },
                    ].map(({ label, value, color }) => (
                      <div key={label} className="flex justify-between items-center">
                        <span className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>{label}</span>
                        <span className="text-xs font-semibold" style={{ color }}>{value}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 progress-track">
                    <div className="progress-fill" style={{ width: `${pct}%`, background: h.deo_source ? 'var(--ccmc-accent-fill)' : 'var(--ccmc-good)' }} />
                  </div>
                  <div className="text-xs mt-1" style={{ color: 'var(--ccmc-text-hint)' }}>{pct}% done</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── HRT full table ──────────────────────────────────────────── */}
      <HRTCallPerformance user={user} />

      {/* ── PHC Performance Table ───────────────────────────────────── */}
      <div className="rounded-xl overflow-hidden" style={cardStyle}>
        <div className="flex items-center justify-between px-6 py-4"
          style={{ borderBottom: '1px solid var(--ccmc-border)' }}>
          <div className="flex items-center gap-2">
            <BarChart2 className="w-4 h-4" style={{ color: C.teal }} />
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)' }}>PHC Performance Summary</h2>
          </div>
          <button onClick={() => setActivePage('phc')} className="text-xs font-semibold" style={{ color: C.teal }}>
            Full Analytics →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>PHC / UPHC</th>
                <th>HRT Officer</th>
                <th className="text-right">Total</th>
                <th className="text-right">Due Soon</th>
                <th className="text-right">Delivered</th>
                <th className="text-right">High Risk %</th>
              </tr>
            </thead>
            <tbody>
              {phcData.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-8" style={{ color: 'var(--ccmc-text-hint)' }}>Loading PHC data…</td></tr>
              ) : phcData.map(p => (
                <tr key={p.phc_key} style={{ cursor: 'pointer' }}
                  {...pressable(() => setDrillDown({ metric: `phc:${p.phc_key}`, title: `${p.phc_display} — All Mothers` }), null)}>
                  <td className="font-semibold" style={{ color: 'var(--ccmc-text)' }}>{p.phc_display}</td>
                  <td>
                    <span className="chip mr-2" style={{ background: hrtChipBg, color: hrtChipClr, border: hrtChipBd }}>{p.hrt_code}</span>
                    <span className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>{p.hrt_name}</span>
                  </td>
                  <td className="text-right font-semibold" style={{ color: 'var(--ccmc-text)' }}>{p.total}</td>
                  <td className="text-right font-semibold" style={{ color: phcClr.dueSoon }}>{p.due_soon}</td>
                  <td className="text-right font-semibold" style={{ color: phcClr.delivered }}>{p.delivered}</td>
                  <td className="text-right">
                    <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
                      style={{ background: 'var(--ccmc-info-bg)', color: 'var(--ccmc-info)' }}>{p.risk_pct}%</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Modals ─────────────────────────────────────────────────── */}
      {showPostdated && (
        <PostdatedEDDModal user={user} onClose={() => setShowPostdated(false)}
          openPatient={(uid) => { setShowPostdated(false); openPatient(uid); }} />
      )}
      {drillDown && (
        <DrillDownModal metric={drillDown.metric} title={drillDown.title} user={user}
          onClose={() => setDrillDown(null)}
          openPatient={(uid) => { setDrillDown(null); openPatient(uid); }} />
      )}
    </div>
  );
}
