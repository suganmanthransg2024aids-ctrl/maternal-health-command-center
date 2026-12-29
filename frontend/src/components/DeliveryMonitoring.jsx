import { useEffect, useState, useCallback } from 'react';
import { pressable } from '../pressable';
import { Baby, Clock, AlertTriangle, Heart, RefreshCw, BarChart2, MapPin } from 'lucide-react';
import Pager from './Pager';
import { apiFetch } from '../api';

const API = '/api';


/* ── AN Timeline tabs ───────────────────────────────────────── */
const AN_TABS_BASE = [
  { id: 'an_overdue', label: 'Overdue', color: 'var(--ccmc-critical)', urgent: true },
  { id: 'an_today',  label: 'Due Today',      color: 'var(--ccmc-critical)', urgent: true },
  { id: 'an_w7',    label: 'Within 7 Days',   color: 'var(--ccmc-critical)' },
  { id: 'an_8_14',  label: '8–14 Days',       color: 'var(--ccmc-warning)' },
  { id: 'an_15_30', label: '15–30 Days',      color: 'var(--ccmc-warning)' },
  { id: 'an_31_60', label: '31–60 Days',      color: 'var(--ccmc-info)' },
  { id: 'an_61_90', label: '61–90 Days',      color: 'var(--ccmc-info)' },
  { id: 'an_90plus',label: '> 90 Days',       color: 'var(--ccmc-info)' },
];

/* ── PN tabs ────────────────────────────────────────────────── */
const PN_TABS_BASE = [
  { id: 'pn_1_7',   label: 'Day 1–7',    color: 'var(--ccmc-critical)',  desc: 'Within 7 days of delivery (actual date)' },
  { id: 'pn_8_14',  label: 'Day 8–14',   color: 'var(--ccmc-warning)',  desc: '8–14 days post delivery (actual date)'   },
  { id: 'pn_15_21', label: 'Day 15–21',  color: 'var(--ccmc-good)',  desc: '15–21 days post delivery' },
  { id: 'pn_21_28', label: 'Day 21–28',  color: 'var(--ccmc-good)',  desc: '21–28 days post delivery' },
  { id: 'pn_28_42', label: 'Day 28–42',  color: 'var(--ccmc-good)',  desc: '28–42 days post delivery' },
  { id: 'pn_42plus',label: '> 42 Days',  color: 'var(--ccmc-good)',  desc: 'Beyond 42 days post delivery' },
];

function DeliveryCard({ p, openPatient, accentColor }) {
  const days   = p.days_to_edd;
  const pnDays = p.days_since_delivery;
  const label = p.is_delivered ? (pnDays !== null && pnDays !== undefined ? `PN Day ${pnDays}` : 'Delivered')
              : days === null  ? '—'
              : days === 0     ? 'Due Today!'
              : days < 0       ? `${Math.abs(days)}d post`
              :                  `${days}d left`;
  const dColor  = p.is_delivered ? 'var(--ccmc-good)'
                : days === 0 ? 'var(--ccmc-critical)' : days !== null && days < 0 ? 'var(--ccmc-good)' : accentColor;
  const dateSub = p.is_delivered && p.delivery_date ? `DEL ${p.delivery_date}` : `EDD ${p.edd || '—'}`;

  return (
    <div
      {...pressable(() => openPatient(p.uid))}
      className="rounded-xl p-4 cursor-pointer transition-all"
      style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}
      onMouseEnter={e => e.currentTarget.style.borderColor = accentColor}
      onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--ccmc-border)'}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold truncate" style={{ color: 'var(--ccmc-text)' }}>
            {p.mother_name || 'Unknown'}
          </div>
          <div className="text-xs mt-0.5" style={{ color: 'var(--ccmc-text-hint)' }}>
            {p.phc_display} · {p.hrt_name}
          </div>
        </div>
        <div className="text-right flex-shrink-0">
          <div className="text-base font-semibold" style={{ color: dColor }}>{label}</div>
          <div className="text-xs" style={{ color: dColor }}>{dateSub}</div>
        </div>
      </div>

      <div className="flex items-center gap-3 text-xs mb-2" style={{ color: 'var(--ccmc-text-hint)' }}>
        {p.weeks && <span>Weeks: <b style={{ color: 'var(--ccmc-text)' }}>{p.weeks}</b></span>}
        {p.cell_no && <span>📞 {p.cell_no}</span>}
        {p.gravida && <span>G: <b style={{ color: 'var(--ccmc-text)' }}>{p.gravida}</b></span>}
      </div>

      <div className="flex flex-wrap gap-1.5 items-center">
        {p.birth_plan && p.birth_plan !== 'nan' && p.birth_plan.trim() && (
          <span className="text-xs px-1.5 py-0.5 rounded"
            style={{ background: 'var(--ccmc-pill-info-bg)', color: 'var(--ccmc-pill-info-text)' }}>
            {p.birth_plan}
          </span>
        )}
        {p.delivery_info && p.delivery_info !== 'nan' && p.delivery_info.trim() && (
          <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-good)' }}>
            {p.delivery_info}
          </span>
        )}
      </div>
    </div>
  );
}

function TabBar({ tabs, active, setActive, counts }) {
  return (
    <div className="flex gap-1 p-1 rounded-xl flex-wrap"
      style={{ background: 'var(--ccmc-surface)', border: '1px solid var(--ccmc-border)' }}>
      {tabs.map(t => (
        <button
          key={t.id}
          onClick={() => setActive(t.id)}
          className="flex-1 py-2 px-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap"
          style={{
            background: active === t.id ? `color-mix(in srgb, ${t.color} 9%, transparent)` : 'transparent',
            color:      active === t.id ? t.color : 'var(--ccmc-text-hint)',
            border:     active === t.id ? `1px solid color-mix(in srgb, ${t.color} 21%, transparent)` : '1px solid transparent',
          }}
        >
          {t.urgent && counts?.[t.id] > 0 && (
            <span className="inline-block w-1.5 h-1.5 rounded-full mb-0.5 mr-1"
              style={{ background: t.color }} />
          )}
          {t.label}
          {counts?.[t.id] !== undefined && (
            <span className="ml-1 opacity-80">({counts[t.id]})</span>
          )}
        </button>
      ))}
    </div>
  );
}

function PHCSummaryBar({ data, max, color }) {
  if (!data || data.length === 0) return null;
  return (
    <div className="space-y-1">
      {data.slice(0, 10).map(d => {
        const pct = max > 0 ? Math.round((d.count / max) * 100) : 0;
        return (
          <div key={d.phc} className="flex items-center gap-2">
            <span className="text-xs truncate flex-shrink-0" style={{ width: 110, color: 'var(--ccmc-text-sec)' }}>
              {d.phc}
            </span>
            <div className="flex-1 h-3 rounded-full overflow-hidden" style={{ background: 'var(--ccmc-border-s)' }}>
              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
            </div>
            <span className="text-xs font-semibold w-6 text-right" style={{ color }}>{d.count}</span>
            {d.critical > 0 && (
              <span className="text-xs w-10 text-right" style={{ color: 'var(--ccmc-pill-critical-text)' }}>{d.critical} crit</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function StageList({ stage, openPatient, accentColor, refresh }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  useEffect(() => {
    let current = true;
    apiFetch(`${API}/deliveries?stage=${stage}&page=${page}`)
      .then(r => r.json()).then(d => { if (current) setData(d); }).catch(() => {});
    return () => { current = false; };
  }, [stage, page, refresh]);

  if (!data) return <p className="py-10 text-center text-sm" style={{ color: 'var(--ccmc-text-hint)' }}>Loading…</p>;
  if (data.total === 0) return <p className="py-10 text-center text-sm" style={{ color: 'var(--ccmc-text-hint)' }}>No mothers at this stage.</p>;
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {data.mothers.map(p => <DeliveryCard key={p.uid} p={p} openPatient={openPatient} accentColor={accentColor} />)}
      </div>
      <Pager page={page} perPage={30} total={data.total} onPage={setPage} />
    </>
  );
}

export default function DeliveryMonitoring({ openPatient, refreshTrigger }) {
  const AN_TABS = AN_TABS_BASE.map(t => ({ ...t, color: t.color }));
  const PN_TABS = PN_TABS_BASE.map(t => ({ ...t, color: t.color }));
  const [data,    setData]    = useState(null);
  const [anTab,   setAnTab]   = useState('an_today');
  const [pnTab,   setPnTab]   = useState('pn_1_7');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    apiFetch(`${API}/deliveries`)
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load, refreshTrigger]);

  const counts       = data?.counts       || {};
  const anPHCSummary = data?.an_phc_summary || [];
  const pnPHCSummary = data?.pn_phc_summary || [];

  const anColor = AN_TABS.find(t => t.id === anTab)?.color || 'var(--ccmc-critical)';
  const pnColor = PN_TABS.find(t => t.id === pnTab)?.color || 'var(--ccmc-good)';

  const totalAN = (counts.an_overdue||0)+(counts.an_today||0)+(counts.an_w7||0)+(counts.an_8_14||0)
                + (counts.an_15_30||0)+(counts.an_31_60||0)+(counts.an_61_90||0)+(counts.an_90plus||0);
  const totalPN = (counts.pn_1_7||0)+(counts.pn_8_14||0)+(counts.pn_15_21||0)
                + (counts.pn_21_28||0)+(counts.pn_28_42||0)+(counts.pn_42plus||0);

  const maxAnPhc = Math.max(...anPHCSummary.map(d => d.count), 1);
  const maxPnPhc = Math.max(...pnPHCSummary.map(d => d.count), 1);

  return (
    <div className="space-y-5">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">
            Delivery Monitoring
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--ccmc-text-hint)' }}>
            AN Upcoming Delivery Timeline + PN Post-Delivery Monitoring
          </p>
        </div>
        <button onClick={() => { setLoading(true); load(); }} disabled={loading} className="btn-ghost">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Summary KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Due Today',          val: counts.an_today,  color: 'var(--ccmc-critical)', icon: AlertTriangle, urgent: true },
          { label: 'AN Due ≤7 Days',     val: (counts.an_today||0)+(counts.an_w7||0),
            color: 'var(--ccmc-critical)', icon: Clock },
          { label: 'AN Total (All EDD)', val: totalAN,           color: 'var(--ccmc-info)', icon: Baby },
          { label: 'PN Total Delivered', val: totalPN,           color: 'var(--ccmc-good)', icon: Heart },
        ].map(({ label, val, color, icon: Icon, urgent }) => (
          <div key={label} className="rounded-xl p-4 flex items-center gap-3"
            style={{ background: 'var(--ccmc-panel)', border: `1px solid color-mix(in srgb, ${color} 15%, transparent)` }}>
            <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ background: `color-mix(in srgb, ${color} 8%, transparent)` }}>
              <Icon className={`w-5 h-5 ${urgent && val > 0 ? 'animate-pulse' : ''}`} style={{ color }} />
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

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 rounded-full animate-spin"
            style={{ borderColor: 'var(--ccmc-border-s)', borderTopColor: 'var(--ccmc-info)' }} />
        </div>
      ) : (
        <>
          {/* ── AN Section ──────────────────────────────────────────── */}
          <div className="rounded-xl p-4 space-y-4"
            style={{ background: 'var(--ccmc-surface)', border: '1px solid var(--ccmc-border)' }}>
            {/* AN header */}
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ background: 'var(--ccmc-info-bg)' }}>
                <Baby className="w-4 h-4" style={{ color: 'var(--ccmc-info)' }} />
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)', }}>
                  AN Mothers (Antenatal) — Upcoming Delivery Timeline
                </div>
                <div className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                  {totalAN} total · Mothers yet to deliver, categorised by days to EDD
                </div>
              </div>
            </div>

            {/* AN Timeline visual */}
            <div className="rounded-xl p-4"
              style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
              <div className="text-xs font-semibold mb-3"
                style={{ color: 'var(--ccmc-text-sec)' }}>
                Delivery Timeline Distribution
              </div>
              <div className="flex items-end gap-2">
                {AN_TABS.map(t => {
                  const cnt   = counts[t.id] || 0;
                  const maxC  = Math.max(...AN_TABS.map(x => counts[x.id] || 0), 1);
                  const h     = cnt > 0 ? Math.max(8, Math.round((cnt / maxC) * 64)) : 4;
                  return (
                    <button key={t.id} onClick={() => setAnTab(t.id)}
                      className="flex-1 flex flex-col items-center gap-1 group">
                      {cnt > 0 && (
                        <span className="text-xs font-semibold" style={{ color: t.color }}>{cnt}</span>
                      )}
                      <div className="w-full rounded-t transition-all duration-500"
                        style={{
                          height: h,
                          background: anTab === t.id ? t.color : `color-mix(in srgb, ${t.color} 31%, transparent)`,
                          minHeight: 4,
                        }} />
                      <span className="text-xs text-center leading-tight"
                        style={{ color: anTab === t.id ? t.color : 'var(--ccmc-text-hint)', wordBreak: 'break-word' }}>
                        {t.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <TabBar tabs={AN_TABS} active={anTab} setActive={setAnTab} counts={counts} />

            {/* AN PHC Summary */}
            {anPHCSummary.length > 0 && (
              <div className="rounded-xl p-4"
                style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
                <div className="flex items-center gap-2 mb-3">
                  <BarChart2 className="w-3.5 h-3.5" style={{ color: 'var(--ccmc-info)' }} />
                  <span className="text-xs font-semibold"
                    style={{ color: 'var(--ccmc-text-sec)' }}>
                    PHC Distribution (Upcoming 30 Days)
                  </span>
                </div>
                <PHCSummaryBar data={anPHCSummary} max={maxAnPhc} color="var(--ccmc-info)" />
              </div>
            )}

            <StageList key={anTab} stage={anTab} openPatient={openPatient} accentColor={anColor} refresh={data} />
          </div>

          {/* ── PN Section ──────────────────────────────────────────── */}
          <div className="rounded-xl p-4 space-y-4"
            style={{ background: 'var(--ccmc-surface)', border: '1px solid var(--ccmc-border)' }}>
            {/* PN header */}
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ background: 'var(--ccmc-good-bg)' }}>
                <Heart className="w-4 h-4" style={{ color: 'var(--ccmc-good)' }} />
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)', }}>
                  PN Mothers (Postnatal) — Post-Delivery Monitoring
                </div>
                <div className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                  {totalPN} total · Mothers who have delivered, categorised by days since EDD
                </div>
              </div>
            </div>

            {/* PN Summary cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {PN_TABS.map(t => (
                <button key={t.id} onClick={() => setPnTab(t.id)}
                  className="rounded-xl p-3 text-center transition-all"
                  style={{
                    background: pnTab === t.id ? `color-mix(in srgb, ${t.color} 8%, transparent)` : 'var(--ccmc-panel)',
                    border: `1px solid ${pnTab === t.id ? `color-mix(in srgb, ${t.color} 25%, transparent)` : 'var(--ccmc-border)'}`,
                  }}>
                  <div className="text-xl font-semibold" style={{ color: t.color }}>
                    {counts[t.id] || 0}
                  </div>
                  <div className="text-xs font-semibold mt-0.5"
                    style={{ color: t.color }}>{t.label}</div>
                  <div className="text-xs mt-0.5" style={{ color: 'var(--ccmc-text-hint)' }}>{t.desc}</div>
                </button>
              ))}
            </div>

            <TabBar tabs={PN_TABS} active={pnTab} setActive={setPnTab} counts={counts} />

            {/* PN PHC Summary */}
            {pnPHCSummary.length > 0 && (
              <div className="rounded-xl p-4"
                style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
                <div className="flex items-center gap-2 mb-3">
                  <MapPin className="w-3.5 h-3.5" style={{ color: 'var(--ccmc-good)' }} />
                  <span className="text-xs font-semibold"
                    style={{ color: 'var(--ccmc-text-sec)' }}>
                    PHC Distribution (PN Mothers)
                  </span>
                </div>
                <PHCSummaryBar data={pnPHCSummary} max={maxPnPhc} color="var(--ccmc-good)" />
              </div>
            )}

            <StageList key={pnTab} stage={pnTab} openPatient={openPatient} accentColor={pnColor} refresh={data} />
          </div>
        </>
      )}
    </div>
  );
}
