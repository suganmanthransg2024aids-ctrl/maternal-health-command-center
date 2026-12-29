import { useEffect, useState, useCallback } from 'react';
import { BarChart2, TrendingUp, Users, AlertTriangle, RefreshCw, Activity, ShieldAlert } from 'lucide-react';
import { apiFetch } from '../api';

const API = '/api';



/* ── Reusable chart primitives ──────────────────────────────── */
function HBar({ label, value, max, color }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="flex items-center gap-2 py-0.5">
      <span className="text-xs truncate flex-shrink-0" style={{ width: 130, color: 'var(--ccmc-text-sec)' }}>
        {label}
      </span>
      <div className="flex-1 h-3.5 rounded-full overflow-hidden" style={{ background: 'var(--ccmc-border-s)' }}>
        <div className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, background: color, minWidth: value > 0 ? 4 : 0 }} />
      </div>
      <span className="text-xs font-semibold flex-shrink-0 w-8 text-right" style={{ color }}>{value}</span>
    </div>
  );
}

function VBars({ data, height = 100 }) {
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <div className="flex items-end gap-1" style={{ height: height + 32 }}>
      {data.map((d, i) => {
        const h = Math.max(d.value > 0 ? 4 : 0, Math.round((d.value / max) * height));
        return (
          <div key={i} className="flex-1 flex flex-col items-center gap-0.5">
            {d.value > 0 && (
              <span className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>{d.value}</span>
            )}
            <div className="w-full rounded-t transition-all duration-700"
              style={{ height: h, background: d.color || 'var(--ccmc-accent-fill)', minHeight: d.value > 0 ? 4 : 0 }} />
            <span className="text-xs text-center leading-tight break-all"
              style={{ color: 'var(--ccmc-text-hint)', maxWidth: '100%', wordBreak: 'break-all' }}>
              {d.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="rounded-xl p-4 flex items-center gap-3"
      style={{ background: 'var(--ccmc-panel)', border: `1px solid color-mix(in srgb, ${color} 15%, transparent)` }}>
      <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
        style={{ background: `color-mix(in srgb, ${color} 8%, transparent)` }}>
        <Icon className="w-5 h-5" style={{ color }} />
      </div>
      <div>
        <div className="text-xl font-semibold" style={{ color }}>
          {typeof value === 'number' ? value.toLocaleString() : (value ?? '—')}
        </div>
        <div className="text-xs font-semibold" style={{ color: 'var(--ccmc-text-hint)' }}>
          {label}
        </div>
      </div>
    </div>
  );
}

function SectionBox({ title, icon: Icon, iconColor, children }) {
  return (
    <div className="rounded-xl overflow-hidden"
      style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
      <div className="flex items-center gap-2 px-5 py-3 border-b" style={{ borderColor: 'var(--ccmc-border)' }}>
        <Icon className="w-4 h-4" style={{ color: iconColor || 'var(--ccmc-info)' }} />
        <h3 className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)', }}>
          {title}
        </h3>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

export default function ExecutiveAnalytics({ user, refreshTrigger }) {
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    apiFetch(`${API}/executive-analytics`)
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load, refreshTrigger]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="w-10 h-10 border-2 rounded-full animate-spin"
          style={{ borderColor: 'var(--ccmc-border-s)', borderTopColor: 'var(--ccmc-info)' }} />
      </div>
    );
  }

  if (!data) return (
    <div className="text-center py-20 text-sm" style={{ color: 'var(--ccmc-text-hint)' }}>
      Failed to load analytics data
    </div>
  );

  const phcData     = data.phc_data     || [];
  const hrtData     = data.hrt_data     || [];
  const trend       = data.monthly_trend || [];
  const upcomingPhc = data.upcoming_phc  || [];

  const maxPhcHR    = Math.max(...phcData.map(d => d.high_risk),   1);
  const maxHrtHR    = Math.max(...hrtData.map(d => d.high_risk),   1);
  const maxUpcoming = Math.max(...upcomingPhc.map(d => d.count),   1);

  // Monthly trend bars
  const trendDeliveries = trend.map(t => ({
    label: t.month.slice(5),
    value: t.deliveries,
    color: 'var(--ccmc-info)',
  }));
  const trendHighRisk = trend.map(t => ({
    label: t.month.slice(5),
    value: t.high_risk,
    color: 'var(--ccmc-warning)',
  }));

  // Month labels with year
  const monthLabel = (m) => {
    const [y, mo] = m.split('-');
    const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return `${names[parseInt(mo,10)-1]} ${y}`;
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">
            Executive Analytics Dashboard
          </h1>
          <p className="page-subtitle mt-1" style={{ color: 'var(--ccmc-text-hint)' }}>
            {user.role} · Live intelligence from {data.total?.toLocaleString()} maternal records across {data.total_phcs} PHCs
          </p>
        </div>
        <button onClick={() => { setLoading(true); load(); }} className="btn-ghost">
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard icon={Users}       label="Total Mothers"   value={data.total}           color={'var(--ccmc-info)'} />
        <StatCard icon={ShieldAlert} label="High Risk Mothers" value={data.total_high_risk} color={'var(--ccmc-warning)'} />
        <StatCard icon={Activity}    label="Due ≤7 Days"    value={data.due_7_days}      color={'var(--ccmc-warning)'} />
        <StatCard icon={TrendingUp}  label="Overdue EDD"    value={data.overdue_edd}     color={'var(--ccmc-critical)'} />
        <StatCard icon={BarChart2}   label="Active PHCs"    value={data.total_phcs}      color={'var(--ccmc-info)'} />
      </div>

      {/* PHC Charts — two columns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionBox title="High Risk Mothers by PHC" icon={ShieldAlert} iconColor={'var(--ccmc-warning)'}>
          <div className="space-y-1">
            {phcData.slice(0, 15).map(d => (
              <HBar key={d.phc} label={d.phc} value={d.high_risk} max={maxPhcHR}
                color={'var(--ccmc-warning)'} badge={d.critical} />
            ))}
            {phcData.length === 0 && (
              <p className="text-xs text-center py-4" style={{ color: 'var(--ccmc-text-hint)' }}>No data</p>
            )}
          </div>
        </SectionBox>

        <SectionBox title="Due Soon by PHC (≤7 Days)" icon={AlertTriangle} iconColor={'var(--ccmc-warning)'}>
          <div className="space-y-1">
            {upcomingPhc.filter(d => (d.due_7 || 0) > 0).slice(0, 15).map(d => (
              <HBar key={d.phc} label={d.phc} value={d.due_7 || 0}
                max={Math.max(...upcomingPhc.map(x => x.due_7 || 0), 1)} color={'var(--ccmc-warning)'} />
            ))}
            {upcomingPhc.filter(d => (d.due_7 || 0) > 0).length === 0 && (
              <p className="text-xs text-center py-4" style={{ color: 'var(--ccmc-text-hint)' }}>No upcoming deliveries</p>
            )}
          </div>
        </SectionBox>
      </div>

      {/* HRT Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionBox title="High Risk Distribution by HRT" icon={Activity} iconColor={'var(--ccmc-info)'}>
          <div className="space-y-3">
            {hrtData.map(d => {
              const color = 'var(--ccmc-text-sec)';
              const pct = d.total > 0 ? Math.round((d.high_risk / d.total) * 100) : 0;
              return (
                <div key={d.hrt}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded flex items-center justify-center text-xs font-semibold text-white"
                        style={{ background: color }}>{d.hrt.slice(-1)}</div>
                      <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-text)' }}>{d.hrt_name}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span style={{ color }}>{d.high_risk} HR</span>
                      <span style={{ color: 'var(--ccmc-text-hint)' }}>{pct}%</span>
                    </div>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--ccmc-border-s)' }}>
                    <div className="h-full rounded-full"
                      style={{ width: `${Math.round((d.high_risk / Math.max(maxHrtHR, 1)) * 100)}%`, background: color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </SectionBox>

        <SectionBox title="Delivered by HRT" icon={Activity} iconColor={'var(--ccmc-good)'}>
          <div className="space-y-3">
            {hrtData.map(d => {
              const color = 'var(--ccmc-text-sec)';
              return (
                <div key={d.hrt}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded flex items-center justify-center text-xs font-semibold text-white"
                        style={{ background: color }}>{d.hrt.slice(-1)}</div>
                      <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-text)' }}>{d.hrt}</span>
                      <span className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                        {d.phcs.length} PHC{d.phcs.length !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-pill-success-text)' }}>{d.delivered ?? 0}</span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--ccmc-border-s)' }}>
                    <div className="h-full rounded-full"
                      style={{
                        width: `${Math.round(((d.delivered ?? 0) / Math.max(...hrtData.map(x => x.delivered ?? 0), 1)) * 100)}%`,
                        background: 'var(--ccmc-good)',
                      }} />
                  </div>
                </div>
              );
            })}
          </div>
        </SectionBox>
      </div>

      {/* Monthly Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionBox title="Monthly Delivery Timeline (EDD-based)" icon={TrendingUp} iconColor={'var(--ccmc-info)'}>
          <VBars data={trendDeliveries} height={100} />
          <div className="flex flex-wrap gap-2 mt-2">
            {trend.map((t, i) => (
              <div key={i} className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                {monthLabel(t.month)}: <b style={{ color: 'var(--ccmc-info)' }}>{t.deliveries}</b>
              </div>
            ))}
          </div>
        </SectionBox>

        <SectionBox title="Monthly High Risk Trend (Active AN Mothers)" icon={TrendingUp} iconColor={'var(--ccmc-warning)'}>
          <VBars data={trendHighRisk} height={100} />
          <div className="flex flex-wrap gap-2 mt-2">
            {trend.map((t, i) => (
              <div key={i} className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                {monthLabel(t.month)}: <b style={{ color: 'var(--ccmc-warning)' }}>{t.high_risk}</b>
              </div>
            ))}
          </div>
        </SectionBox>
      </div>

      {/* Upcoming by PHC */}
      <div className="grid grid-cols-1 gap-4">
        <SectionBox title="Upcoming Deliveries by PHC (Next 30 Days)" icon={BarChart2} iconColor={'var(--ccmc-info)'}>
          <div className="space-y-1">
            {upcomingPhc.map(d => (
              <HBar key={d.phc} label={d.phc} value={d.count} max={maxUpcoming}
                color={'var(--ccmc-info)'} badge={d.critical} />
            ))}
            {upcomingPhc.length === 0 && (
              <p className="text-xs text-center py-4" style={{ color: 'var(--ccmc-text-hint)' }}>
                No upcoming deliveries in 30 days
              </p>
            )}
          </div>
          {upcomingPhc.length > 0 && (
            <div className="mt-3 pt-3 border-t" style={{ borderColor: 'var(--ccmc-border)' }}>
              <div className="grid grid-cols-2 gap-2 text-center">
                <div>
                  <div className="text-lg font-semibold" style={{ color: 'var(--ccmc-warning)' }}>
                    {upcomingPhc.reduce((s, d) => s + d.due_7, 0)}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>Due ≤7 Days</div>
                </div>
                <div>
                  <div className="text-lg font-semibold" style={{ color: 'var(--ccmc-info)' }}>
                    {upcomingPhc.reduce((s, d) => s + d.count, 0)}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>Total Upcoming</div>
                </div>
              </div>
            </div>
          )}
        </SectionBox>
      </div>

      {/* PHC Performance Table */}
      <div className="rounded-xl overflow-hidden"
        style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
        <div className="flex items-center gap-2 px-5 py-3 border-b" style={{ borderColor: 'var(--ccmc-border)' }}>
          <BarChart2 className="w-4 h-4" style={{ color: 'var(--ccmc-info)' }} />
          <h3 className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)', }}>
            PHC Performance Analytics
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>PHC / UPHC</th><th>HRT</th>
                <th className="text-right">Total</th>
                <th className="text-right">High Risk</th>
                <th className="text-right">Risk %</th>
              </tr>
            </thead>
            <tbody>
              {phcData.map(p => {
                const riskPct = p.total > 0 ? Math.round((p.high_risk / p.total) * 100) : 0;
                const hc = 'var(--ccmc-text-sec)';
                return (
                  <tr key={p.phc}>
                    <td className="font-semibold" style={{ color: 'var(--ccmc-text)' }}>{p.phc}</td>
                    <td>
                      <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
                        style={{ background: `color-mix(in srgb, ${hc} 8%, transparent)`, color: hc }}>
                        {p.hrt}
                      </span>
                    </td>
                    <td className="text-right font-semibold" style={{ color: 'var(--ccmc-text)' }}>{p.total}</td>
                    <td className="text-right font-semibold" style={{ color: 'var(--ccmc-pill-warning-text)' }}>{p.high_risk}</td>
                    <td className="text-right">
                      <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
                        style={{
                          background: riskPct > 50 ? 'var(--ccmc-pill-critical-bg)' : riskPct > 25 ? 'var(--ccmc-pill-warning-bg)' : 'var(--ccmc-pill-success-bg)',
                          color:      riskPct > 50 ? 'var(--ccmc-pill-critical-text)' : riskPct > 25 ? 'var(--ccmc-pill-warning-text)' : 'var(--ccmc-pill-success-text)',
                        }}>
                        {riskPct}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* HRT Performance Table */}
      <div className="rounded-xl overflow-hidden"
        style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
        <div className="flex items-center gap-2 px-5 py-3 border-b" style={{ borderColor: 'var(--ccmc-border)' }}>
          <Users className="w-4 h-4" style={{ color: 'var(--ccmc-info)' }} />
          <h3 className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)', }}>
            HRT Performance Analytics
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>HRT</th><th>Staff Nurse</th><th>PHCs</th>
                <th className="text-right">Total</th>
                <th className="text-right">High Risk</th>
                <th className="text-right">Risk %</th>
              </tr>
            </thead>
            <tbody>
              {hrtData.map(h => {
                const color   = 'var(--ccmc-text-sec)';
                const riskPct = h.total > 0 ? Math.round((h.high_risk / h.total) * 100) : 0;
                return (
                  <tr key={h.hrt}>
                    <td>
                      <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
                        style={{ background: `color-mix(in srgb, ${color} 8%, transparent)`, color }}>
                        {h.hrt}
                      </span>
                    </td>
                    <td className="font-semibold" style={{ color: 'var(--ccmc-text)' }}>{h.hrt_name}</td>
                    <td className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                      {h.phcs.join(', ')}
                    </td>
                    <td className="text-right font-semibold" style={{ color: 'var(--ccmc-text)' }}>{h.total}</td>
                    <td className="text-right font-semibold" style={{ color: 'var(--ccmc-pill-warning-text)' }}>{h.high_risk}</td>
                    <td className="text-right">
                      <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
                        style={{
                          background: riskPct > 50 ? 'var(--ccmc-pill-critical-bg)' : riskPct > 25 ? 'var(--ccmc-pill-warning-bg)' : 'var(--ccmc-pill-success-bg)',
                          color:      riskPct > 50 ? 'var(--ccmc-pill-critical-text)' : riskPct > 25 ? 'var(--ccmc-pill-warning-text)' : 'var(--ccmc-pill-success-text)',
                        }}>
                        {riskPct}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
