import { useCallback, useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { apiFetch, saveJson } from '../api';
import { HRT_FILTER, phcFilter } from '../staff';
import Dialog from './Dialog';
import Pager from './Pager';
import SaveError from './SaveError';
import Select from './Select';

const API = '/api';
const STATUSES = ['Still at risk', 'Referred', 'Recovered'];
const STATUS_TONE = { 'Still at risk': 'critical', Referred: 'warning', Recovered: 'good', 'Not reviewed': 'neutral' };
const RISK_TONE = { Critical: 'critical', 'Very High': 'critical', High: 'critical', Moderate: 'warning' };

const HINT = { color: 'var(--ccmc-text-hint)' };
const tone = (name) => ({ background: `var(--ccmc-pill-${name === 'good' ? 'success' : name}-bg)`, color: `var(--ccmc-pill-${name === 'good' ? 'success' : name}-text)` });
const showDate = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('-') : '');

function sinceDelivery(r) {
  if (r.days_since_delivery === null) return 'Date missing';
  return `${r.days_are_estimated ? 'About ' : ''}${r.days_since_delivery} ${r.days_since_delivery === 1 ? 'day' : 'days'}`;
}

function StatusCell({ r }) {
  return (
    <>
      <span className="chip" style={tone(STATUS_TONE[r.status])}>{r.status}</span>
      {r.waiting_for_approval && <div className="mt-1 text-xs" style={HINT}>Recovery waiting for approval</div>}
      {r.risk_changed_since && <div className="mt-1 text-xs text-critical">Risk changed since this review</div>}
    </>
  );
}

function Timeline({ history }) {
  if (!history) return <p className="text-sm" style={HINT}>Loading history…</p>;
  const events = [
    ...history.statuses.map((s) => ({
      at: s.set_at,
      title: s.status + (s.decision === 0 ? ' (waiting for approval)' : s.decision === -1 ? ' (rejected)' : ''),
      detail: [s.reason, s.decision_note && `Officer: ${s.decision_note}`].filter(Boolean).join(' · '),
      by: s.decided_by && s.decided_by !== s.set_by ? `${s.set_by}, decided by ${s.decided_by}` : s.set_by,
    })),
    ...history.risks.map((h) => ({
      at: h.noted_at,
      title: h.risk_text ? 'Risk in the spreadsheet' : 'Risk removed from the spreadsheet',
      detail: h.risk_text,
      by: '',
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  if (events.length === 0) return <p className="text-sm" style={HINT}>Nothing recorded yet.</p>;
  return (
    <ol className="space-y-3">
      {events.map((e, i) => (
        <li key={i} className="text-sm pl-3" style={{ borderLeft: '2px solid var(--ccmc-border-s)' }}>
          <span className="font-semibold">{e.title}</span>
          {e.detail && <span className="block" style={{ color: 'var(--ccmc-text-sec)' }}>{e.detail}</span>}
          <span className="block text-xs" style={HINT}>{showDate(e.at)}{e.by && ` · ${e.by}`}</span>
        </li>
      ))}
    </ol>
  );
}

function ReviewDialog({ mother, user, onClose, onSaved }) {
  const [status, setStatus] = useState('');
  const [reason, setReason] = useState('');
  const [history, setHistory] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const locked = !mother.can_review || mother.waiting_for_approval;
  const needsApproval = status === 'Recovered' && !user.full_access;

  useEffect(() => {
    apiFetch(`${API}/patients/${encodeURIComponent(mother.uid)}/risk-history`)
      .then((r) => r.json()).then(setHistory).catch(() => setHistory({ statuses: [], risks: [] }));
  }, [mother.uid]);

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await saveJson(`${API}/patients/${encodeURIComponent(mother.uid)}/risk-status`, { status, reason });
      onSaved();
    } catch (e) { setError(e.message); setSaving(false); }
  };

  return (
    <Dialog form label="Risk after delivery" onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'var(--ccmc-modal-backdrop)' }}>
      <div className="card w-full max-w-lg p-6 overflow-y-auto" style={{ maxHeight: '90vh' }}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{mother.mother_name}</h2>
            <p className="text-sm" style={HINT}>{mother.phc_display} · {sinceDelivery(mother)} since delivery</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1"><X className="w-4 h-4" /></button>
        </div>

        <p className="mt-4 text-sm p-3 rounded-lg" style={{ background: 'var(--ccmc-surface)' }}>
          <span className="block text-xs font-semibold" style={HINT}>
            {mother.risk_removed_from_sheet ? 'Earlier risk, no longer in the spreadsheet' : 'Risk noted'}
          </span>
          {mother.risk}
        </p>

        {locked ? (
          <p className="mt-4 text-sm" style={{ color: 'var(--ccmc-text-sec)' }}>
            {mother.can_review
              ? 'A recovery request is waiting for the CHO or DMCHO.'
              : 'She has no valid RCH ID. Add it in the spreadsheet first, so her status cannot move to another mother.'}
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            <div>
              <span className="block text-sm font-medium mb-1.5">Status now</span>
              <Select label="Status now" value={status} onChange={setStatus} options={STATUSES} placeholder="Choose a status" />
            </div>
            <label className="block">
              <span className="block text-sm font-medium mb-1.5">Reason</span>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500}
                placeholder="For example, BP normal at two visits" className="premium-input" />
            </label>
            {needsApproval && <p className="text-sm" style={HINT}>The CHO or DMCHO will be asked to approve this.</p>}
            <SaveError message={error} />
            <button onClick={save} disabled={saving || !status || reason.trim().length < 3} className="btn-primary w-full" style={{ minHeight: 42 }}>
              {saving ? 'Saving…' : needsApproval ? 'Send for approval' : 'Save status'}
            </button>
          </div>
        )}

        <h3 className="mt-6 mb-3 text-sm font-semibold">History</h3>
        <Timeline history={history} />
      </div>
    </Dialog>
  );
}

function Requests({ onDecided, refresh }) {
  const [requests, setRequests] = useState(null);
  const [notes, setNotes] = useState({});
  const [error, setError] = useState('');

  const load = useCallback(() => {
    apiFetch(`${API}/postnatal-risk/requests`).then((r) => r.json()).then(setRequests).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load, refresh]);

  const decide = async (id, decision) => {
    setError('');
    try {
      await saveJson(`${API}/postnatal-risk/requests/${id}/${decision}`, { note: notes[id] || '' });
      load();
      onDecided();
    } catch (e) { setError(e.message); }
  };

  if (!requests) return <p className="py-10 text-center text-sm" style={HINT}>Loading…</p>;
  if (requests.length === 0) return <p className="card py-10 text-center text-sm" style={HINT}>No recovery requests are waiting.</p>;
  return (
    <div className="space-y-3">
      <SaveError message={error} />
      {requests.map((r) => (
        <div key={r.id} className="card p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-base font-semibold">{r.mother_name}</h3>
            <span className="text-xs" style={HINT}>{r.phc_display} · asked by {r.set_by} on {showDate(r.set_at)}</span>
          </div>
          <dl className="mt-3 grid sm:grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs font-semibold" style={HINT}>Risk</dt><dd>{r.risk || 'Not noted'}</dd></div>
            <div><dt className="text-xs font-semibold" style={HINT}>Why she is recovered</dt><dd>{r.reason}</dd></div>
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            <input aria-label={`Note about ${r.mother_name}`} value={notes[r.id] || ''} maxLength={500}
              onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
              placeholder="Note (needed to reject)" className="premium-input flex-1 min-w-52" style={{ minHeight: 40, padding: '6px 12px', fontSize: '0.875rem' }} />
            <button className="btn-primary" onClick={() => decide(r.id, 'approve')}>Approve</button>
            <button className="btn-ghost" disabled={!(notes[r.id] || '').trim()} onClick={() => decide(r.id, 'reject')}>Reject</button>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function PostnatalRisk({ user, openPatient, refreshTrigger }) {
  const [view, setView] = useState('active');
  const [filters, setFilters] = useState({ status: '', phc: '', hrt: '', search: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [phcs, setPhcs] = useState([]);
  const [reviewing, setReviewing] = useState(null);

  const load = useCallback(() => {
    const query = new URLSearchParams({ group: view === 'requests' ? 'active' : view, page, ...filters });
    return apiFetch(`${API}/postnatal-risk?${query}`).then((r) => r.json());
  }, [view, page, filters]);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => load().then((d) => { if (current) setData(d); }).catch(() => {}), 150);
    return () => { current = false; clearTimeout(timer); };
  }, [load, refreshTrigger]);

  useEffect(() => { apiFetch(`${API}/phcs`).then((r) => r.json()).then(setPhcs).catch(() => {}); }, []);

  const reload = () => load().then(setData).catch(() => {});
  const setFilter = (name) => (value) => { setFilters((f) => ({ ...f, [name]: value })); setPage(1); };
  const groups = data?.groups || {};
  const days = data?.follow_up_days || 42;
  const views = [
    { id: 'active', label: `First ${days} days`, note: 'Delivered recently', count: groups.active },
    { id: 'later', label: `After ${days} days`, note: 'Past the usual follow-up period', count: groups.later },
    { id: 'unknown', label: 'Delivery date missing', note: 'Add the date to place them', count: groups.unknown },
    ...(user.full_access ? [{ id: 'requests', label: 'Waiting for approval', note: 'Recovery requests', count: data?.waiting }] : []),
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">Postnatal Risk</h1>
        <p className="page-subtitle mt-1">Mothers who had a risk noted and have delivered.</p>
      </div>

      <div className={`grid grid-cols-2 gap-3 ${user.full_access ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
        {views.map((v) => (
          <button key={v.id} onClick={() => { setView(v.id); setPage(1); }} aria-pressed={view === v.id}
            className="card card-press flex flex-col items-start text-left p-4"
            style={view === v.id ? { borderColor: 'var(--ccmc-accent)', background: 'var(--ccmc-accent-soft)' } : undefined}>
            <span className="text-sm font-medium">{v.label}</span>
            <span className="metric mt-1">{v.count?.toLocaleString() ?? '…'}</span>
            <span className="mt-1 text-xs" style={HINT}>{v.note}</span>
          </button>
        ))}
      </div>

      {view === 'requests' ? <Requests onDecided={reload} refresh={refreshTrigger} /> : (
        <>
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-52">
              <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={HINT} />
              <input aria-label="Search name, phone or RCH ID" value={filters.search} onChange={(e) => setFilter('search')(e.target.value)}
                placeholder="Search name, phone or RCH ID" className="premium-input" style={{ minHeight: 40, padding: '6px 12px 6px 36px', fontSize: '0.875rem' }} />
            </div>
            <Select compact label="Filter by status" value={filters.status} onChange={setFilter('status')}
              options={[{ value: '', label: 'All statuses' }, 'Not reviewed', ...STATUSES]} />
            <Select compact label="Filter by PHC" value={filters.phc} onChange={setFilter('phc')}
              options={phcFilter(phcs).map(({ value, label }) => ({ value, label }))} />
            {user.full_access && <Select compact label="Filter by HRT" value={filters.hrt} onChange={setFilter('hrt')} options={HRT_FILTER} />}
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr><th>Mother</th><th>Centre</th><th>Since delivery</th><th>Risk</th><th>Last call or visit</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {!data && <tr><td colSpan={7} className="text-center" style={{ padding: 40 }}>Loading…</td></tr>}
                  {data?.records.length === 0 && <tr><td colSpan={7} className="text-center" style={{ padding: 40 }}>No mothers match.</td></tr>}
                  {data?.records.map((r) => (
                    <tr key={r.uid}>
                      <td>
                        <button onClick={() => openPatient(r.uid)} className="text-left font-semibold hover:underline" style={{ color: 'var(--ccmc-text)' }}>
                          {r.mother_name || 'Name missing'}
                        </button>
                        <div className="text-xs" style={HINT}>{r.cell_no || 'No phone number'}</div>
                      </td>
                      <td>{r.phc_display}<div className="text-xs" style={HINT}>{r.hrt_code} {r.hrt_name}</div></td>
                      <td className="whitespace-nowrap">
                        {sinceDelivery(r)}
                        <div className="text-xs" style={HINT}>{r.delivery_date ? showDate(r.delivery_date) : r.days_since_delivery !== null && 'From the due date'}</div>
                      </td>
                      <td style={{ minWidth: 200, maxWidth: 320 }}>
                        {RISK_TONE[r.risk_category] && <span className="chip mr-1.5" style={tone(RISK_TONE[r.risk_category])}>{r.risk_category}</span>}
                        {r.risk}
                        {r.risk_removed_from_sheet && <div className="text-xs" style={HINT}>No longer in the spreadsheet</div>}
                      </td>
                      <td className="whitespace-nowrap">{showDate(r.last_contact) || 'None recorded'}</td>
                      <td><StatusCell r={r} /></td>
                      <td><button className="btn-ghost" onClick={() => setReviewing(r)}>{r.can_review && !r.waiting_for_approval ? 'Update' : 'View'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data && <Pager page={data.page} perPage={data.per_page} total={data.total} onPage={setPage} />}
          </div>
        </>
      )}

      {reviewing && (
        <ReviewDialog mother={reviewing} user={user} onClose={() => setReviewing(null)}
          onSaved={() => { setReviewing(null); reload(); }} />
      )}
    </div>
  );
}
