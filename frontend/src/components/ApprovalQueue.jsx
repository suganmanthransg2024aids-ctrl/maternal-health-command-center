import { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, XCircle, Clock, RefreshCw, Users, Phone, CheckCheck } from 'lucide-react';
import { apiFetch, saveJson } from '../api';
import SaveError from './SaveError';

const API = '/api';


const STATUS_COLORS = {
  Active: 'var(--ccmc-good)', Delivered: 'var(--ccmc-info)', Referred: 'var(--ccmc-warning)',
  Transferred: 'var(--ccmc-info)', Deceased: 'var(--ccmc-critical)',
};

function HRTBadge({ role }) {
  const color = 'var(--ccmc-text-sec)';
  return (
    <span className="px-2 py-0.5 rounded-full text-xs font-semibold"
      style={{ background: `color-mix(in srgb, ${color} 9%, transparent)`, color, border: `1px solid color-mix(in srgb, ${color} 25%, transparent)` }}>
      {role}
    </span>
  );
}

function StatusBadge({ status }) {
  const color = STATUS_COLORS[status] || 'var(--ccmc-text-hint)';
  return (
    <span className="px-2 py-0.5 rounded-full text-xs font-semibold"
      style={{ background: `color-mix(in srgb, ${color} 9%, transparent)`, color, border: `1px solid color-mix(in srgb, ${color} 25%, transparent)` }}>
      {status}
    </span>
  );
}

export default function ApprovalQueue({ user, refreshTrigger }) {

  const [data,     setData]     = useState({ pending: [], recent: [] });
  const [summary,  setSummary]  = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [activeTab, setActiveTab] = useState('pending');
  const [rejectId, setRejectId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [error,    setError]    = useState('');

  const load = useCallback(() => {
    Promise.all([
        apiFetch(`${API}/approvals`).then(r => r.json()),
        apiFetch(`${API}/daily-summary`).then(r => r.json()),
    ]).then(([a, s]) => {
      setData(a);
      setSummary(s);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load, refreshTrigger]);

  const decide = async (id, action, body = {}) => {
    setError('');
    try {
      await saveJson(`${API}/approvals/${id}/${action}`, body);
      setRejectId(null);
      setRejectReason('');
      load();
    } catch (e) { setError(e.message); }
  };
  const approve = (id) => decide(id, 'approve');
  const reject = (id) => decide(id, 'reject', { reason: rejectReason });

  const panel = 'var(--ccmc-panel)';
  const border = '1px solid var(--ccmc-border)';
  const text   = 'var(--ccmc-border)';
  const sub    = 'var(--ccmc-border)';
  const bg = 'var(--ccmc-surface)';
  const divider = 'var(--ccmc-border)';

  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="space-y-5 max-w-5xl mx-auto">

      {/* Header */}
      <div className="rounded-xl p-5" style={{ background: panel, border }}>
        <div className="flex items-start justify-between mb-4">
          <div>
            <h1 className="page-title">
              Approval Queue
            </h1>
            <p className="page-subtitle mt-1" style={{ color: sub }}>{today} · {user.name}</p>
          </div>
          <button onClick={() => { setLoading(true); load(); }} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
            style={{ background: bg, border, color: sub }}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Summary cards */}
        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Pending Approval', value: data.pending.length, color: 'var(--ccmc-warning)', icon: Clock },
              { label: 'Total Calls Today', value: Object.values(summary.by_hrt || {}).reduce((s, h) => s + (h.total || 0), 0), color: 'var(--ccmc-info)', icon: Phone },
              { label: 'Contacted', value: Object.values(summary.by_hrt || {}).reduce((s, h) => s + (h.contacted || 0), 0), color: 'var(--ccmc-good)', icon: CheckCircle2 },
              { label: 'Unreachable', value: Object.values(summary.by_hrt || {}).reduce((s, h) => s + (h.unreachable || 0), 0), color: 'var(--ccmc-critical)', icon: XCircle },
            ].map(c => {
              const Icon = c.icon;
              return (
                <div key={c.label} className="rounded-xl p-3" style={{ background: `color-mix(in srgb, ${c.color} 8%, transparent)`, border: `1px solid color-mix(in srgb, ${c.color} 15%, transparent)` }}>
                  <div className="flex items-center gap-2 mb-1">
                    <Icon className="w-3.5 h-3.5" style={{ color: c.color }} />
                    <span className="text-xs font-semibold" style={{ color: c.color }}>{c.label}</span>
                  </div>
                  <div className="text-2xl font-semibold" style={{ color: c.color, }}>{c.value}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* HRT Activity Grid */}
      {summary && Object.keys(summary.by_hrt || {}).length > 0 && (
        <div className="rounded-xl p-5" style={{ background: panel, border }}>
          <div className="text-xs font-semibold mb-4 flex items-center gap-2" style={{ color: sub }}>
            <Users className="w-3.5 h-3.5" /> Today's Activity by HRT
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Object.entries(summary.by_hrt).map(([hrt, s]) => {
              const color = 'var(--ccmc-text-sec)';
              return (
                <div key={hrt} className="rounded-xl p-3" style={{ background: bg, border }}>
                  <HRTBadge role={hrt} />
                  <div className="mt-2 space-y-1">
                    <div className="flex justify-between text-xs">
                      <span style={{ color: sub }}>Total</span>
                      <span className="font-semibold" style={{ color }}>{s.total}</span>
                    </div>
                    {s.contacted > 0 && (
                      <div className="flex justify-between text-xs">
                        <span style={{ color: sub }}>Contacted</span>
                        <span className="font-semibold" style={{ color: 'var(--ccmc-good)' }}>{s.contacted}</span>
                      </div>
                    )}
                    {s.unreachable > 0 && (
                      <div className="flex justify-between text-xs">
                        <span style={{ color: sub }}>Unreachable</span>
                        <span className="font-semibold" style={{ color: 'var(--ccmc-critical)' }}>{s.unreachable}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <SaveError message={error} />

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-xl" style={{ background: panel, border }}>
        {[
          { id: 'pending', label: `Pending (${data.pending.length})`, alert: data.pending.length > 0 },
          { id: 'history', label: `History (${data.recent.length})` },
        ].map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all"
            style={{
              background: activeTab === tab.id ? 'var(--ccmc-accent-fill)' : 'transparent',
              color: activeTab === tab.id ? 'var(--ccmc-on-accent)' : sub,
            }}>
            {tab.alert && activeTab !== tab.id && (
              <span className="w-1.5 h-1.5 rounded-full bg-orange-400" />
            )}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Pending tab */}
      {activeTab === 'pending' && (
        <div className="rounded-xl overflow-hidden" style={{ background: panel, border }}>
          {data.pending.length === 0 ? (
            <div className="py-12 text-center">
              <CheckCheck className="w-10 h-10 mx-auto mb-3" style={{ color: 'var(--ccmc-good)' }} />
              <p className="text-sm font-semibold" style={{ color: text }}>No pending approvals</p>
              <p className="text-xs mt-1" style={{ color: sub }}>All status changes have been reviewed</p>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: divider }}>
              {data.pending.map(item => (
                <div key={item.id} className="px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold" style={{ color: text }}>{item.mother_name || item.mother_id}</span>
                        <HRTBadge role={item.hrt_user} />
                      </div>
                      <div className="text-xs mt-0.5" style={{ color: sub }}>
                        {item.phc} · Submitted {item.submitted_at?.slice(11, 16)}
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-xs" style={{ color: sub }}>Requesting:</span>
                        <StatusBadge status={item.new_status} />
                      </div>
                      {item.notes && (
                        <div className="text-xs mt-1.5 italic" style={{ color: sub }}>"{item.notes}"</div>
                      )}
                    </div>
                    <div className="flex flex-col gap-1.5 flex-shrink-0">
                      <button onClick={() => approve(item.id)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold"
                        style={{ background: '#16A34A20', border: '1px solid #16A34A50', color: 'var(--ccmc-good)' }}>
                        <CheckCircle2 className="w-3 h-3" /> Approve
                      </button>
                      {rejectId === item.id ? (
                        <div className="flex flex-col gap-1">
                          <input aria-label="Reason (optional)" value={rejectReason} onChange={e => setRejectReason(e.target.value)}
                            placeholder="Reason (optional)"
                            className="px-2 py-1 rounded-lg text-xs outline-none w-32"
                            style={{ background: bg, border, color: text }} />
                          <div className="flex gap-1">
                            <button onClick={() => reject(item.id)}
                              className="flex-1 py-1 rounded-lg text-xs font-semibold"
                              style={{ background: '#DC262620', border: '1px solid #DC262650', color: 'var(--ccmc-critical)' }}>
                              Confirm
                            </button>
                            <button onClick={() => setRejectId(null)}
                              className="flex-1 py-1 rounded-lg text-xs font-semibold"
                              style={{ background: bg, border, color: sub }}>
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button onClick={() => setRejectId(item.id)}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold"
                          style={{ background: '#DC262620', border: '1px solid #DC262650', color: 'var(--ccmc-critical)' }}>
                          <XCircle className="w-3 h-3" /> Reject
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* History tab */}
      {activeTab === 'history' && (
        <div className="rounded-xl overflow-hidden" style={{ background: panel, border }}>
          {data.recent.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: sub }}>No history yet</div>
          ) : (
            <div className="divide-y" style={{ borderColor: divider }}>
              <div className="grid grid-cols-[1fr_auto_auto_auto] gap-3 px-4 py-2.5 text-xs font-semibold" style={{ color: sub }}>
                <span>Mother</span>
                <span>Status</span>
                <span>Result</span>
                <span>By</span>
              </div>
              {data.recent.map(item => (
                <div key={item.id} className="grid grid-cols-[1fr_auto_auto_auto] gap-3 px-4 py-3 items-center">
                  <div>
                    <div className="text-xs font-semibold" style={{ color: text }}>{item.mother_name || item.mother_id}</div>
                    <div className="text-xs" style={{ color: sub }}>{item.hrt_user} · {item.submitted_at?.slice(0, 10)}</div>
                    {item.rejection_reason && (
                      <div className="text-xs mt-0.5 italic" style={{ color: 'var(--ccmc-critical)' }}>Reason: {item.rejection_reason}</div>
                    )}
                  </div>
                  <StatusBadge status={item.new_status} />
                  <span className="text-xs font-semibold" style={{ color: item.is_approved === 1 ? 'var(--ccmc-good)' : 'var(--ccmc-critical)' }}>
                    {item.is_approved === 1 ? 'Approved' : 'Rejected'}
                  </span>
                  <span className="text-xs" style={{ color: sub }}>{item.approved_by}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
