import { useEffect, useState, useCallback } from 'react';
import Dialog from './Dialog';
import { Phone, CheckCircle2, Clock, RefreshCw, X, PhoneOff, PhoneMissed, ChevronDown, Send, Activity } from 'lucide-react';
import { apiFetch, saveJson } from '../api';
import SaveError from './SaveError';
import { useTheme } from '../theme';

const API = '/api';

const OUTCOMES = [
  { value: 'contacted',   label: 'Contacted',   color: 'var(--ccmc-good)', icon: CheckCircle2 },
  { value: 'unreachable', label: 'Unreachable',  color: 'var(--ccmc-critical)', icon: PhoneOff    },
  { value: 'no_answer',   label: 'No Answer',    color: 'var(--ccmc-warning)', icon: PhoneMissed },
  { value: 'busy',        label: 'Busy',         color: 'var(--ccmc-warning)', icon: Phone       },
];

const STATUS_OPTIONS = ['Active', 'Delivered', 'Referred', 'Transferred', 'Deceased'];

const TIER = {
  P1: { color: 'var(--ccmc-critical)', label: 'P1' },
  P2: { color: 'var(--ccmc-warning)', label: 'P2' },
  P3: { color: 'var(--ccmc-warning)', label: 'P3' },
};

function riskColor(cat) {
  if (cat === 'Critical')  return 'var(--ccmc-critical)';
  if (cat === 'Very High') return 'var(--ccmc-warning)';
  if (cat === 'High')      return 'var(--ccmc-warning)';
  if (cat === 'Moderate')  return 'var(--ccmc-info)';
  return 'var(--ccmc-good)';
}

function eddInfo(p) {
  if (p.is_delivered) {
    const d = p.days_since_delivery;
    return { text: d != null ? `PN · ${d}d` : 'Delivered', color: 'var(--ccmc-info)' };
  }
  const d = p.days_to_edd;
  if (d == null) return { text: '—', color: 'var(--ccmc-text-hint)' };
  if (d < 0)   return { text: `Overdue ${Math.abs(d)}d`,  color: 'var(--ccmc-critical)' };
  if (d === 0) return { text: 'Due today',                 color: 'var(--ccmc-critical)' };
  if (d <= 3)  return { text: `Due in ${d}d`,             color: 'var(--ccmc-warning)' };
  if (d <= 7)  return { text: `Due in ${d}d`,             color: 'var(--ccmc-warning)' };
  if (d <= 14) return { text: `Due in ${d}d`,             color: 'var(--ccmc-good)' };
  return { text: `EDD in ${d}d`, color: 'var(--ccmc-text-hint)' };
}

function OutcomeBadge({ outcome }) {
  const o = OUTCOMES.find(x => x.value === outcome) || OUTCOMES[0];
  const Icon = o.icon;
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold"
      style={{ background: `color-mix(in srgb, ${o.color} 9%, transparent)`, color: o.color, border: `1px solid color-mix(in srgb, ${o.color} 19%, transparent)` }}>
      <Icon className="w-2.5 h-2.5" /> {o.label}
    </span>
  );
}

// ── Log Call Modal ─────────────────────────────────────────────────────────
function LogCallModal({ mother, onClose, onSaved }) {
  const [outcome,   setOutcome]   = useState('contacted');
  const [notes,     setNotes]     = useState('');
  const [newStatus, setNewStatus] = useState('');
  const [saving,    setSaving]    = useState(false);
  const [error,     setError]     = useState('');
  const [callSaved, setCallSaved] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      if (!callSaved) await saveJson(`${API}/calls/log`, { mother_id: mother.uid, outcome: outcome, notes: notes });
      setCallSaved(true); // a retry must not record the same call twice
      if (newStatus) await saveJson(`${API}/status/update`, { mother_id: mother.uid, new_status: newStatus, notes: notes });
      onSaved();
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  };

  const panel = 'var(--ccmc-panel)';
  const bdr = 'var(--ccmc-border)';
  const tx = 'var(--ccmc-text)';
  const sub = 'var(--ccmc-text-hint)';
  const field = 'var(--ccmc-surface)';

  return (
    <>
      <div className="fixed inset-0 z-[60]"
        style={{ background: 'var(--ccmc-surface)' }}
        onClick={onClose} />

      <Dialog label="Log Call" onClose={onClose} className="fixed z-[70] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(420px,95vw)] rounded-xl overflow-hidden"
        style={{ background: panel, border: `1px solid ${bdr}` }}>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderColor: bdr, background: 'var(--ccmc-surface)' }}>
          <div>
            <div className="text-sm font-semibold" style={{ color: tx }}>Log Call</div>
            <div className="text-xs mt-0.5 font-medium" style={{ color: sub }}>{mother.name}</div>
          </div>
          <button aria-label="Close" onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
            style={{ background: 'var(--ccmc-surface2)', color: sub }}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Outcome */}
          <div>
            <div className="text-xs font-semibold mb-2" style={{ color: sub }}>
              Call Outcome
            </div>
            <div className="grid grid-cols-2 gap-2">
              {OUTCOMES.map(o => {
                const Icon = o.icon;
                const sel  = outcome === o.value;
                return (
                  <button key={o.value} onClick={() => setOutcome(o.value)}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all"
                    style={{
                      background: sel ? `color-mix(in srgb, ${o.color} 8%, transparent)` : 'var(--ccmc-surface)',
                      border: `1.5px solid ${sel ? o.color : bdr}`,
                      color: sel ? o.color : sub,
                    }}>
                    <Icon className="w-3.5 h-3.5" /> {o.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Notes */}
          <div>
            <div className="text-xs font-semibold mb-1.5" style={{ color: sub }}>Notes</div>
            <textarea aria-label="Any remarks about this call" rows={2} value={notes} onChange={e => setNotes(e.target.value)}
              placeholder="Any remarks about this call…"
              className="w-full rounded-xl px-3 py-2.5 text-xs resize-none outline-none"
              style={{ background: field, border: `1px solid ${bdr}`, color: tx }} />
          </div>

          {/* Status change */}
          <div>
            <div className="text-xs font-semibold mb-1.5" style={{ color: sub }}>
              Status Change
              <span className="font-normal normal-case opacity-60 ml-1">— optional, needs CHO approval</span>
            </div>
            <div className="relative">
              <select aria-label="Status change" value={newStatus} onChange={e => setNewStatus(e.target.value)}
                className="w-full rounded-xl px-3 py-2.5 text-xs outline-none appearance-none"
                style={{ background: field, border: `1px solid ${bdr}`, color: newStatus ? tx : sub }}>
                <option value="">— No change —</option>
                {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <ChevronDown className="absolute right-3 top-3 w-3.5 h-3.5 pointer-events-none" style={{ color: sub }} />
            </div>
          </div>

          <SaveError message={error} />

          {/* Submit */}
          <button onClick={handleSave} disabled={saving}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-all"
            style={{
              background: saving ? 'var(--ccmc-good-bg)' : 'var(--ccmc-good)',
              color: 'var(--ccmc-text)',
              opacity: saving ? 0.7 : 1,
            }}>
            <Send className="w-4 h-4" />
            {saving ? 'Saving…' : 'Save Call Log'}
          </button>
        </div>
      </Dialog>
    </>
  );
}

// ── Priority Card ──────────────────────────────────────────────────────────
function PriorityCard({ p, onCall, isHRT }) {
  const tier     = TIER[p.priority_tier] || TIER.P3;
  const eInfo    = eddInfo(p);
  const rc       = riskColor(p.risk_category);
  const hasPhone = p.phone && !['nan', 'None', ''].includes(p.phone);
  const scorePct = Math.min(100, p.priority_score);

  const tx     = 'var(--ccmc-text)';
  const sub    = 'var(--ccmc-text-hint)';
  const cardBg = 'var(--ccmc-panel)';
  const divBdr = 'var(--ccmc-border)';

  const [hovered, setHovered] = useState(false);
  const [callHov, setCallHov] = useState(false);

  return (
    <div
      style={{
        borderBottom: `1px solid ${divBdr}`,
        background: hovered ? 'var(--ccmc-surface)' : cardBg,
        transition: 'background 0.15s',
        position: 'relative',
        overflow: 'hidden',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}>

      {/* Tier stripe */}
      <div style={{
        position: 'absolute', left: 0, top: 0, bottom: 0, width: 3,
        background: tier.color, opacity: 0.85,
      }} />

      <div style={{ display: 'flex', alignItems: 'stretch', paddingLeft: 16, paddingRight: 12, paddingTop: 14, paddingBottom: 10, gap: 0 }}>

        {/* Rank numeral */}
        <div style={{
          flexShrink: 0, width: 44, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', marginRight: 12,
        }}>
          <span style={{
            fontSize: 28, fontWeight: 600, lineHeight: 1, color: tier.color,
            fontVariantNumeric: 'tabular-nums',
            opacity: hovered ? 1 : 0.9,
          }}>
            {p.rank}
          </span>
          <span style={{
            fontSize: 12, fontWeight: 600,
            color: tier.color, opacity: 0.6, marginTop: 2,
          }}>
            {tier.label}
          </span>
        </div>

        {/* Content */}
        <div style={{ flex: 1, minWidth: 0 }}>

          {/* Row 1: name + chips */}
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: tx, }}>
              {p.name || '—'}
            </span>
            {/* EDD chip */}
            <span style={{
              fontSize: 12, fontWeight: 600, padding: '2px 8px', borderRadius: 99,
              background: `color-mix(in srgb, ${eInfo.color} 8%, transparent)`, color: eInfo.color, border: `1px solid color-mix(in srgb, ${eInfo.color} 19%, transparent)`,
            }}>
              {eInfo.text}
            </span>
            {/* Risk chip */}
            {p.risk_category && (
              <span style={{
                fontSize: 12, fontWeight: 600, padding: '2px 8px', borderRadius: 99,
                background: `color-mix(in srgb, ${rc} 8%, transparent)`, color: rc, border: `1px solid color-mix(in srgb, ${rc} 16%, transparent)`,
              }}>
                {p.risk_category}
              </span>
            )}
          </div>

          {/* Row 2: PHC · phone */}
          <div style={{ display: 'flex', alignItems: 'center', marginTop: 4, gap: 4, fontSize: 12 }}>
            <span style={{ color: sub }}>{p.phc}</span>
            {hasPhone
              ? <span style={{ color: 'var(--ccmc-info)', }}>· {p.phone}</span>
              : <span style={{ color: 'var(--ccmc-critical)', fontWeight: 600 }}>· No phone</span>
            }
          </div>

          {/* Row 3: reason tags */}
          {p.reasons && p.reasons.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 7 }}>
              {p.reasons.map((r, ri) => (
                <span key={ri} style={{
                  fontSize: 12, fontWeight: 500, padding: '2px 6px', borderRadius: 4,
                  background: 'var(--ccmc-surface)',
                  color: sub,
                  border: `1px solid ${'var(--ccmc-border)'}`,
                 
                }}>
                  {r}
                </span>
              ))}
            </div>
          )}

          {/* Score bar */}
          <div style={{
            marginTop: 10, height: 2, borderRadius: 2, overflow: 'hidden',
            background: 'var(--ccmc-surface2)',
          }}>
            <div style={{
              height: '100%', width: `${scorePct}%`, borderRadius: 2,
              background: tier.color, opacity: 0.55, transition: 'width 0.6s ease',
            }} />
          </div>
        </div>

        {/* Call button */}
        {isHRT && (
          <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', marginLeft: 12 }}>
            <button
              onClick={() => onCall(p)}
              onMouseEnter={() => setCallHov(true)}
              onMouseLeave={() => setCallHov(false)}
              style={{
                width: 48, height: 48, borderRadius: 14, border: `1.5px solid color-mix(in srgb, ${tier.color} 27%, transparent)`,
                background: callHov ? `color-mix(in srgb, ${tier.color} 13%, transparent)` : `color-mix(in srgb, ${tier.color} 8%, transparent)`,
                color: tier.color, cursor: 'pointer', transition: 'all 0.15s',
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
              }}>
              <Phone size={15} />
              <span style={{ fontSize: 12, fontWeight: 600, }}>CALL</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────
export default function DailyWorkflow({ user, refreshTrigger }) {
  const { theme } = useTheme();
  const bright = theme === 'bright';

  const [tasks,         setTasks]         = useState([]);
  const [todayCalls,    setTodayCalls]    = useState([]);
  const [priorityCalls, setPriorityCalls] = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [modal,         setModal]         = useState(null);
  const [activeTab,     setActiveTab]     = useState('priority');

  const todayStr = new Date().toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  const load = useCallback(() => {
    Promise.all([
        apiFetch(`${API}/tasks/today`).then(r => r.json()),
        apiFetch(`${API}/calls/today`).then(r => r.json()),
        apiFetch(`${API}/daily-priority?limit=30`).then(r => r.json()),
    ]).then(([t, c, p]) => {
      setTasks(Array.isArray(t) ? t : []);
      setTodayCalls(Array.isArray(c) ? c : []);
      setPriorityCalls(Array.isArray(p) ? p : []);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load, refreshTrigger]);

  const done   = tasks.filter(t => t.called).length;
  const total  = tasks.length;
  const pct    = total > 0 ? Math.round((done / total) * 100) : 0;
  const isHRT  = user.role.startsWith('HRT');

  const p1c = priorityCalls.filter(p => p.priority_tier === 'P1').length;
  const p2c = priorityCalls.filter(p => p.priority_tier === 'P2').length;
  const p3c = priorityCalls.filter(p => p.priority_tier === 'P3').length;

  // Theme tokens
  const panel = 'var(--ccmc-panel)';
  const bdr = '1px solid var(--ccmc-border)';
  const divBdr = 'var(--ccmc-border)';
  const tx = 'var(--ccmc-text)';
  const sub = 'var(--ccmc-text-hint)';
  const bg = 'var(--ccmc-surface)';

  const TABS = [
    { id: 'priority', label: 'Priority Queue', count: priorityCalls.length, accent: 'var(--ccmc-warning)' },
    { id: 'tasks',    label: 'Due Today',   count: total,                accent: 'var(--ccmc-info)' },
    { id: 'log',      label: 'Call Log',    count: todayCalls.length,    accent: 'var(--ccmc-good)' },
  ];

  return (
    <div style={{ maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* ── Header ──────────────────────────────────────────────────── */}
      <div style={{
        background: panel, border: bdr, borderRadius: 20,
        padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 600, color: tx, margin: 0, }}>
            Daily Workflow
          </h1>
          <p style={{ fontSize: 13, color: sub, margin: '4px 0 0' }}>{todayStr} · {user.name}</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {todayCalls.length > 0 && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px',
              borderRadius: 10, background: 'var(--ccmc-good-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-good) 35%, transparent)',
            }}>
              <CheckCircle2 size={12} color="var(--ccmc-good)" />
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ccmc-good)' }}>
                {todayCalls.length} called
              </span>
            </div>
          )}
          <button onClick={() => { setLoading(true); load(); }} style={{
            display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 10,
            background: bg, border: bdr, color: sub, fontSize: 12, fontWeight: 600, cursor: 'pointer',
          }}>
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* ── Main panel ──────────────────────────────────────────────── */}
      <div style={{ background: panel, border: bdr, borderRadius: 20, overflow: 'hidden' }}>

        {/* Tab bar */}
        <div style={{ display: 'flex', borderBottom: `1px solid ${divBdr}` }}>
          {TABS.map(tab => {
            const active = activeTab === tab.id;
            return (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                style={{
                  flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                  padding: '13px 8px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                  color: active ? tab.accent : sub, background: 'transparent', border: 'none',
                  borderBottom: active ? `2px solid ${tab.accent}` : '2px solid transparent',
                  marginBottom: -1, transition: 'color 0.15s, border-color 0.15s',
                 
                }}>
                {tab.id === 'priority' && <Activity size={12} />}
                {tab.label}
                <span style={{ fontVariantNumeric: 'tabular-nums', opacity: 0.65, fontWeight: 600 }}>
                  ({tab.count})
                </span>
              </button>
            );
          })}
        </div>

        {/* ── AI Priority ─────────────────────────────────────────── */}
        {activeTab === 'priority' && (
          <>
            {/* Sub-header */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '10px 20px', borderBottom: `1px solid ${divBdr}`,
              background: 'var(--ccmc-surface)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Activity size={13} color="var(--ccmc-warning)" />
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ccmc-warning)' }}>Daily Call Queue</span>
                <span style={{ fontSize: 12, color: sub }}>· excludes already-called mothers</span>
              </div>
              <div style={{ display: 'flex', gap: 14 }}>
                {p1c > 0 && (
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ccmc-critical)', fontVariantNumeric: 'tabular-nums' }}>
                    {p1c} Critical
                  </span>
                )}
                {p2c > 0 && (
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ccmc-warning)', fontVariantNumeric: 'tabular-nums' }}>
                    {p2c} Urgent
                  </span>
                )}
                {p3c > 0 && (
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ccmc-warning)', fontVariantNumeric: 'tabular-nums' }}>
                    {p3c} Standard
                  </span>
                )}
              </div>
            </div>

            {loading ? (
              <div style={{ padding: '56px 0', textAlign: 'center' }}>
                <Activity size={32} color="var(--ccmc-warning)" style={{ margin: '0 auto 12px', display: 'block', opacity: 0.5 }} />
                <p style={{ fontSize: 12, color: sub, margin: 0 }}>Ranking mothers by urgency…</p>
              </div>
            ) : priorityCalls.length === 0 ? (
              <div style={{ padding: '56px 0', textAlign: 'center' }}>
                <CheckCircle2 size={40} color="var(--ccmc-good)" style={{ margin: '0 auto 12px', display: 'block', opacity: 0.8 }} />
                <p style={{ fontSize: 13, fontWeight: 600, color: tx, margin: '0 0 4px' }}>
                  All priority mothers called today
                </p>
                <p style={{ fontSize: 12, color: sub, margin: 0 }}>Refresh to check for new additions</p>
              </div>
            ) : (
              <div>
                {priorityCalls.map(p => (
                  <PriorityCard
                    key={p.uid}
                    p={p}
                    onCall={setModal}
                    isHRT={isHRT}
                    bright={bright}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {/* ── Due Today ───────────────────────────────────────────── */}
        {activeTab === 'tasks' && (
          <>
            {loading ? (
              <div style={{ padding: '48px 0', textAlign: 'center', fontSize: 12, color: sub }}>
                Loading tasks…
              </div>
            ) : tasks.length === 0 ? (
              <div style={{ padding: '48px 0', textAlign: 'center' }}>
                <CheckCircle2 size={40} color="var(--ccmc-good)" style={{ margin: '0 auto 12px', display: 'block', opacity: 0.8 }} />
                <p style={{ fontSize: 13, fontWeight: 600, color: tx, margin: '0 0 4px' }}>No follow-ups due today</p>
                <p style={{ fontSize: 12, color: sub, margin: 0 }}>All caught up!</p>
              </div>
            ) : (
              <>
                {/* Progress strip */}
                <div style={{ padding: '10px 20px', borderBottom: `1px solid ${divBdr}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 12, color: sub }}>
                    <span>Progress</span>
                    <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: pct === 100 ? 'var(--ccmc-good)' : tx }}>
                      {done} / {total}
                    </span>
                  </div>
                  <div style={{ height: 3, borderRadius: 3, overflow: 'hidden', background: 'var(--ccmc-surface2)' }}>
                    <div style={{
                      height: '100%', width: `${pct}%`, borderRadius: 3,
                      background: pct === 100 ? 'var(--ccmc-good)' : 'var(--ccmc-accent-fill)',
                      transition: 'width 0.6s ease',
                    }} />
                  </div>
                </div>
                {tasks.map(t => {
                  const hp = t.phone && t.phone !== 'nan';
                  return (
                    <div key={t.uid} style={{
                      display: 'flex', alignItems: 'center', gap: 12, padding: '12px 20px',
                      borderBottom: `1px solid ${divBdr}`,
                    }}>
                      <div style={{
                        width: 24, height: 24, borderRadius: '50%', flexShrink: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: t.called ? 'var(--ccmc-good-bg)' : 'var(--ccmc-info-bg)',
                        border: `1.5px solid ${t.called ? 'var(--ccmc-good)' : 'color-mix(in srgb, var(--ccmc-info) 35%, transparent)'}`,
                      }}>
                        {t.called
                          ? <CheckCircle2 size={13} color="var(--ccmc-good)" />
                          : <Clock size={13} color="var(--ccmc-info)" />}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: tx }}>{t.name}</div>
                        <div style={{ fontSize: 12, color: sub, marginTop: 2 }}>
                          {t.phc}{hp && <span style={{ color: 'var(--ccmc-info)' }}> · {t.phone}</span>}
                        </div>
                        {t.called && <div style={{ marginTop: 4 }}><OutcomeBadge outcome={t.outcome} /></div>}
                      </div>
                      {isHRT && !t.called && (
                        <button onClick={() => setModal(t)} style={{
                          flexShrink: 0, display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px',
                          borderRadius: 10, background: 'var(--ccmc-info-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-info) 35%, transparent)',
                          color: 'var(--ccmc-info)', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                        }}>
                          <Phone size={12} /> Log Call
                        </button>
                      )}
                      {t.called && t.notes && (
                        <div style={{ fontSize: 12, color: sub, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontStyle: 'italic' }}>
                          {t.notes}
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </>
        )}

        {/* ── Call Log ────────────────────────────────────────────── */}
        {activeTab === 'log' && (
          <>
            {todayCalls.length === 0 ? (
              <div style={{ padding: '48px 0', textAlign: 'center' }}>
                <Phone size={36} color={sub} style={{ margin: '0 auto 12px', display: 'block', opacity: 0.25 }} />
                <p style={{ fontSize: 13, fontWeight: 600, color: tx, margin: '0 0 4px' }}>No calls logged yet today</p>
                <p style={{ fontSize: 12, color: sub, margin: 0 }}>Use the Priority Queue to start calling</p>
              </div>
            ) : (
              <>
                {/* Column headers */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: isHRT ? '1fr auto auto' : '1fr auto auto auto',
                  gap: 12, padding: '8px 20px',
                  borderBottom: `1px solid ${divBdr}`,
                  fontSize: 12, fontWeight: 600, color: sub,
                }}>
                  <span>Mother</span>
                  <span>Outcome</span>
                  {!isHRT && <span>HRT</span>}
                  <span>Time</span>
                </div>
                {todayCalls.map(c => (
                  <div key={c.id} style={{
                    display: 'grid',
                    gridTemplateColumns: isHRT ? '1fr auto auto' : '1fr auto auto auto',
                    gap: 12, padding: '10px 20px', alignItems: 'center',
                    borderBottom: `1px solid ${divBdr}`,
                  }}>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 600, color: tx }}>{c.mother_name || c.mother_id}</div>
                      {c.phc && <div style={{ fontSize: 12, color: sub, marginTop: 1 }}>{c.phc}</div>}
                      {c.notes && <div style={{ fontSize: 12, color: sub, marginTop: 1, fontStyle: 'italic' }}>{c.notes}</div>}
                    </div>
                    <OutcomeBadge outcome={c.outcome} />
                    {!isHRT && <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ccmc-info)' }}>{c.hrt_user}</span>}
                    <span style={{ fontSize: 12, color: sub, fontVariantNumeric: 'tabular-nums' }}>
                      {c.call_time?.slice(11, 16) || ''}
                    </span>
                  </div>
                ))}
              </>
            )}
          </>
        )}
      </div>

      {/* Modal */}
      {modal && (
        <LogCallModal
          mother={modal}
          onClose={() => setModal(null)}
          onSaved={() => { setModal(null); load(); }}
        />
      )}
    </div>
  );
}
