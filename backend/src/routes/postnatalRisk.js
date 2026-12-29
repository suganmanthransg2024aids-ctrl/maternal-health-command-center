import { Router } from 'express';
import { getData } from '../excelLoader.js';
import { getCallsMap, getFollowupsMap, hasRchId, histFor, stableKey } from '../store.js';
import { asyncRoute, filterByRole, findPatientFor, pageOf } from '../helpers.js';
import { parseDate } from '../parseUtils.js';
import { requireOfficer } from '../auth.js';
import { oneAtATime } from '../motherQueue.js';
import {
  RISK_STATUSES, decideRiskRequest, isReady, lastRiskFor, latestLoggedCalls,
  pendingRequests, riskText, riskTimeline, setRiskStatus, statusFor,
} from '../postnatalRisk.js';

const router = Router();
const PATHS = /^\/(postnatal-risk(\/.*)?|patients\/[^/]+\/risk-(status|history))$/;

router.use((req, res, next) => {
  if (PATHS.test(req.path) && !isReady()) {
    return res.status(503).json({ error: 'Postnatal risk follow-up is not available right now' });
  }
  next();
});

const FOLLOW_UP_DAYS = 42;
const NOT_REVIEWED = 'Not reviewed';
const CATEGORY_ORDER = ['Critical', 'Very High', 'High', 'Moderate', 'Low'];

const groupOf = (days) => {
  if (days === null || days === undefined) return 'unknown';
  return days <= FOLLOW_UP_DAYS ? 'active' : 'later';
};

const isoDate = (value) => parseDate(value)?.toISOString().slice(0, 10) || '';

function lastContact(record, loggedCalls) {
  const calls = histFor(getCallsMap(), record).map((c) => c.date);
  const visits = histFor(getFollowupsMap(), record).filter((v) => v.status === 'Completed').map((v) => v.visit_date);
  return [...calls, ...visits, record.call_date, loggedCalls.get(stableKey(record))].map(isoDate).sort().at(-1) || '';
}

/** A delivered mother with a risk noted now or earlier, or null when she never had one. */
function describe(record, loggedCalls) {
  const tracked = hasRchId(record);
  const key = stableKey(record);
  const now = riskText(record);
  const earlier = tracked ? lastRiskFor(key) : null;
  const { current, pending } = tracked ? statusFor(key) : {};
  if (!now && !earlier && !current) return null;
  return {
    uid: record.uid,
    mother_name: record.mother_name,
    rch_id: record.rch_id,
    cell_no: record.cell_no,
    phc_key: record.phc_key,
    phc_display: record.phc_display,
    hrt_code: record.hrt_code,
    hrt_name: record.hrt_name,
    risk: now || earlier?.risk_text || current.risk_text,
    risk_category: now ? record.risk_category : earlier?.risk_category || '',
    risk_removed_from_sheet: !now,
    group: groupOf(record.days_since_delivery),
    days_since_delivery: record.days_since_delivery ?? null,
    days_are_estimated: !record.delivery_date,
    delivery_date: isoDate(record.delivery_date),
    last_contact: lastContact(record, loggedCalls),
    status: current?.status || NOT_REVIEWED,
    status_reason: current?.reason || '',
    status_by: current?.set_by || '',
    status_at: current?.set_at || '',
    risk_changed_since: Boolean(current && now && now.toUpperCase() !== current.risk_text.toUpperCase()),
    waiting_for_approval: Boolean(pending),
    can_review: tracked,
  };
}

const delivered = (role) => filterByRole(getData(), role).filter((r) => r.is_delivered && !r.is_aborted);

router.get('/postnatal-risk', asyncRoute(async (req, res) => {
  const { group = 'active', status = '', phc = '', hrt = '' } = req.query;
  const search = String(req.query.search || '').trim().toLowerCase();
  const loggedCalls = await latestLoggedCalls();
  let rows = delivered(req.user.role).map((r) => describe(r, loggedCalls)).filter(Boolean);
  if (phc) rows = rows.filter((r) => r.phc_key === phc.toUpperCase());
  if (hrt) rows = rows.filter((r) => r.hrt_code === hrt.toUpperCase());
  if (search) {
    rows = rows.filter((r) => [r.mother_name, r.cell_no, r.rch_id].some((v) => String(v || '').toLowerCase().includes(search)));
  }
  const groups = { active: 0, later: 0, unknown: 0 };
  for (const r of rows) groups[r.group] += 1;

  rows = rows.filter((r) => r.group === group && (!status || r.status === status));
  const rank = (r) => (CATEGORY_ORDER.indexOf(r.risk_category) + CATEGORY_ORDER.length + 1) % (CATEGORY_ORDER.length + 1);
  rows.sort((a, b) => rank(a) - rank(b) || (a.days_since_delivery ?? 0) - (b.days_since_delivery ?? 0));
  const { rows: records, ...position } = pageOf(rows, req.query);
  res.json({ ...position, records, groups, follow_up_days: FOLLOW_UP_DAYS, waiting: req.user.full_access ? pendingRequests().length : 0 });
}));

router.get('/postnatal-risk/requests', requireOfficer, (req, res) => {
  const byKey = new Map(getData().filter(hasRchId).map((r) => [stableKey(r), r]));
  res.json(pendingRequests().map((p) => {
    const mother = byKey.get(p.mother_key);
    return {
      id: p.id,
      uid: mother?.uid || '',
      mother_name: mother?.mother_name || 'No longer in the spreadsheet',
      phc_display: mother?.phc_display || '',
      risk: p.risk_text,
      status: p.status,
      reason: p.reason,
      set_by: p.set_by,
      set_at: p.set_at,
    };
  }));
});

router.post('/postnatal-risk/requests/:id(\\d+)/:decision(approve|reject)', requireOfficer, asyncRoute(async (req, res) => {
  const accept = req.params.decision === 'approve';
  const note = String(req.body?.note || '').trim().slice(0, 500);
  if (!accept && !note) return res.status(400).json({ error: 'Say why the request is rejected' });
  const decided = await decideRiskRequest(Number(req.params.id), accept, req.user.username, note);
  if (!decided) return res.status(409).json({ error: 'This request does not exist or has already been decided' });
  res.json({ success: true });
}));

/** HRT teams may record a status, but "Recovered" waits for an officer. */
router.post('/patients/:uid/risk-status', oneAtATime(async (req, res) => {
  const rec = findPatientFor(req.user, req.params.uid);
  const status = String(req.body?.status || '');
  const reason = String(req.body?.reason || '').trim().slice(0, 500);
  if (!RISK_STATUSES.has(status)) return res.status(400).json({ error: 'Choose a status' });
  if (reason.length < 3) return res.status(400).json({ error: 'Write a short reason' });
  if (!rec.is_delivered) return res.status(400).json({ error: 'This mother has no delivery recorded' });
  if (!hasRchId(rec)) return res.status(400).json({ error: 'Add her RCH ID first, so the status cannot move to another mother' });

  const key = stableKey(rec);
  const saved = await setRiskStatus({
    key,
    status,
    reason,
    risk: riskText(rec) || lastRiskFor(key)?.risk_text || '',
    user: req.user.username,
    needsApproval: status === 'Recovered' && !req.user.full_access,
  });
  if (!saved) return res.status(409).json({ error: 'A request for this mother is already waiting for approval' });
  res.json({ success: true, waiting_for_approval: saved.decision === 0 });
}));

router.get('/patients/:uid/risk-history', asyncRoute(async (req, res) => {
  const rec = findPatientFor(req.user, req.params.uid);
  if (!rec) return res.status(404).json({ error: 'Patient not found' });
  res.json(hasRchId(rec) ? await riskTimeline(stableKey(rec)) : { statuses: [], risks: [] });
}));

export default router;
