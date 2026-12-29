import { useEffect, useState } from 'react';
import Dialog from './Dialog';
import {
  X, User, Phone, MapPin, Activity, AlertTriangle,
 ExternalLink, CheckCircle,
  PhoneCall, CheckCircle2, PhoneOff, PhoneMissed, Send, ChevronDown,
  Baby, Pencil,
} from 'lucide-react';
import { apiFetch, saveJson } from '../api';
import SaveError from './SaveError';
import MarkDeliveryModal from './MarkDeliveryModal';
import EditPatientModal  from './EditPatientModal';

const OUTCOMES = [
  { value: 'contacted',   label: 'Contacted',   color: 'var(--ccmc-good)', icon: CheckCircle2 },
  { value: 'unreachable', label: 'Unreachable',  color: 'var(--ccmc-critical)', icon: PhoneOff },
  { value: 'no_answer',   label: 'No Answer',    color: 'var(--ccmc-warning)', icon: PhoneMissed },
  { value: 'busy',        label: 'Busy',         color: 'var(--ccmc-warning)', icon: Phone },
];
const STATUS_OPTIONS = ['Active', 'Delivered', 'Referred', 'Transferred', 'Deceased'];

const API = '/api';

function InfoItem({ label, value }) {
  if (!value || value === '' || value === 'nan') return null;
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-text-hint)' }}>{label}</span>
      <span className="text-xs font-medium" style={{ color: 'var(--ccmc-text)' }}>{value}</span>
    </div>
  );
}

function SectionTitle({ children }) {
  return (
    <div className="text-xs font-semibold mb-3" style={{ color: 'var(--ccmc-text-sec)' }}>
      {children}
    </div>
  );
}

export default function PatientDrawer({ uid, user, onClose, onViewFull }) {
  const [p,          setP]          = useState(null);
  const [loading,    setLoading]    = useState(true);
  const [showLogCall, setShowLogCall] = useState(false);
  const [logOutcome,  setLogOutcome]  = useState('contacted');
  const [logNotes,    setLogNotes]    = useState('');
  const [logStatus,   setLogStatus]   = useState('');
  const [logSaving,   setLogSaving]   = useState(false);
  const [logDone,     setLogDone]     = useState(false);
  const [logError,    setLogError]    = useState('');
  const [callSaved,   setCallSaved]   = useState(false);
  const [appHistory,  setAppHistory]  = useState([]);
  const [showDelivery, setShowDelivery] = useState(false);
  const [showEdit,     setShowEdit]     = useState(false);

  // Re-fetch full record (incl. call/follow-up history) after delivery/edit save
  const refetchPatient = () => {
    apiFetch(`${API}/patients/${uid}`)
      .then(r => r.json())
      .then(d => setP(d))
      .catch(() => {});
  };

  const loadHistory = (id) => {
    apiFetch(`${API}/calls/history/${id}`)
      .then(r => r.json()).then(d => setAppHistory(Array.isArray(d) ? d : []))
      .catch(() => {});
  };

  useEffect(() => {
    if (!uid) return;
    apiFetch(`${API}/patients/${uid}`)
      .then(r => r.json())
      .then(d => { setP(d); setLoading(false); loadHistory(uid); })
      .catch(() => setLoading(false));
  }, [uid]);

  const saveCallLog = async () => {
    setLogSaving(true);
    setLogError('');
    try {
      if (!callSaved) await saveJson(`${API}/calls/log`, { mother_id: uid, outcome: logOutcome, notes: logNotes });
      setCallSaved(true); // a retry must not record the same call twice
      if (logStatus) await saveJson(`${API}/status/update`, { mother_id: uid, new_status: logStatus, notes: logNotes });
      setCallSaved(false);
      setLogDone(true);
      setShowLogCall(false);
      setLogNotes('');
      setLogStatus('');
      loadHistory(uid);
    } catch (e) { setLogError(e.message); } finally { setLogSaving(false); }
  };

  if (!uid) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40"
        style={{ background: 'var(--ccmc-modal-backdrop)' }}
        onClick={onClose}
      />

      {/* Drawer panel */}
      <Dialog form={showLogCall} label="Patient Profile" onClose={onClose}
        className="fixed right-0 top-0 bottom-0 z-50 flex flex-col overflow-hidden"
        style={{
          width: 'min(580px, 100vw)',
          background: 'var(--ccmc-bg)',
          borderLeft: '1px solid var(--ccmc-border)',
        }}
      >
        {/* Sticky header */}
        <div
          className="flex items-center justify-between px-5 py-3 border-b flex-shrink-0"
          style={{ background: 'var(--ccmc-panel)', borderColor: 'var(--ccmc-border)' }}
        >
          <div>
            <div className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)', }}>
              Patient Profile
            </div>
            <div className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
              CCMC Maternal Health Record
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            {p && user.role.startsWith('HRT') && (
              <button
                onClick={() => setShowLogCall(v => !v)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
                style={{ background: 'var(--ccmc-pill-success-bg)', border: `1px solid ${logDone ? 'color-mix(in srgb, var(--ccmc-good) 35%, transparent)' : 'color-mix(in srgb, var(--ccmc-good) 35%, transparent)'}`, color: 'var(--ccmc-pill-success-text)' }}
              >
                <PhoneCall className="w-3.5 h-3.5" />
                {logDone ? 'Logged ✓' : 'Log Call'}
              </button>
            )}
            {p && (
              <button
                onClick={() => setShowDelivery(true)}
                title={p.is_delivered ? 'Delivered — click to edit or undo'
                     : p.is_aborted ? 'Abortion recorded — click to edit or undo'
                     : 'Assign outcome: Delivery or Abortion'}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
                style={p.is_aborted
                  ? { background: 'var(--ccmc-pill-critical-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-critical) 35%, transparent)', color: 'var(--ccmc-pill-critical-text)' }
                  : { background: 'var(--ccmc-pill-success-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-good) 35%, transparent)', color: 'var(--ccmc-pill-success-text)' }}
              >
                <Baby className="w-3.5 h-3.5" />
                {p.is_delivered ? 'Delivered ✓' : p.is_aborted ? 'Abortion ✓' : 'Delivery'}
              </button>
            )}
            {p && (
              <button
                onClick={() => setShowEdit(true)}
                title="Edit EDD, Hb and other details"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
                style={{ background: 'var(--ccmc-pill-caution-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-warning) 35%, transparent)', color: 'var(--ccmc-pill-caution-text)' }}
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit
              </button>
            )}
            {p && (
              <button
                onClick={() => onViewFull(uid)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
                style={{ background: 'var(--ccmc-pill-info-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-info) 35%, transparent)', color: 'var(--ccmc-pill-info-text)' }}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                View Full Record
              </button>
            )}
            <button
              aria-label="Close"
              onClick={onClose}
              className="p-1.5 rounded-lg transition-colors"
              style={{ color: 'var(--ccmc-text-hint)' }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--ccmc-hover)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-24">
              <div className="w-8 h-8 border-2 rounded-full animate-spin"
                style={{ borderColor: 'var(--ccmc-border-s)', borderTopColor: 'var(--ccmc-info)' }} />
            </div>
          ) : !p ? (
            <div className="text-center py-24 text-sm" style={{ color: 'var(--ccmc-text-hint)' }}>
              Patient record not found
            </div>
          ) : (
            <>
              {/* ── Profile header ──────────────────────────── */}
              <div className="rounded-xl p-4 flex items-start gap-4"
                style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
                <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ background: 'var(--ccmc-pill-info-bg)' }}>
                  <User className="w-6 h-6" style={{ color: 'var(--ccmc-pill-info-text)' }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <h2 className="text-base font-semibold" style={{ color: 'var(--ccmc-text)' }}>
                      {p.mother_name || 'Unknown'}
                    </h2>
                    {p.is_delivered && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                        style={{ background: 'var(--ccmc-pill-success-bg)', color: 'var(--ccmc-pill-success-text)', border: '1px solid color-mix(in srgb, var(--ccmc-good) 35%, transparent)' }}>
                        DELIVERED
                      </span>
                    )}
                    {p.is_aborted && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                        style={{ background: 'var(--ccmc-pill-critical-bg)', color: 'var(--ccmc-pill-critical-text)', border: '1px solid color-mix(in srgb, var(--ccmc-critical) 35%, transparent)' }}>
                        ABORTION
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                    {p.cell_no && (
                      <span className="flex items-center gap-1">
                        <Phone className="w-3 h-3" />{p.cell_no}
                      </span>
                    )}
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3" />{p.phc_display}
                    </span>
                    <span className="flex items-center gap-1">
                      <Activity className="w-3 h-3" />{p.hrt_code} · {p.hrt_name}
                    </span>
                    {p.rch_id && <span>RCH: {p.rch_id}</span>}
                  </div>
                  {p.address && (
                    <div className="text-xs mt-1" style={{ color: 'var(--ccmc-text-hint)' }}>
                      {p.address}
                    </div>
                  )}
                </div>
              </div>

              {/* ── Log Call Panel ──────────────────────────── */}
              {showLogCall && (
                <div className="rounded-xl p-4 space-y-3"
                  style={{ background: 'var(--ccmc-pill-success-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-good) 35%, transparent)' }}>
                  <div className="text-xs font-semibold" style={{ color: 'var(--ccmc-pill-success-text)' }}>Log a Call</div>
                  <div className="grid grid-cols-2 gap-2">
                    {OUTCOMES.map(o => {
                      const Icon = o.icon;
                      const sel = logOutcome === o.value;
                      return (
                        <button key={o.value} onClick={() => setLogOutcome(o.value)}
                          className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold"
                          style={{ background: sel ? `color-mix(in srgb, ${o.color} 13%, transparent)` : 'var(--ccmc-input-bg)', border: `1.5px solid ${sel ? o.color : 'var(--ccmc-input-border)'}`, color: sel ? o.color : 'var(--ccmc-text-hint)' }}>
                          <Icon className="w-3 h-3" /> {o.label}
                        </button>
                      );
                    })}
                  </div>
                  <textarea aria-label="Notes (optional)" rows={2} value={logNotes} onChange={e => setLogNotes(e.target.value)}
                    placeholder="Notes (optional)…"
                    className="w-full rounded-lg px-3 py-2 text-xs resize-none outline-none"
                    style={{ background: 'var(--ccmc-input-bg)', border: '1px solid var(--ccmc-input-border)', color: 'var(--ccmc-text)' }} />
                  <div className="relative">
                    <select aria-label="Status change" value={logStatus} onChange={e => setLogStatus(e.target.value)}
                      className="w-full rounded-lg px-3 py-2 text-xs outline-none appearance-none"
                      style={{ background: 'var(--ccmc-input-bg)', border: '1px solid var(--ccmc-input-border)', color: logStatus ? 'var(--ccmc-text)' : 'var(--ccmc-text-hint)' }}>
                      <option value="">Request status change (optional)</option>
                      {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <ChevronDown className="absolute right-2.5 top-2.5 w-3.5 h-3.5 pointer-events-none" style={{ color: 'var(--ccmc-text-hint)' }} />
                  </div>
                  <SaveError message={logError} />
                  <button onClick={saveCallLog} disabled={logSaving}
                    className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold"
                    style={{ background: 'var(--ccmc-good)', color: 'var(--ccmc-text)', opacity: logSaving ? 0.7 : 1 }}>
                    <Send className="w-3.5 h-3.5" />
                    {logSaving ? 'Saving…' : 'Save'}
                  </button>
                </div>
              )}

              {/* ── App Call History ────────────────────────── */}
              {appHistory.length > 0 && (
                <div className="rounded-xl overflow-hidden"
                  style={{ background: 'var(--ccmc-panel)', border: '1px solid color-mix(in srgb, var(--ccmc-good) 35%, transparent)' }}>
                  <div className="px-4 py-2.5 border-b" style={{ borderColor: 'color-mix(in srgb, var(--ccmc-good) 35%, transparent)' }}>
                    <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-pill-success-text)' }}>App Call History</span>
                    <span className="ml-2 text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>{appHistory.length} entries</span>
                  </div>
                  <div className="divide-y max-h-36 overflow-y-auto" style={{ borderColor: 'var(--ccmc-border)' }}>
                    {appHistory.map(c => {
                      const o = OUTCOMES.find(x => x.value === c.outcome) || OUTCOMES[0];
                      return (
                        <div key={c.id} className="px-4 py-2 flex items-center gap-3">
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full flex-shrink-0"
                            style={{ background: `color-mix(in srgb, ${o.color} 9%, transparent)`, color: o.color, border: `1px solid color-mix(in srgb, ${o.color} 25%, transparent)` }}>
                            {o.label}
                          </span>
                          <span className="text-xs flex-1 truncate" style={{ color: 'var(--ccmc-text-hint)' }}>
                            {c.notes || '—'} · {c.hrt_user}
                          </span>
                          <span className="text-xs flex-shrink-0" style={{ color: 'var(--ccmc-text-hint)' }}>
                            {c.call_time?.slice(5, 16)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ── Basic + Assignment ───────────────────────── */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl p-4 space-y-2.5"
                  style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
                  <SectionTitle>Basic Details</SectionTitle>
                  <InfoItem label="Patient ID / RCH" value={p.rch_id} />
                  <InfoItem label="Mobile Number"    value={p.cell_no} />
                  <InfoItem label="Husband Name"     value={p.husband_name} />
                  <InfoItem label="Address"          value={p.address} />
                  <InfoItem label="Resident Type"    value={p.resident_type} />
                </div>
                <div className="rounded-xl p-4 space-y-2.5"
                  style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
                  <SectionTitle>Assignment</SectionTitle>
                  <InfoItem label="PHC / UPHC"    value={p.phc_display} />
                  <InfoItem label="UPHC Name"     value={p.uphc_name} />
                  <InfoItem label="Assigned HRT"  value={p.hrt_code} />
                  <InfoItem label="Staff Nurse"   value={p.hrt_name} />
                  <InfoItem label="HSC"           value={p.hsc_name} />
                </div>
              </div>

              {/* ── Clinical ────────────────────────────────── */}
              <div className="rounded-xl p-4"
                style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
                <SectionTitle>Clinical Information</SectionTitle>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5">
                  <InfoItem label="LMP"         value={p.lmp} />
                  <InfoItem label="EDD"         value={p.edd} />
                  <InfoItem label="Weeks"       value={p.weeks} />
                  <InfoItem label="Gravida"     value={p.gravida} />
                  <InfoItem label="Para"        value={p.para} />
                  <InfoItem label="Height"      value={p.height} />
                  <InfoItem label="Weight"      value={p.weight} />
                  <InfoItem label="BP"          value={p.bp} />
                  <InfoItem label="Hb"          value={p.hb} />
                  <InfoItem label="Blood Group" value={p.blood_group} />
                  <InfoItem label="GCT"         value={p.gct} />
                  <InfoItem label="PPBS / FBS"  value={p.ppbs} />
                  <InfoItem label="TSH"         value={p.tsh} />
                  <InfoItem label="USG"         value={p.usg} />
                  <InfoItem label="Echo / ECG"  value={p.echo_ecg} />
                  <InfoItem label="Urine"       value={p.urine_routine} />
                  <InfoItem label="Sputum AFB"  value={p.sputum_afb} />
                </div>
              </div>

              {/* ── Risk Factors ─────────────────────────────── */}
              <div className="rounded-xl p-4"
                style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
                <SectionTitle>Risk Factors &amp; Alerts</SectionTitle>
                {p.high_risk_raw && p.high_risk_raw !== 'nan' && p.high_risk_raw !== '' ? (
                  <div className="space-y-1.5 mb-2">
                    {p.high_risk_raw.split(',').map((f, i) => f.trim() && (
                      <div key={i} className="flex items-start gap-2">
                        <AlertTriangle className="w-3 h-3 mt-0.5 flex-shrink-0" style={{ color: 'var(--ccmc-warning)' }} />
                        <span className="text-xs" style={{ color: 'var(--ccmc-text-sec)' }}>{f.trim()}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs italic mb-2" style={{ color: 'var(--ccmc-text-hint)' }}>
                    No high-risk factors recorded
                  </p>
                )}
                {p.risk_factors && p.risk_factors.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {p.risk_factors.map((f, i) => (
                      <span key={i} className="text-xs font-semibold px-1.5 py-0.5 rounded"
                        style={{ background: 'var(--ccmc-pill-warning-bg)', color: 'var(--ccmc-pill-warning-text)' }}>{f}</span>
                    ))}
                  </div>
                )}
              </div>

              {/* ── Call Tracking ────────────────────────────── */}
              <div className="rounded-xl overflow-hidden"
                style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
                <div className="px-4 py-3 border-b" style={{ borderColor: 'var(--ccmc-border)' }}>
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5" style={{ color: 'var(--ccmc-pill-info-text)' }} />
                    <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-text)' }}>
                      Call Tracking
                    </span>
                    <span className="text-xs font-semibold px-1.5 py-0.5 rounded ml-auto"
                      style={{ background: 'var(--ccmc-pill-info-bg)', color: 'var(--ccmc-pill-info-text)' }}>
                      {p.call_history?.length || 0} records
                    </span>
                  </div>
                </div>
                <div className="divide-y max-h-44 overflow-y-auto" style={{ borderColor: 'var(--ccmc-border)' }}>
                  {(p.call_history || []).length === 0 ? (
                    <div className="px-4 py-5 text-center text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                      No call records
                    </div>
                  ) : [...(p.call_history || [])].reverse().map((c, i) => (
                    <div key={i} className="px-4 py-2.5">
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-xs font-semibold" style={{
                          color: c.status === 'Connected' ? 'var(--ccmc-pill-success-text)'
                               : c.status === 'No Response' ? 'var(--ccmc-pill-critical-text)' : 'var(--ccmc-pill-warning-text)'
                        }}>{c.status}</span>
                        <span className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                          {c.date} {c.time}
                        </span>
                      </div>
                      {c.remarks && (
                        <p className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>{c.remarks}</p>
                      )}
                      {c.caller_name && (
                        <p className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>By: {c.caller_name}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* ── Follow-Up Tracking ───────────────────────── */}
              <div className="rounded-xl overflow-hidden"
                style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
                <div className="px-4 py-3 border-b" style={{ borderColor: 'var(--ccmc-border)' }}>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-3.5 h-3.5" style={{ color: 'var(--ccmc-good)' }} />
                    <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-text)' }}>
                      Follow-Up Tracking
                    </span>
                    <span className="text-xs font-semibold px-1.5 py-0.5 rounded ml-auto"
                      style={{ background: 'var(--ccmc-pill-success-bg)', color: 'var(--ccmc-pill-success-text)' }}>
                      {p.followup_history?.length || 0} visits
                    </span>
                  </div>
                </div>
                <div className="divide-y max-h-44 overflow-y-auto" style={{ borderColor: 'var(--ccmc-border)' }}>
                  {(p.followup_history || []).length === 0 ? (
                    <div className="px-4 py-5 text-center text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                      No follow-up records
                    </div>
                  ) : [...(p.followup_history || [])].reverse().map((f, i) => (
                    <div key={i} className="px-4 py-2.5">
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-pill-success-text)' }}>{f.status}</span>
                        <span className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>{f.visit_date}</span>
                      </div>
                      {f.remarks && (
                        <p className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>{f.remarks}</p>
                      )}
                      {f.escalation_status && (
                        <p className="text-xs" style={{ color: 'var(--ccmc-pill-warning-text)' }}>
                          Escalation: {f.escalation_status}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* ── Visit History & Delivery ─────────────────── */}
              <div className="rounded-xl p-4"
                style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
                <SectionTitle>Visit History &amp; Delivery</SectionTitle>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 mb-3">
                  <InfoItem label="Last Visit"      value={p.last_visit_date} />
                  <InfoItem label="Call Date"       value={p.call_date} />
                  <InfoItem label="Next Visit"      value={p.next_visit_date} />
                  <InfoItem label="Birth Plan"      value={p.birth_plan} />
                  <InfoItem label="Referral"        value={p.referral} />
                  <InfoItem label="Action Taken"    value={p.action_taken} />
                  <InfoItem label="UPHC Response"   value={p.uphc_response} />
                  {p.delivery_date && <InfoItem label="Delivery Date"  value={p.delivery_date} />}
                  {p.days_since_delivery != null && p.days_since_delivery >= 0 &&
                    <InfoItem label="Days Since Delivery" value={`${p.days_since_delivery} days`} />
                  }
                  {p.delivery_source === 'app' && p.delivery_marked_by &&
                    <InfoItem label="Delivery Marked By" value={p.delivery_marked_by} />
                  }
                </div>
                {p.delivery_info && p.delivery_info !== 'nan' && p.delivery_info.trim() !== '' && (
                  <div className="p-2.5 rounded-lg"
                    style={{ background: 'var(--ccmc-pill-success-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-good) 35%, transparent)' }}>
                    <div className="text-xs font-semibold mb-0.5" style={{ color: 'var(--ccmc-pill-success-text)' }}>
                      Delivery Information
                    </div>
                    <div className="text-xs" style={{ color: 'var(--ccmc-pill-success-text)' }}>{p.delivery_info}</div>
                  </div>
                )}
                {p.is_aborted && p.abortion_info && (
                  <div className="p-2.5 rounded-lg mt-2"
                    style={{ background: 'var(--ccmc-pill-critical-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-critical) 35%, transparent)' }}>
                    <div className="text-xs font-semibold mb-0.5" style={{ color: 'var(--ccmc-pill-critical-text)' }}>
                      Abortion Information
                    </div>
                    <div className="text-xs" style={{ color: 'var(--ccmc-pill-critical-text)' }}>{p.abortion_info}</div>
                    {p.abortion_marked_by && (
                      <div className="text-xs mt-1" style={{ color: 'var(--ccmc-text-hint)' }}>
                        Marked by {p.abortion_marked_by}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom padding for scroll */}
              <div className="h-4" />
            </>
          )}
        </div>
      </Dialog>

      {/* Assign-to-Delivery modal */}
      {showDelivery && p && (
        <MarkDeliveryModal
          patient={p}
          user={user}
          onClose={() => setShowDelivery(false)}
          onSaved={refetchPatient}
        />
      )}

      {/* Edit details modal */}
      {showEdit && p && (
        <EditPatientModal
          patient={p}
          user={user}
          onClose={() => setShowEdit(false)}
          onSaved={refetchPatient}
        />
      )}
    </>
  );
}
