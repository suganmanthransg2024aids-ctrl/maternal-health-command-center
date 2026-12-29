import { useEffect, useState, useCallback } from 'react';
import { Bell, AlertTriangle, AlertCircle, Zap, Phone, RefreshCw, PhoneOff, Users } from 'lucide-react';
import Pager from './Pager';
import { apiFetch } from '../api';

const API = '/api';

const ALERT_STYLES = {
  'Due Today':             { color: 'var(--ccmc-critical)', bg: 'var(--ccmc-critical-bg)',  border: 'color-mix(in srgb, var(--ccmc-critical) 35%, transparent)',  icon: Zap },
  'Due Next 3 Days':       { color: 'var(--ccmc-warning)', bg: 'var(--ccmc-warning-bg)',  border: 'color-mix(in srgb, var(--ccmc-warning) 35%, transparent)',  icon: AlertTriangle },
  'Delivery Due ≤7 Days':  { color: 'var(--ccmc-warning)', bg: 'var(--ccmc-warning-bg)', border: 'color-mix(in srgb, var(--ccmc-warning) 35%, transparent)', icon: AlertTriangle },
  'Overdue EDD':           { color: 'var(--ccmc-critical)', bg: 'var(--ccmc-critical-bg)',  border: 'color-mix(in srgb, var(--ccmc-critical) 35%, transparent)',   icon: AlertCircle },
  'No Contact Number':     { color: 'var(--ccmc-warning)', bg: 'var(--ccmc-warning-bg)',  border: 'color-mix(in srgb, var(--ccmc-warning) 35%, transparent)',   icon: Phone },
};

const HIDDEN_ALERT_TYPES = new Set(['Critical Risk Mother', 'Very High Risk']);

const PRIORITY_LABELS = { P1: 'var(--ccmc-critical)', P2: 'var(--ccmc-warning)', P3: 'var(--ccmc-warning)' };


const NC_STATUS_COLOR = {
  'No Response':  'var(--ccmc-critical)',
  'Switched Off': 'var(--ccmc-text-hint)',
  'Wrong Number': 'var(--ccmc-warning)',
  'Busy':         'var(--ccmc-warning)',
};

export default function AlertsCenter({ refreshTrigger }) {

  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter,  setFilter]  = useState('');
  const [page, setPage] = useState(1);
  const [missedPage, setMissedPage] = useState(1);

  const load = useCallback(() => {
    apiFetch(`${API}/alerts`)
      .then(r => r.json()).then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load, refreshTrigger]);

  const alerts    = (data?.alerts || []).filter(a => !HIDDEN_ALERT_TYPES.has(a.alert_type) && (!filter || a.alert_type === filter));
  const types     = [...new Set((data?.alerts || []).filter(a => !HIDDEN_ALERT_TYPES.has(a.alert_type)).map(a => a.alert_type))];
  const hrtAlerts = data?.hrt_nc_alerts || [];
  const nc5x      = data?.nc_5x_mothers || [];

  const cardStyle = {
    background: 'var(--ccmc-panel)',
    border:     '1px solid var(--ccmc-border)',
  };

  return (
    <div className="space-y-4">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">
            Alerts Center
          </h1>
          <p className="page-subtitle mt-1" style={{ color: 'var(--ccmc-text-hint)' }}>
            {data?.total ?? '…'} patient alerts · {hrtAlerts.length > 0 ? `${hrtAlerts.length} HRT non-connected alert${hrtAlerts.length > 1 ? 's' : ''}` : 'no HRT alerts'}
          </p>
        </div>
        <button onClick={() => { setLoading(true); load(); }} disabled={loading} className="btn-ghost">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* ── HRT Non-Connected Call Alerts ──────────────────────────── */}
      {hrtAlerts.length > 0 && (
        <div className="rounded-xl overflow-hidden"
          style={{
            background: 'var(--ccmc-warning-bg)',
            border: '1px solid color-mix(in srgb, var(--ccmc-critical) 35%, transparent)',
          }}>
          {/* Section header */}
          <div className="flex items-center gap-2 px-5 py-3 border-b"
            style={{ borderColor: 'color-mix(in srgb, var(--ccmc-critical) 35%, transparent)', background: 'var(--ccmc-critical-bg)' }}>
            <PhoneOff className="w-4 h-4" style={{ color: 'var(--ccmc-critical)' }} />
            <span className="text-sm font-semibold" style={{ color: 'var(--ccmc-critical)' }}>
              Non-Connected Call Alerts
            </span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
              style={{ background: 'var(--ccmc-critical-bg)', color: 'var(--ccmc-critical)' }}>
              {hrtAlerts.length} HRT{hrtAlerts.length > 1 ? 's' : ''}
            </span>
            <span className="text-xs ml-1" style={{ color: 'var(--ccmc-text-hint)' }}>
              · HRTs with ≥5 unreachable mothers today
            </span>
          </div>
          {/* Alert cards */}
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {hrtAlerts.map(ha => {
              const hrtColor = 'var(--ccmc-text-sec)';
              return (
                <div key={ha.hrt_code}
                  className="rounded-xl p-4"
                  style={{
                    background: 'var(--ccmc-panel)',
                    border: '1px solid color-mix(in srgb, var(--ccmc-critical) 35%, transparent)',
                  }}>
                  {/* HRT name + badge */}
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded"
                        style={{ background: `color-mix(in srgb, ${hrtColor} 13%, transparent)`, color: hrtColor }}>
                        {ha.hrt_code}
                      </span>
                      <span className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)' }}>
                        {ha.hrt_name}
                      </span>
                    </div>
                    <span className="text-[18px] font-semibold" style={{ color: 'var(--ccmc-critical)', }}>
                      {ha.not_connected}
                    </span>
                  </div>
                  {/* PHCs */}
                  <div className="text-xs mb-2.5" style={{ color: 'var(--ccmc-text-hint)' }}>
                    {(ha.phcs || []).slice(0, 4).join(' · ')}{(ha.phcs || []).length > 4 ? ` +${ha.phcs.length - 4}` : ''}
                  </div>
                  {/* Status breakdown */}
                  <div className="flex flex-wrap gap-1.5 mb-2.5">
                    {Object.entries(ha.status_breakdown || {}).map(([st, cnt]) => (
                      <span key={st} className="text-xs font-semibold px-2 py-0.5 rounded-full"
                        style={{
                          background: `color-mix(in srgb, ${NC_STATUS_COLOR[st] || 'var(--ccmc-critical)'} 8%, transparent)`,
                          color: NC_STATUS_COLOR[st] || 'var(--ccmc-critical)',
                          border: `1px solid color-mix(in srgb, ${NC_STATUS_COLOR[st] || 'var(--ccmc-critical)'} 19%, transparent)`,
                        }}>
                        {st}: {cnt}
                      </span>
                    ))}
                  </div>
                  {/* Unreachable count */}
                  <div className="flex items-center gap-1.5 pt-2"
                    style={{ borderTop: '1px solid var(--ccmc-border)' }}>
                    <Users className="w-3 h-3" style={{ color: 'var(--ccmc-critical)' }} />
                    <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-critical)' }}>
                      {ha.not_connected} mothers unreachable today
                    </span>
                    <span className="text-xs ml-auto" style={{ color: 'var(--ccmc-text-hint)' }}>
                      of {ha.total_mothers} assigned
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Patient Alert Summary strip ────────────────────────────── */}
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'Due Today',     value: data.due_today,   color: 'var(--ccmc-critical)', pulse: true },
            { label: 'Due Next 3 Days',value: data.due_3days,  color: 'var(--ccmc-warning)' },
            { label: 'Overdue EDD',   value: data.overdue,     color: 'var(--ccmc-critical)' },
            { label: '5× Not Reached',value: data.nc_5x_count, color: 'var(--ccmc-info)' },
          ].map(({ label, value, color, pulse }) => (
            <div key={label} className="rounded-xl p-4 relative overflow-hidden"
              style={{ ...cardStyle, border: `1px solid color-mix(in srgb, ${color} 19%, transparent)` }}>
              {pulse && value > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full"
                  style={{ background: color }} />
              )}
              <div className="text-2xl font-semibold" style={{ color, }}>
                {value?.toLocaleString() ?? '—'}
              </div>
              <div className="text-xs font-semibold mt-1"
                style={{ color: 'var(--ccmc-text-hint)' }}>{label}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── 5× Not-Connected Mothers ──────────────────────────────── */}
      {nc5x.length > 0 && (
        <div className="rounded-xl overflow-hidden"
          style={{
            background: 'var(--ccmc-warning-bg)',
            border: '1px solid color-mix(in srgb, var(--ccmc-info) 35%, transparent)',
          }}>
          <div className="flex items-center gap-2 px-5 py-3 border-b"
            style={{ borderColor: 'color-mix(in srgb, var(--ccmc-info) 35%, transparent)', background: 'var(--ccmc-info-bg)' }}>
            <PhoneOff className="w-4 h-4" style={{ color: 'var(--ccmc-info)' }} />
            <span className="text-sm font-semibold" style={{ color: 'var(--ccmc-info)' }}>
              Mothers Not Reachable — 5+ Attempts
            </span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
              style={{ background: 'var(--ccmc-info-bg)', color: 'var(--ccmc-info)' }}>
              {nc5x.length} mothers
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="data-table text-xs">
              <thead>
                <tr>
                  <th style={{ color: 'var(--ccmc-text-sec)' }}>Mother Name</th>
                  <th style={{ color: 'var(--ccmc-text-sec)' }}>PHC</th>
                  <th style={{ color: 'var(--ccmc-text-sec)' }}>HRT</th>
                  <th style={{ color: 'var(--ccmc-text-sec)' }}>Phone</th>
                  <th className="text-right" style={{ color: 'var(--ccmc-text-sec)' }}>Failed Attempts</th>
                  <th style={{ color: 'var(--ccmc-text-sec)' }}>EDD</th>
                </tr>
              </thead>
              <tbody>
                {nc5x.slice((missedPage - 1) * 20, missedPage * 20).map((m, i) => (
                  <tr key={m.uid || i}>
                    <td className="font-semibold" style={{ color: 'var(--ccmc-text)' }}>{m.mother_name || '—'}</td>
                    <td style={{ color: 'var(--ccmc-text-hint)' }}>{m.phc_display}</td>
                    <td>
                      <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
                        style={{ background: 'var(--ccmc-info-bg)', color: 'var(--ccmc-info)' }}>
                        {m.hrt_name}
                      </span>
                    </td>
                    <td style={{ color: 'var(--ccmc-text-hint)' }}>{m.cell_no || '—'}</td>
                    <td className="text-right">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                        style={{ background: 'var(--ccmc-info-bg)', color: 'var(--ccmc-info)' }}>
                        {m.nc_count}×
                      </span>
                    </td>
                    <td style={{ color: m.days_to_edd != null && m.days_to_edd <= 3 ? 'var(--ccmc-critical)' : 'var(--ccmc-text-hint)' }}>
                      {m.days_to_edd != null ? `${m.days_to_edd < 0 ? Math.abs(m.days_to_edd) + 'd overdue' : m.days_to_edd + 'd left'}` : m.edd || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={missedPage} perPage={20} total={nc5x.length} onPage={setMissedPage} />
        </div>
      )}

      {/* ── Filter chips ────────────────────────────────────────────── */}
      <div className="flex gap-2 flex-wrap">
        <button onClick={() => { setFilter(''); setPage(1); }}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold"
          style={{
            background: !filter ? 'var(--ccmc-info-bg)' : 'var(--ccmc-surface)',
            color:      !filter ? 'var(--ccmc-info)' : 'var(--ccmc-text-hint)',
            border:     `1px solid ${!filter ? 'color-mix(in srgb, var(--ccmc-info) 35%, transparent)' : 'var(--ccmc-border)'}`,
          }}>
          All Types
        </button>
        {types.map(t => {
          const s = ALERT_STYLES[t] || {};
          return (
            <button key={t} onClick={() => { setFilter(t === filter ? '' : t); setPage(1); }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold"
              style={{
                background: filter === t ? s.bg : 'var(--ccmc-surface)',
                color:      filter === t ? s.color : 'var(--ccmc-text-hint)',
                border:     `1px solid ${filter === t ? s.border : 'var(--ccmc-border)'}`,
              }}>
              {t}
            </button>
          );
        })}
      </div>

      {/* ── Patient Alert table ─────────────────────────────────────── */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 rounded-full animate-spin"
            style={{ borderColor: 'var(--ccmc-border)', borderTopColor: 'var(--ccmc-info)' }} />
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden" style={cardStyle}>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Priority</th><th>Alert Type</th><th>Mother</th>
                  <th>PHC</th><th>HRT</th><th>Phone</th><th>EDD / Days</th>
                </tr>
              </thead>
              <tbody>
                {alerts.length === 0 ? (
                  <tr><td colSpan={7} className="text-center py-8 text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                    No alerts in current filter
                  </td></tr>
                ) : alerts.slice((page - 1) * 50, page * 50).map((a, i) => {
                  const s = ALERT_STYLES[a.alert_type] || {};
                  const Icon = s.icon || Bell;
                  return (
                    <tr key={i}>
                      <td>
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                          style={{
                            background: `color-mix(in srgb, ${PRIORITY_LABELS[a.priority] || 'var(--ccmc-accent-fill)'} 8%, transparent)`,
                            color:       PRIORITY_LABELS[a.priority] || 'var(--ccmc-info)',
                            border:     `1px solid color-mix(in srgb, ${PRIORITY_LABELS[a.priority] || 'var(--ccmc-info)'} 19%, transparent)`,
                          }}>
                          {a.priority}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <Icon className="w-3.5 h-3.5 flex-shrink-0" style={{ color: s.color }} />
                          <span className="text-xs" style={{ color: s.color }}>{a.alert_type}</span>
                        </div>
                      </td>
                      <td className="font-semibold max-w-[160px]" style={{ color: 'var(--ccmc-text)' }}>
                        <div className="truncate">{a.mother_name || '—'}</div>
                      </td>
                      <td className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>{a.phc_display}</td>
                      <td>
                        <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
                          style={{ background: 'var(--ccmc-info-bg)', color: 'var(--ccmc-info)' }}>
                          {a.hrt_name}
                        </span>
                      </td>
                      <td className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>{a.cell_no || 'Missing'}</td>
                      <td className="text-xs" style={{ color: a.days_to_edd < 0 ? 'var(--ccmc-critical)' : 'var(--ccmc-text-hint)' }}>
                        {a.days_to_edd !== null && a.days_to_edd !== undefined
                          ? (a.days_to_edd < 0 ? `${Math.abs(a.days_to_edd)}d overdue` : `${a.days_to_edd}d left`)
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager page={page} perPage={50} total={alerts.length} onPage={setPage} />
        </div>
      )}
    </div>
  );
}
