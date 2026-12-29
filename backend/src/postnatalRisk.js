/**
 * Follow-up of mothers who had a risk noted and have delivered.
 *
 * Two append-only tables, separate from the rest of the app:
 *   risk_status   what staff decided about her risk after delivery
 *   risk_history  what the spreadsheet said about her risk, kept when it changes
 *
 * Both are keyed by RCH ID. A mother without one is identified only by her row
 * position, which can move to someone else, so nothing is stored for her.
 */
import { cache, getData } from './excelLoader.js';
import { getDb } from './activityDb.js';
import { hasRchId, overridesVersion, pgQuery, stableKey, usingPostgres } from './store.js';
import { localDateTime } from './clock.js';

export const RISK_STATUSES = new Set(['Still at risk', 'Referred', 'Recovered']);
const PENDING = 0;
const ACCEPTED = 1;
const REJECTED = -1;

const ID = usingPostgres ? 'BIGSERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
const TABLES = [
  `CREATE TABLE IF NOT EXISTS risk_status (
     id ${ID},
     mother_key TEXT NOT NULL,
     status TEXT NOT NULL,
     reason TEXT NOT NULL,
     risk_text TEXT NOT NULL,
     set_by TEXT NOT NULL,
     set_at TEXT NOT NULL,
     decision INTEGER NOT NULL,
     decided_by TEXT,
     decided_at TEXT,
     decision_note TEXT
   )`,
  'CREATE INDEX IF NOT EXISTS idx_risk_status_key ON risk_status(mother_key)',
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_risk_status_one_pending ON risk_status(mother_key) WHERE decision = 0',
  `CREATE TABLE IF NOT EXISTS risk_history (
     id ${ID},
     mother_key TEXT NOT NULL,
     risk_text TEXT NOT NULL,
     risk_category TEXT NOT NULL,
     noted_at TEXT NOT NULL
   )`,
  'CREATE INDEX IF NOT EXISTS idx_risk_history_key ON risk_history(mother_key)',
];

async function sql(text, params = []) {
  if (usingPostgres) {
    let n = 0;
    return (await pgQuery(text.replace(/\?/g, () => `$${++n}`), params)).rows;
  }
  const statement = getDb().prepare(text);
  if (statement.reader) return statement.all(...params);
  statement.run(...params);
  return [];
}

// Latest known state per mother, so the list does not query the database per row.
const statusOf = new Map();
const historyOf = new Map();
let ready = false;

export const isReady = () => ready;
export const statusFor = (key) => statusOf.get(key) || {};
/** The last risk that was noted, even when the spreadsheet is blank now. */
export const lastRiskFor = (key) => historyOf.get(key)?.lastRisk || null;

function rememberStatus(row) {
  const entry = { ...statusOf.get(row.mother_key) };
  if (entry.pending?.id === row.id) delete entry.pending;
  if (row.decision === PENDING) entry.pending = row;
  else if (row.decision === ACCEPTED) entry.current = row;
  statusOf.set(row.mother_key, entry);
}

function rememberRisk(row) {
  const lastRisk = row.risk_text ? row : historyOf.get(row.mother_key)?.lastRisk;
  historyOf.set(row.mother_key, { text: row.risk_text, lastRisk });
}

export async function initPostnatalRisk() {
  for (const statement of TABLES) await sql(statement);
  for (const row of await sql('SELECT * FROM risk_status ORDER BY COALESCE(decided_at, set_at), id')) {
    rememberStatus({ ...row, id: Number(row.id) });
  }
  for (const row of await sql('SELECT mother_key, risk_text, risk_category, noted_at FROM risk_history ORDER BY id')) {
    rememberRisk(row);
  }
  ready = true;
}

// ── Risk history ───────────────────────────────────────────────────────────
const NO_RISK = /^(-+|\.|0|no|nil|none|normal|nan|na|n\/a|not applicable)$/i;

/** The risk written for a mother, or '' when the cell is blank or says there is none. */
export function riskText(record) {
  const text = String(record.high_risk_raw || '').replace(/\s+/g, ' ').trim();
  return NO_RISK.test(text) ? '' : text;
}

/** One entry per mother: a repeated RCH ID must not look like a change on every run. */
function currentRisks(records) {
  const byKey = new Map();
  for (const r of records) {
    if (!hasRchId(r)) continue;
    const key = stableKey(r);
    const entry = byKey.get(key) || { texts: new Set(), category: r.risk_category || '' };
    if (riskText(r)) entry.texts.add(riskText(r));
    byKey.set(key, entry);
  }
  return byKey;
}

/** Stores every risk that is new or different since the last run. Returns how many. */
export async function recordRiskChanges(records = getData()) {
  const now = localDateTime();
  const changes = [];
  let cleared = 0;
  for (const [key, { texts, category }] of currentRisks(records)) {
    const text = [...texts].sort().join(' | ');
    const known = historyOf.get(key)?.text ?? '';
    if (known.toUpperCase() === text.toUpperCase()) continue;
    if (!text) cleared += 1;
    changes.push({ mother_key: key, risk_text: text, risk_category: category, noted_at: now });
  }
  // A renamed or missing column blanks every risk at once. That is a sheet fault, not news.
  if (cleared > 100 && cleared > historyOf.size * 0.2) {
    console.error(`[RISK HISTORY] ${cleared} risks went blank together. Nothing recorded; check the spreadsheet columns.`);
    return 0;
  }
  for (let i = 0; i < changes.length; i += 200) {
    const batch = changes.slice(i, i + 200);
    await sql(
      `INSERT INTO risk_history (mother_key, risk_text, risk_category, noted_at) VALUES ${batch.map(() => '(?,?,?,?)').join(',')}`,
      batch.flatMap((c) => [c.mother_key, c.risk_text, c.risk_category, c.noted_at]),
    );
    batch.forEach(rememberRisk);
  }
  return changes.length;
}

/** Watches for new spreadsheet data or edits. A failure here never reaches the rest of the app. */
export function startRiskRecorder(everyMs = 30000) {
  let seen = '';
  let running = false;
  setInterval(async () => {
    const version = `${cache.ts} ${overridesVersion()}`;
    if (running || !cache.records?.length || version === seen) return;
    running = true;
    try {
      const count = await recordRiskChanges();
      seen = version;
      if (count) console.log(`[RISK HISTORY] ${count} changes recorded`);
    } catch (e) {
      console.error('[RISK HISTORY] Could not record changes:', e.message);
    } finally {
      running = false;
    }
  }, everyMs).unref();
}

// ── Status ─────────────────────────────────────────────────────────────────
/** Records a status. Returns null when a request for this mother is already waiting. */
export async function setRiskStatus({ key, status, reason, risk, user, needsApproval }) {
  if (statusFor(key).pending) return null;
  const now = localDateTime();
  const [row] = await sql(
    `INSERT INTO risk_status (mother_key, status, reason, risk_text, set_by, set_at, decision, decided_by, decided_at)
     VALUES (?,?,?,?,?,?,?,?,?) RETURNING *`,
    [key, status, reason, risk, user, now, needsApproval ? PENDING : ACCEPTED, needsApproval ? null : user, needsApproval ? null : now],
  );
  const saved = { ...row, id: Number(row.id) };
  rememberStatus(saved);
  return saved;
}

/** Decides a waiting request. Returns null when it does not exist or is already decided. */
export async function decideRiskRequest(id, accept, user, note) {
  const [row] = await sql(
    'UPDATE risk_status SET decision = ?, decided_by = ?, decided_at = ?, decision_note = ? WHERE id = ? AND decision = 0 RETURNING *',
    [accept ? ACCEPTED : REJECTED, user, localDateTime(), note, id],
  );
  if (!row) return null;
  const decided = { ...row, id: Number(row.id) };
  rememberStatus(decided);
  return decided;
}

export const pendingRequests = () => [...statusOf.values()].map((s) => s.pending).filter(Boolean);

export async function riskTimeline(key) {
  return {
    statuses: await sql('SELECT * FROM risk_status WHERE mother_key = ? ORDER BY id DESC', [key]),
    risks: await sql('SELECT risk_text, risk_category, noted_at FROM risk_history WHERE mother_key = ? ORDER BY id DESC', [key]),
  };
}

/** Latest call date per mother from the Daily Workflow call log. */
export async function latestLoggedCalls() {
  const rows = await sql('SELECT mother_key, MAX(call_date) AS last FROM call_logs GROUP BY mother_key');
  return new Map(rows.map((r) => [r.mother_key, r.last]));
}
