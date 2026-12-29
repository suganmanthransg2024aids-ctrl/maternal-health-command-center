import { useEffect, useState, useCallback } from 'react';
import Dialog from './Dialog';
import { Phone, RefreshCw, X, ChevronDown, ChevronUp } from 'lucide-react';
import Pager from './Pager';
import { apiFetch, saveJson } from '../api';
import SaveError from './SaveError';
import HRTCallPerformance from './HRTCallPerformance';

const API = '/api';

const CALL_STATUSES = [
  'Connected','No Response','Wrong Number','Switched Off','Busy',
  'Call Back Later','Follow-Up Required','Escalated','Resolved',
];

const STATUS_COLORS = {
  'Connected':           'var(--ccmc-good)',
  'No Response':         'var(--ccmc-critical)',
  'Wrong Number':        'var(--ccmc-warning)',
  'Switched Off':        'var(--ccmc-text-hint)',
  'Busy':                'var(--ccmc-warning)',
  'Call Back Later':     'var(--ccmc-info)',
  'Follow-Up Required':  'var(--ccmc-info)',
  'Escalated':           'var(--ccmc-critical)',
  'Resolved':            'var(--ccmc-good)',
  'Pending':             'var(--ccmc-text-hint)',
  'No Number':           'var(--ccmc-critical)',
};


function DEOPerformance() {
  const [deoData, setDeoData] = useState(null);
  const [open,    setOpen]    = useState(true);

  useEffect(() => {
    apiFetch(`${API}/deo-performance`).then(r => r.json()).then(setDeoData).catch(() => {});
  }, []);

  if (!deoData) return null;
  const { month, dates, deos, totals } = deoData;

  return (
    <div className="rounded-xl overflow-hidden"
      style={{ background: 'var(--ccmc-panel)', border: '1px solid color-mix(in srgb, var(--ccmc-info) 35%, transparent)' }}>
      <button className="w-full flex items-center justify-between px-5 py-3"
        onClick={() => setOpen(o => !o)}
        style={{ borderBottom: open ? '1px solid var(--ccmc-border)' : 'none' }}>
        <div className="flex items-center gap-2">
          <Phone className="w-4 h-4" style={{ color: 'var(--ccmc-info)' }} />
          <span className="text-sm font-semibold text-white">
            MCH Call Center — DEO Connected Calls Per Day
          </span>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
            style={{ background: 'var(--ccmc-info-bg)', color: 'var(--ccmc-info)' }}>{month}</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
      </button>

      {open && (
        <div className="overflow-x-auto">
          <table className="data-table text-xs">
            <thead>
              <tr>
                <th style={{ color: 'var(--ccmc-text-sec)' }}>S.No</th>
                <th style={{ color: 'var(--ccmc-text-sec)' }}>Name</th>
                {dates.map(d => (
                  <th key={d} className="text-right" style={{ color: 'var(--ccmc-text-sec)', minWidth: 58 }}>{d}</th>
                ))}
                <th className="text-right" style={{ color: 'var(--ccmc-info)' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {deos.map(deo => {
                const rowTotal = dates.reduce((s, d) => s + (deo.calls[d] || 0), 0);
                return (
                  <tr key={deo.sno}>
                    <td className="text-slate-500 text-center">{deo.sno}</td>
                    <td className="font-semibold" style={{ color: 'var(--ccmc-text)' }}>{deo.name}</td>
                    {dates.map(d => {
                      const v = deo.calls[d];
                      return (
                        <td key={d} className="text-right font-semibold"
                          style={{ color: v === 0 ? 'var(--ccmc-text-hint)' : v >= 35 ? 'var(--ccmc-good)' : v >= 25 ? 'var(--ccmc-warning)' : 'var(--ccmc-text)' }}>
                          {v === 0 ? '–' : v}
                        </td>
                      );
                    })}
                    <td className="text-right font-semibold" style={{ color: 'var(--ccmc-info)' }}>{rowTotal}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr style={{ borderTop: '2px solid color-mix(in srgb, var(--ccmc-info) 35%, transparent)' }}>
                <td colSpan={2} className="font-semibold" style={{ color: 'var(--ccmc-info)' }}>Daily Total</td>
                {dates.map(d => (
                  <td key={d} className="text-right font-semibold" style={{ color: 'var(--ccmc-info)' }}>
                    {totals[d] || 0}
                  </td>
                ))}
                <td className="text-right font-semibold" style={{ color: 'var(--ccmc-info)' }}>
                  {Object.values(totals).reduce((s, v) => s + v, 0)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

export default function CallTracking({ user, refreshTrigger }) {
  const [records, setRecords]   = useState([]);
  const [total,   setTotal]     = useState(0);
  const [loading, setLoading]   = useState(false);
  const [statusCounts, setStatusCounts] = useState({});
  const [page, setPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterHRT,    setFilterHRT]    = useState('');
  const [filterPHC,    setFilterPHC]    = useState('');
  const [phcList,      setPhcList]      = useState([]);
  const [callModal, setCallModal] = useState(null);
  const [saving,    setSaving]   = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    apiFetch(`${API}/phcs`)
      .then(r => r.json()).then(d => setPhcList(d)).catch(() => {});
  }, []);

  const load = useCallback(() => {
    const p = new URLSearchParams({ page });
    if (filterStatus) p.set('status', filterStatus);
    if (filterHRT)    p.set('hrt', filterHRT);
    if (filterPHC)    p.set('phc', filterPHC);
    apiFetch(`${API}/calls?${p}`)
      .then(r => r.json())
      .then(d => {
        setRecords(d.records || []);
        setTotal(d.total || 0);
        setStatusCounts(d.status_counts || {});
        setLoading(false);
      }).catch(() => setLoading(false));
  }, [page, filterStatus, filterHRT, filterPHC]);

  useEffect(() => { load(); }, [load]);

  // Coordinated sync: reload when master pulse or manual refresh fires
  useEffect(() => {
    if (refreshTrigger) {
      load();
    }
  }, [refreshTrigger, load]);

  const openCallModal = (r) => {
    setSaveError('');
    setCallModal({
      uid:          r.uid,
      mother_name:  r.mother_name,
      cell_no:      r.cell_no,
      status:       'Connected',
      remarks:      '',
      outcome:      '',
      next_followup_date: '',
      next_followup_time: '',
    });
  };

  const saveCall = async () => {
    setSaving(true);
    setSaveError('');
    try {
      await saveJson(`${API}/calls/${callModal.uid}`, callModal);
      setCallModal(null);
      load();
    } catch (e) { setSaveError(e.message); } finally { setSaving(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">
            Call Tracking
          </h1>
          <p className="page-subtitle mt-1" style={{ color: 'var(--ccmc-text-hint)' }}>
            {total.toLocaleString()} mothers · shared across all HRT teams (checks for updates every 5 minutes)
          </p>
        </div>
        <button onClick={() => { setLoading(true); load(); }} disabled={loading} className="btn-ghost">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* DEO Performance table */}
      <DEOPerformance />

      {/* HRT Call Performance — DMCHO / CHO only */}
      {user.full_access && <HRTCallPerformance user={user} />}

      {/* Status summary cards */}
      <div className="grid grid-cols-3 md:grid-cols-5 gap-2">
        {['Connected','No Response','Pending','Escalated','Follow-Up Required'].map(s => {
          const sc = STATUS_COLORS[s] || 'var(--ccmc-text-hint)';
          return (
          <button key={s} onClick={() => { setFilterStatus(filterStatus === s ? '' : s); setPage(1); }}
            className="rounded-xl p-3 text-center transition-all"
            style={{
              background: filterStatus === s ? `color-mix(in srgb, ${sc} 8%, transparent)` : 'var(--ccmc-panel)',
              border: `1px solid ${filterStatus === s ? `color-mix(in srgb, ${sc} 25%, transparent)` : 'var(--ccmc-border)'}`,
            }}>
            <div className="text-lg font-semibold" style={{ color: sc }}>
              {statusCounts[s] || 0}
            </div>
            <div className="text-xs text-slate-500 font-semibold">{s}</div>
          </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex gap-2 flex-wrap">
        <select aria-label="Filter by status" value={filterStatus} onChange={e => { setFilterStatus(e.target.value); setPage(1); }}
          className="px-3 py-2 rounded-lg text-xs text-white outline-none"
          style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
          <option value="">All Statuses</option>
          {CALL_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          <option value="Pending">Pending</option>
        </select>
        <select aria-label="Filter by PHC" value={filterPHC} onChange={e => { setFilterPHC(e.target.value); setPage(1); }}
          className="px-3 py-2 rounded-lg text-xs text-white outline-none"
          style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
          <option value="">All PHCs</option>
          {phcList.map(p => (
            <option key={p.phc_key} value={p.phc_key}>{p.phc_display} ({p.count})</option>
          ))}
        </select>
        {user.full_access && (
          <select aria-label="Filter by HRT" value={filterHRT} onChange={e => { setFilterHRT(e.target.value); setPage(1); }}
            className="px-3 py-2 rounded-lg text-xs text-white outline-none"
            style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
            <option value="">All HRTs</option>
            {['HRT1','HRT2','HRT3','HRT4','HRT5','HRT6','HRT7','HRT8'].map(h => (
              <option key={h} value={h}>{h}</option>
            ))}
          </select>
        )}
      </div>

      {/* Table */}
      <div className="rounded-xl overflow-hidden"
        style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Mother Name</th><th>PHC</th><th>HRT</th>
                <th>Phone</th><th>Call Status</th><th>Last Call</th>
                <th>Caller</th><th>Remarks</th><th>Next Follow-Up</th><th>Calls</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={11} className="text-center py-8">
                  <div className="w-5 h-5 border-2 rounded-full animate-spin mx-auto"
                    style={{ borderColor: 'var(--ccmc-border-s)', borderTopColor: 'var(--ccmc-info)' }} />
                </td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={11} className="text-center py-8 text-slate-500 text-xs">
                  No call records found
                </td></tr>
              ) : records.map(r => {
                const rsc = STATUS_COLORS[r.call_status] || 'var(--ccmc-text-hint)';
                return (
                <tr key={r.uid}>
                  <td>
                    <div className="font-semibold text-white max-w-[140px] truncate">{r.mother_name || '—'}</div>
                  </td>
                  <td className="text-slate-400 text-xs">{r.phc_display}</td>
                  <td>
                    <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
                      style={{ background: 'var(--ccmc-pill-info-bg)', color: 'var(--ccmc-pill-info-text)' }}>{r.hrt_code}</span>
                  </td>
                  <td className="text-slate-400 text-xs">{r.cell_no || '—'}</td>
                  <td>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                      style={{
                        background: `color-mix(in srgb, ${rsc} 8%, transparent)`,
                        color: rsc,
                        border: `1px solid color-mix(in srgb, ${rsc} 19%, transparent)`,
                      }}>
                      {r.call_status || 'Pending'}
                    </span>
                  </td>
                  <td className="text-xs text-slate-400">{r.last_call_date || '—'}</td>
                  <td className="text-xs text-slate-400">{r.caller_name || '—'}</td>
                  <td className="max-w-[120px]">
                    <div className="text-xs text-slate-400 truncate">{r.remarks || '—'}</div>
                  </td>
                  <td className="text-xs" style={{ color: 'var(--ccmc-pill-info-text)' }}>{r.next_followup_date || '—'}</td>
                  <td className="text-center">
                    <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
                      style={{ background: 'var(--ccmc-pill-info-bg)', color: 'var(--ccmc-info)' }}>
                      {r.call_count}
                    </span>
                  </td>
                  <td>
                    <button onClick={() => openCallModal(r)}
                      className="flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold whitespace-nowrap"
                      style={{ background: 'var(--ccmc-pill-success-bg)', color: 'var(--ccmc-pill-success-text)', border: '1px solid color-mix(in srgb, var(--ccmc-good) 35%, transparent)' }}>
                      <Phone className="w-3 h-3" /> Log Call
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager page={page} perPage={50} total={total} onPage={setPage} />
      </div>

      {/* Call modal */}
      {callModal && (
        <Dialog label="Log Call" onClose={() => setCallModal(null)} className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'var(--ccmc-modal-backdrop)' }}>
          <div className="w-full max-w-lg rounded-xl p-6"
            style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-sm font-semibold text-white">Log Call</h3>
                <p className="text-xs text-slate-400 mt-0.5">{callModal.mother_name} · {callModal.cell_no}</p>
              </div>
              <button onClick={() => setCallModal(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-400">Call Status *</span>
                  <select value={callModal.status}
                    onChange={e => setCallModal(m => ({ ...m, status: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 rounded-lg text-sm text-white outline-none"
                    style={{ background: 'var(--ccmc-input-bg)', border: '1px solid var(--ccmc-input-border)' }}>
                    {CALL_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-slate-400">Outcome</span>
                  <input value={callModal.outcome}
                    onChange={e => setCallModal(m => ({ ...m, outcome: e.target.value }))}
                    placeholder="e.g., Advised ANC visit"
                    className="w-full mt-1 px-3 py-2 rounded-lg text-sm text-white outline-none"
                    style={{ background: 'var(--ccmc-input-bg)', border: '1px solid var(--ccmc-input-border)' }} />
                </label>
              </div>
              <label className="block">
                <span className="text-xs font-semibold text-slate-400">Remarks</span>
                <textarea value={callModal.remarks}
                  onChange={e => setCallModal(m => ({ ...m, remarks: e.target.value }))}
                  rows={2} placeholder="Detailed call notes…"
                  className="w-full mt-1 px-3 py-2 rounded-lg text-sm text-white outline-none resize-none"
                  style={{ background: 'var(--ccmc-input-bg)', border: '1px solid var(--ccmc-input-border)' }} />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-400">Next Follow-Up Date</span>
                  <input type="date" value={callModal.next_followup_date}
                    onChange={e => setCallModal(m => ({ ...m, next_followup_date: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 rounded-lg text-sm text-white outline-none"
                    style={{ background: 'var(--ccmc-input-bg)', border: '1px solid var(--ccmc-input-border)' }} />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-slate-400">Next Follow-Up Time</span>
                  <input type="time" value={callModal.next_followup_time}
                    onChange={e => setCallModal(m => ({ ...m, next_followup_time: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 rounded-lg text-sm text-white outline-none"
                    style={{ background: 'var(--ccmc-input-bg)', border: '1px solid var(--ccmc-input-border)' }} />
                </label>
              </div>
              <SaveError message={saveError} />
              <div className="flex gap-2 mt-4">
                <button onClick={() => setCallModal(null)}
                  className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-slate-400"
                  style={{ background: 'var(--ccmc-input-bg)', border: '1px solid var(--ccmc-border)' }}>
                  Cancel
                </button>
                <button onClick={saveCall} disabled={saving}
                  className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-on-accent"
                  style={{ background: 'var(--ccmc-accent-fill)' }}>
                  {saving ? 'Saving…' : 'Save Call Record'}
                </button>
              </div>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
