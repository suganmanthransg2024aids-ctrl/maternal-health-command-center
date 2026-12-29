import { useEffect, useState, useCallback } from 'react';
import { pressable } from '../pressable';
import { HeartCrack, RefreshCw, MapPin, Calendar, Phone } from 'lucide-react';
import { apiFetch } from '../api';

const API = '/api';



function AbortionCard({ m, openPatient }) {
  return (
    <div
      {...pressable(() => openPatient(m.uid))}
      className="rounded-xl p-4 cursor-pointer transition-all"
      style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}
      onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--ccmc-critical)'}
      onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--ccmc-border)'}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold truncate" style={{ color: 'var(--ccmc-text)' }}>
            {m.mother_name || 'Unknown'}
          </div>
          {m.rch_id && (
            <div className="text-xs mt-0.5" style={{ color: 'var(--ccmc-text-hint)' }}>
              RCH: {m.rch_id}
            </div>
          )}
        </div>
        <div className="text-right flex-shrink-0">
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
            style={{
              background: 'var(--ccmc-surface2)',
              color: 'var(--ccmc-text-sec)',
              border: '1px solid var(--ccmc-border)',
            }}>
            {m.abortion_type || 'Abortion'}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
        {m.abortion_date && (
          <span className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />{m.abortion_date}
            {m.days_since_abortion != null && <b style={{ color: 'var(--ccmc-critical)' }}>({m.days_since_abortion}d ago)</b>}
          </span>
        )}
        {m.cell_no && <span className="flex items-center gap-1"><Phone className="w-3 h-3" />{m.cell_no}</span>}
        {m.weeks && <span>Weeks: <b style={{ color: 'var(--ccmc-text)' }}>{m.weeks}</b></span>}
        {m.marked_by && <span>By: {m.marked_by}</span>}
      </div>
    </div>
  );
}

export default function AbortionMonitoring({ openPatient, refreshTrigger }) {
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    apiFetch(`${API}/abortions`)
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Coordinated sync: reload when master pulse or manual refresh fires
  useEffect(() => {
    if (refreshTrigger) {
      load();
    }
  }, [refreshTrigger, load]);

  const byPhc = data?.by_phc || [];
  const typeCounts = data?.type_counts || {};

  return (
    <div className="space-y-5">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">
            Abortion Monitoring
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--ccmc-text-hint)' }}>
            Abortions assigned in the app, grouped by PHC / UPHC
          </p>
        </div>
        <button onClick={() => { setLoading(true); load(); }} disabled={loading} className="btn-ghost">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Total Abortions', val: data?.total,         color: 'var(--ccmc-critical)' },
          { label: 'This Month',      val: data?.this_month,    color: 'var(--ccmc-warning)' },
          { label: 'PHCs Affected',   val: data?.phcs_affected, color: 'var(--ccmc-info)' },
        ].map(({ label, val, color }) => (
          <div key={label} className="rounded-xl p-4 flex items-center gap-3"
            style={{ background: 'var(--ccmc-panel)', border: `1px solid color-mix(in srgb, ${color} 15%, transparent)` }}>
            <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ background: `color-mix(in srgb, ${color} 8%, transparent)` }}>
              <HeartCrack className="w-5 h-5" style={{ color }} />
            </div>
            <div>
              <div className="text-xl font-semibold" style={{ color }}>{val ?? '—'}</div>
              <div className="text-xs font-semibold" style={{ color: 'var(--ccmc-text-hint)' }}>
                {label}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Type breakdown */}
      {Object.keys(typeCounts).length > 0 && (
        <div className="flex flex-wrap gap-2">
          {Object.entries(typeCounts).sort((a, b) => b[1] - a[1]).map(([type, cnt]) => {
            const tc = 'var(--ccmc-text-sec)';
            return (
            <span key={type} className="text-xs font-semibold px-2.5 py-1 rounded-full"
              style={{
                background: `color-mix(in srgb, ${tc} 8%, transparent)`,
                color: tc,
                border: `1px solid color-mix(in srgb, ${tc} 21%, transparent)`,
              }}>
              {type}: {cnt}
            </span>
            );
          })}
        </div>
      )}

      {loading && !data ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 rounded-full animate-spin"
            style={{ borderColor: 'var(--ccmc-border-s)', borderTopColor: 'var(--ccmc-critical)' }} />
        </div>
      ) : byPhc.length === 0 ? (
        <div className="rounded-xl py-16 text-center"
          style={{ background: 'var(--ccmc-surface)', border: '1px solid var(--ccmc-border)' }}>
          <HeartCrack className="w-8 h-8 mx-auto mb-3" style={{ color: 'var(--ccmc-text-hint)' }} />
          <p className="text-sm font-semibold" style={{ color: 'var(--ccmc-text-sec)' }}>
            No abortions recorded
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--ccmc-text-hint)' }}>
            Assign one from a patient's profile via the Delivery / Abortion button
          </p>
        </div>
      ) : (
        /* PHC-wise sections */
        byPhc.map(phc => (
          <div key={phc.phc_key} className="rounded-xl p-4 space-y-3"
            style={{ background: 'var(--ccmc-surface)', border: '1px solid var(--ccmc-border)' }}>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ background: 'var(--ccmc-critical-bg)' }}>
                <MapPin className="w-4 h-4" style={{ color: 'var(--ccmc-critical)' }} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)', }}>
                  {phc.phc_display}
                </div>
                <div className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                  {phc.hrt_code} · {phc.hrt_name}
                </div>
              </div>
              <span className="text-lg font-semibold px-3 py-1 rounded-lg flex-shrink-0"
                style={{ background: 'var(--ccmc-critical-bg)', color: 'var(--ccmc-critical)' }}>
                {phc.count}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {phc.mothers.map(m => (
                <AbortionCard key={m.uid} m={m} openPatient={openPatient} />
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
