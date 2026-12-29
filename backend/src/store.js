import fs from 'fs';
import { loadJson } from './jsonStore.js';
import { CALLS_FILE, FOLLOWUP_FILE, OVERRIDES_FILE, DB_PATH } from './config.js';
import { USERS } from './constants.js';
import { LOCKED_PASSWORD } from './auth.js';
import {
  getDb, initDb, migrateJsonStores,
  getCallsMap as sqliteCallsMap,
  getFollowupsMap as sqliteFollowupsMap,
  getOverridesMap as sqliteOverridesMap,
  addCallEntry, addFollowupEntry, putOverrideRow, removeOverrideRows,
  getSetting as sqliteGetSetting,
  setSetting as sqliteSetSetting,
  getUser as sqliteGetUser,
  setPassword as sqliteSetPassword,
  recordLogin as sqliteRecordLogin,
} from './activityDb.js';

/**
 * Unified persistence for everything the portals write: call tracking,
 * follow-ups, patient overrides (edits / delivery / abortion status), the
 * activity call log, the status-update approval queue, app settings, user
 * accounts and login history.
 *
 * Two backends:
 *  - DATABASE_URL set  → PostgreSQL. Every write is committed to Postgres
 *    before the API responds, so HRT updates survive Render restarts,
 *    redeployments and crashes (Render's own disk is wiped on every deploy).
 *    Calls/follow-ups/overrides/users are mirrored in memory so the many
 *    read paths stay synchronous.
 *  - no DATABASE_URL   → local SQLite (logs.db) via activityDb.js.
 *
 * Mother identity: rows in the Google Sheet move around, and the legacy
 * uid embeds the row index (PHC_<row>_<rch>), so HRT updates were pinned to
 * a position, not a person. All new data is keyed by stableKey():
 * "RCH_<rch id>" whenever the mother has a valid RCH ID, uid otherwise.
 * Reads check the stable key first and fall back to the legacy uid, so
 * pre-existing data still resolves.
 */

export const DATABASE_URL = (process.env.DATABASE_URL || '').trim();
export const usingPostgres = Boolean(DATABASE_URL);

// ── Stable mother identity ─────────────────────────────────────────────────
const RCH_RE = /^\d{10,13}$/;

/** True when she can be identified for certain, wherever her row moves. */
export const hasRchId = (record) => RCH_RE.test(String(record?.rch_id || '').trim());

export function stableKey(record) {
  const rch = String(record?.rch_id || '').trim();
  return RCH_RE.test(rch) ? `RCH_${rch}` : String(record?.uid || '');
}

/** Re-key a legacy uid (PHC_<row>_<rch>) without needing the record. */
export function uidToKey(uid) {
  const m = /_(\d{10,13})$/.exec(String(uid || ''));
  return m ? `RCH_${m[1]}` : String(uid || '');
}

/** Base row uid without trailing RCH suffix (PHC_<row>_<rch> -> PHC_<row>),
 *  so overrides/calls saved before an RCH column was mapped still resolve. */
function legacyBaseUid(uid) {
  const s = String(uid || '');
  const m = /^(.+?_\d+)_[^_]+$/.exec(s);
  return m ? m[1] : '';
}

/** History lookup that merges stable-key and legacy-uid entries. */
export function histFor(map, record) {
  const sk = stableKey(record);
  const uid = record.uid;
  const base = legacyBaseUid(uid);
  const parts = [];
  const seen = new Set();
  for (const k of [base, uid, sk]) {
    if (!k || seen.has(k)) continue;
    seen.add(k);
    const v = map[k];
    if (Array.isArray(v) && v.length) parts.push(...v);
  }
  return parts;
}

/** Every key this mother's override may be saved under, current key first. */
export function overrideKeys(record) {
  return [...new Set([stableKey(record), record.uid, legacyBaseUid(record.uid)].filter(Boolean))];
}

export function overrideFor(map, record) {
  const key = overrideKeys(record).find((k) => map[k]);
  return key && map[key];
}

// ── In-memory mirrors (Postgres mode) ──────────────────────────────────────
// No prototype: a record id can never collide with a built-in object property.
const emptyMap = () => Object.create(null);
const mem = { calls: emptyMap(), followups: emptyMap(), overrides: emptyMap() };
let pool = null;
let overridesVer = 0;

export function overridesVersion() {
  return overridesVer;
}

// ── Synchronous reads ──────────────────────────────────────────────────────
export function getCallsMap() {
  return usingPostgres ? mem.calls : sqliteCallsMap();
}

export function getFollowupsMap() {
  return usingPostgres ? mem.followups : sqliteFollowupsMap();
}

export function getOverridesMap() {
  return usingPostgres ? mem.overrides : sqliteOverridesMap();
}

// ── Durable writes (awaited by the routes before responding) ───────────────
export async function addCall(key, entry) {
  if (usingPostgres) {
    await pool.query('INSERT INTO mother_calls (mother_key, entry) VALUES ($1, $2)', [key, entry]);
    if (!mem.calls[key]) mem.calls[key] = [];
    mem.calls[key].push(entry);
    return mem.calls[key].length;
  }
  return addCallEntry(key, entry);
}

export async function addFollowup(key, entry) {
  if (usingPostgres) {
    await pool.query('INSERT INTO mother_followups (mother_key, entry) VALUES ($1, $2)', [key, entry]);
    if (!mem.followups[key]) mem.followups[key] = [];
    mem.followups[key].push(entry);
    return mem.followups[key].length;
  }
  return addFollowupEntry(key, entry);
}

/** Runs the queries together: either all of them are saved or none. */
async function inTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

const HISTORY_INSERT = 'INSERT INTO edit_history (mother_key, action, data, changed_by) VALUES ($1, $2, $3, $4)';

async function removeRows(client, keys, removedBy) {
  let removed = 0;
  for (const key of keys) {
    const r = await client.query('DELETE FROM patient_overrides WHERE mother_key = $1 RETURNING data', [key]);
    if (r.rowCount) await client.query(HISTORY_INSERT, [key, 'removed', r.rows[0].data, removedBy]);
    removed += r.rowCount;
  }
  return removed > 0;
}

/** Saves an override and, in the same step, retires copies under older keys. */
export async function putOverride(key, entry, changedBy = '', olderKeys = []) {
  if (usingPostgres) {
    await inTransaction(async (client) => {
      await client.query(
        `INSERT INTO patient_overrides (mother_key, data, updated_at) VALUES ($1, $2, now())
         ON CONFLICT (mother_key) DO UPDATE SET data = $2, updated_at = now()`,
        [key, entry],
      );
      await client.query(HISTORY_INSERT, [key, 'saved', entry, changedBy]);
      await removeRows(client, olderKeys, changedBy);
    });
    mem.overrides[key] = entry;
    for (const old of olderKeys) delete mem.overrides[old];
  } else {
    putOverrideRow(key, entry, changedBy, olderKeys);
  }
  overridesVer += 1;
}

export async function removeOverride(removedBy, ...keys) {
  let removed;
  if (usingPostgres) {
    removed = await inTransaction((client) => removeRows(client, keys, removedBy));
    for (const key of keys) delete mem.overrides[key];
  } else {
    removed = removeOverrideRows(keys, removedBy);
  }
  if (removed) overridesVer += 1;
  return removed;
}

// ── App settings ───────────────────────────────────────────────────────────
export async function getSettingValue(key, defaultValue = null) {
  if (usingPostgres) {
    const q = await pool.query('SELECT value FROM app_settings WHERE key=$1', [key]);
    return q.rows.length ? q.rows[0].value : defaultValue;
  }
  return sqliteGetSetting(key, defaultValue);
}

export async function setSettingValue(key, value, updatedBy = '') {
  if (usingPostgres) {
    await pool.query(
      `INSERT INTO app_settings (key, value, updated_by, updated_at) VALUES ($1,$2,$3,now())
       ON CONFLICT (key) DO UPDATE SET value=$2, updated_by=$3, updated_at=now()`,
      [key, String(value), updatedBy],
    );
    return;
  }
  sqliteSetSetting(key, value, updatedBy);
}

// ── Best-known workbook (Postgres mode only) ───────────────────────────────
export async function getWorkbookMeta() {
  if (!usingPostgres || !pool) return null;
  const q = await pool.query('SELECT record_count, source, saved_at FROM sheet_workbook WHERE id=1');
  return q.rows.length ? q.rows[0] : null;
}

export async function getWorkbookBytes() {
  if (!usingPostgres || !pool) return null;
  const q = await pool.query('SELECT bytes FROM sheet_workbook WHERE id=1');
  return q.rows.length ? q.rows[0].bytes : null;
}

export async function saveWorkbookBytes(buf, recordCount, source) {
  if (!usingPostgres || !pool) return;
  await pool.query(
    `INSERT INTO sheet_workbook (id, bytes, record_count, source, saved_at) VALUES (1,$1,$2,$3,now())
     ON CONFLICT (id) DO UPDATE SET bytes=$1, record_count=$2, source=$3, saved_at=now()`,
    [buf, recordCount, source],
  );
}

export async function saveParsedSnapshot(records) {
  if (!usingPostgres || !pool) return;
  try {
    await pool.query(
      `INSERT INTO sheet_snapshot (id, records) VALUES (1, $1)
       ON CONFLICT (id) DO UPDATE SET records = EXCLUDED.records, saved_at = now()`,
      [JSON.stringify(records)]
    );
  } catch (e) {
    console.error(`[STORE] Error saving parsed snapshot to postgres:`, e);
  }
}

export async function loadParsedSnapshot() {
  if (!usingPostgres || !pool) return null;
  try {
    const q = await pool.query(`SELECT records FROM sheet_snapshot WHERE id = 1`);
    if (q.rows.length) {
      return q.rows[0].records;
    }
  } catch (e) {
    console.error(`[STORE] Error loading parsed snapshot from postgres:`, e);
  }
  return null;
}

// ── Auth ───────────────────────────────────────────────────────────────────
function pgRowToUser(r) {
  let phcs = [];
  try { phcs = JSON.parse(r.phcs || '[]'); } catch { /* keep [] */ }
  return {
    username: r.username,
    password: r.password,
    role: r.role,
    name: r.name || '',
    phcs,
    full_access: Boolean(r.full_access),
  };
}

export async function getUserRecord(username) {
  const uname = String(username || '').trim().toUpperCase();
  if (!usingPostgres) return sqliteGetUser(uname);
  const q = await pool.query('SELECT * FROM users WHERE username=$1', [uname]);
  return q.rows.length ? pgRowToUser(q.rows[0]) : null;
}

export async function setUserPassword(username, hash) {
  if (!usingPostgres) return sqliteSetPassword(username, hash);
  const q = await pool.query('UPDATE users SET password=$1 WHERE username=$2', [hash, username]);
  return q.rowCount > 0;
}

export const pgQuery = (text, params) => pool.query(text, params);

export async function closeStore() {
  if (pool) await pool.end();
}

/** Append a login attempt. Fire-and-forget in Postgres mode so the login
 *  response never waits on (or fails because of) the audit write. */
export function recordLoginAttempt(username, role, success) {
  if (usingPostgres) {
    pool.query('INSERT INTO login_history (username, role, success) VALUES ($1,$2,$3)',
      [String(username || ''), String(role || ''), success ? 1 : 0])
      .catch((e) => console.log(`[STORE] login_history write failed: ${e.message}`));
    return;
  }
  sqliteRecordLogin(username, role, success);
}

// ── Webhook audit logs ─────────────────────────────────────────────────────
const memWebhookLogs = [];

export function addWebhookLog({ sheetName = '', action = 'unknown', uid = '', rchId = '', motherName = '', status = 200, error = '' }) {
  const entry = {
    sheet_name: String(sheetName || ''),
    action: String(action || 'unknown'),
    uid: String(uid || ''),
    rch_id: String(rchId || ''),
    mother_name: String(motherName || ''),
    status: Number(status) || 200,
    error: String(error || ''),
    at: new Date().toISOString(),
  };
  memWebhookLogs.unshift(entry);
  if (memWebhookLogs.length > 200) memWebhookLogs.length = 200;

  if (usingPostgres && pool) {
    pool.query(
      `INSERT INTO webhook_logs (sheet_name, action, uid, rch_id, mother_name, status, error)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [entry.sheet_name, entry.action, entry.uid, entry.rch_id, entry.mother_name, entry.status, entry.error],
    ).catch((e) => console.log(`[STORE] webhook_logs write failed: ${e.message}`));
  }
}

export async function getWebhookLogs(limit = 50) {
  const safeLimit = Math.max(1, Math.min(200, parseInt(limit, 10) || 50));
  if (usingPostgres && pool) {
    const q = await pool.query(
      'SELECT id, sheet_name, action, uid, rch_id, mother_name, status, error, at FROM webhook_logs ORDER BY at DESC LIMIT $1',
      [safeLimit],
    );
    return q.rows;
  }
  return memWebhookLogs.slice(0, safeLimit);
}

// ── Activity log + approval queue ──────────────────────────────────────────
export async function addCallLog(r) {
  if (usingPostgres) {
    const q = await pool.query(
      `INSERT INTO call_logs (mother_id, mother_key, mother_name, phc, hrt_user, call_date, call_time, outcome, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [r.motherId, r.motherKey, r.motherName, r.phc, r.hrtUser, r.callDate, r.callTime, r.outcome, r.notes],
    );
    return q.rows[0].id;
  }
  const info = getDb().prepare(
    'INSERT INTO call_logs (mother_id,mother_key,mother_name,phc,hrt_user,call_date,call_time,outcome,notes) VALUES (?,?,?,?,?,?,?,?,?)',
  ).run(r.motherId, r.motherKey, r.motherName, r.phc, r.hrtUser, r.callDate, r.callTime, r.outcome, r.notes);
  return info.lastInsertRowid;
}

export async function callLogsToday(date, roleOrNull) {
  if (usingPostgres) {
    const q = roleOrNull
      ? await pool.query('SELECT * FROM call_logs WHERE call_date=$1 AND hrt_user=$2 ORDER BY call_time DESC', [date, roleOrNull])
      : await pool.query('SELECT * FROM call_logs WHERE call_date=$1 ORDER BY call_time DESC', [date]);
    return q.rows;
  }
  return roleOrNull
    ? getDb().prepare('SELECT * FROM call_logs WHERE call_date=? AND hrt_user=? ORDER BY call_time DESC').all(date, roleOrNull)
    : getDb().prepare('SELECT * FROM call_logs WHERE call_date=? ORDER BY call_time DESC').all(date);
}

export async function callLogsForMother(key, uid) {
  if (usingPostgres) {
    const q = await pool.query(
      'SELECT * FROM call_logs WHERE mother_key=$1 OR mother_id=$2 ORDER BY call_time DESC LIMIT 30', [key, uid],
    );
    return q.rows;
  }
  return getDb().prepare(
    'SELECT * FROM call_logs WHERE mother_key=? OR mother_id=? ORDER BY call_time DESC LIMIT 30',
  ).all(key, uid);
}

export async function addStatusUpdate(r) {
  if (usingPostgres) {
    const q = await pool.query(
      `INSERT INTO status_updates (mother_id, mother_key, mother_name, phc, hrt_user, new_status, notes, submitted_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [r.motherId, r.motherKey, r.motherName, r.phc, r.hrtUser, r.newStatus, r.notes, r.submittedAt],
    );
    return q.rows[0].id;
  }
  const info = getDb().prepare(
    'INSERT INTO status_updates (mother_id,mother_key,mother_name,phc,hrt_user,new_status,notes,submitted_at) VALUES (?,?,?,?,?,?,?,?)',
  ).run(r.motherId, r.motherKey, r.motherName, r.phc, r.hrtUser, r.newStatus, r.notes, r.submittedAt);
  return info.lastInsertRowid;
}

export async function approvalsList() {
  if (usingPostgres) {
    const pending = await pool.query('SELECT * FROM status_updates WHERE is_approved=0 ORDER BY submitted_at DESC');
    const recent = await pool.query('SELECT * FROM status_updates WHERE is_approved!=0 ORDER BY approved_at DESC LIMIT 30');
    return { pending: pending.rows, recent: recent.rows };
  }
  const db = getDb();
  return {
    pending: db.prepare('SELECT * FROM status_updates WHERE is_approved=0 ORDER BY submitted_at DESC').all(),
    recent: db.prepare('SELECT * FROM status_updates WHERE is_approved!=0 ORDER BY approved_at DESC LIMIT 30').all(),
  };
}

/** Decides a pending request. Returns false if it is missing or already decided. */
export async function setApproval(id, approve, by, at, reason = '') {
  if (usingPostgres) {
    const q = await pool.query(
      'UPDATE status_updates SET is_approved=$1, approved_by=$2, approved_at=$3, rejection_reason=$4 WHERE id=$5 AND is_approved=0',
      [approve ? 1 : -1, by, at, reason, id],
    );
    return q.rowCount > 0;
  }
  return getDb().prepare('UPDATE status_updates SET is_approved=?, approved_by=?, approved_at=?, rejection_reason=? WHERE id=? AND is_approved=0')
    .run(approve ? 1 : -1, by, at, reason, id).changes > 0;
}

export async function dailySummaryRows(date) {
  if (usingPostgres) {
    const rows = await pool.query(
      'SELECT hrt_user, outcome, COUNT(*)::int AS cnt FROM call_logs WHERE call_date=$1 GROUP BY hrt_user, outcome', [date],
    );
    const pending = await pool.query('SELECT COUNT(*)::int AS c FROM status_updates WHERE is_approved=0');
    return { rows: rows.rows, pendingCount: pending.rows[0].c };
  }
  const db = getDb();
  return {
    rows: db.prepare('SELECT hrt_user, outcome, COUNT(*) as cnt FROM call_logs WHERE call_date=? GROUP BY hrt_user, outcome').all(date),
    pendingCount: db.prepare('SELECT COUNT(*) as c FROM status_updates WHERE is_approved=0').get().c,
  };
}

// ── Boot ───────────────────────────────────────────────────────────────────
const SCHEMA = `
CREATE TABLE IF NOT EXISTS mother_calls (
  id          BIGSERIAL PRIMARY KEY,
  mother_key  TEXT NOT NULL,
  entry       JSONB NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_mother_calls_key ON mother_calls(mother_key);

CREATE TABLE IF NOT EXISTS mother_followups (
  id          BIGSERIAL PRIMARY KEY,
  mother_key  TEXT NOT NULL,
  entry       JSONB NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_mother_followups_key ON mother_followups(mother_key);

CREATE TABLE IF NOT EXISTS patient_overrides (
  mother_key  TEXT PRIMARY KEY,
  data        JSONB NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Append-only record of every patient change, kept even when the edit is
-- later overwritten or removed.
CREATE TABLE IF NOT EXISTS edit_history (
  id          BIGSERIAL PRIMARY KEY,
  mother_key  TEXT NOT NULL,
  action      TEXT NOT NULL,
  data        JSONB,
  changed_by  TEXT NOT NULL,
  changed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_edit_history_key ON edit_history(mother_key);

CREATE TABLE IF NOT EXISTS call_logs (
  id           BIGSERIAL PRIMARY KEY,
  mother_id    TEXT NOT NULL,
  mother_key   TEXT,
  mother_name  TEXT,
  phc          TEXT,
  hrt_user     TEXT NOT NULL,
  call_date    TEXT NOT NULL,
  call_time    TEXT NOT NULL,
  outcome      TEXT NOT NULL,
  notes        TEXT
);
CREATE INDEX IF NOT EXISTS idx_call_logs_date ON call_logs(call_date);
CREATE INDEX IF NOT EXISTS idx_call_logs_key ON call_logs(mother_key);

CREATE TABLE IF NOT EXISTS status_updates (
  id               BIGSERIAL PRIMARY KEY,
  mother_id        TEXT NOT NULL,
  mother_key       TEXT,
  mother_name      TEXT,
  phc              TEXT,
  hrt_user         TEXT NOT NULL,
  new_status       TEXT NOT NULL,
  notes            TEXT,
  submitted_at     TEXT NOT NULL,
  approved_by      TEXT,
  approved_at      TEXT,
  is_approved      INTEGER NOT NULL DEFAULT 0,
  rejection_reason TEXT
);

CREATE TABLE IF NOT EXISTS app_settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_by  TEXT,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Best-known copy of the source spreadsheet (single row). Google sometimes
-- serves cloud egress IPs a stale export revision; keeping the best workbook
-- here lets a fresh boot reject an obviously stale download.
CREATE TABLE IF NOT EXISTS sheet_workbook (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  bytes        BYTEA NOT NULL,
  record_count INTEGER NOT NULL,
  source       TEXT,
  saved_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sheet_snapshot (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  records      JSONB NOT NULL,
  saved_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  username    TEXT PRIMARY KEY,
  password    TEXT NOT NULL,
  role        TEXT NOT NULL,
  name        TEXT,
  phcs        TEXT,
  full_access INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS login_history (
  id        BIGSERIAL PRIMARY KEY,
  username  TEXT NOT NULL,
  role      TEXT,
  success   INTEGER NOT NULL,
  at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS webhook_logs (
  id          BIGSERIAL PRIMARY KEY,
  sheet_name  TEXT,
  action      TEXT NOT NULL,
  uid         TEXT,
  rch_id      TEXT,
  mother_name TEXT,
  status      INTEGER NOT NULL DEFAULT 200,
  error       TEXT,
  at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_webhook_logs_at ON webhook_logs(at DESC);
`;

async function loadMirrors() {
  mem.calls = emptyMap();
  mem.followups = emptyMap();
  mem.overrides = emptyMap();
  const calls = await pool.query('SELECT mother_key, entry FROM mother_calls ORDER BY id');
  for (const r of calls.rows) {
    if (!mem.calls[r.mother_key]) mem.calls[r.mother_key] = [];
    mem.calls[r.mother_key].push(r.entry);
  }
  const fu = await pool.query('SELECT mother_key, entry FROM mother_followups ORDER BY id');
  for (const r of fu.rows) {
    if (!mem.followups[r.mother_key]) mem.followups[r.mother_key] = [];
    mem.followups[r.mother_key].push(r.entry);
  }
  const ov = await pool.query('SELECT mother_key, data FROM patient_overrides');
  for (const r of ov.rows) mem.overrides[r.mother_key] = r.data;
}

/** Seed portal accounts Postgres doesn't have yet; existing rows win, so
 *  password changes made in the database stick. */
async function seedPgUsers() {
  for (const [username, u] of Object.entries(USERS)) {
    await pool.query(
      `INSERT INTO users (username, password, role, name, phcs, full_access)
       VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (username) DO NOTHING`,
      [username, LOCKED_PASSWORD, u.role, u.name, JSON.stringify(u.phcs || []), u.full_access ? 1 : 0],
    );
  }
  // Passwords from before hashing were readable, so they can no longer be trusted.
  await pool.query("UPDATE users SET password=$1 WHERE password NOT LIKE 'scrypt$%'", [LOCKED_PASSWORD]);
}

/**
 * One-time import of local legacy stores into empty Postgres tables.
 * The local SQLite store is preferred (it is the newer local backend);
 * the JSON files remain as the pre-SQLite fallback source.
 */
async function migrateLegacy() {
  const count = async (t) => (await pool.query(`SELECT COUNT(*)::int AS c FROM ${t}`)).rows[0].c;
  const sqliteExists = fs.existsSync(DB_PATH);

  const histSource = (sqliteReader, file, label) => {
    if (sqliteExists) {
      try {
        const map = sqliteReader();
        if (Object.keys(map).length) return { map, src: `logs.db (${label})` };
      } catch { /* fall through to JSON */ }
    }
    if (fs.existsSync(file)) return { map: loadJson(file), src: file.split(/[\\/]/).pop() };
    return null;
  };

  if ((await count('mother_calls')) === 0) {
    const source = histSource(sqliteCallsMap, CALLS_FILE, 'call_tracking');
    if (source) {
      let n = 0;
      for (const [uid, entries] of Object.entries(source.map)) {
        for (const e of entries || []) {
          await pool.query('INSERT INTO mother_calls (mother_key, entry) VALUES ($1, $2)', [uidToKey(uid), e]);
          n += 1;
        }
      }
      if (n) console.log(`[STORE] Migrated ${n} call entries from ${source.src}`);
    }
  }
  if ((await count('mother_followups')) === 0) {
    const source = histSource(sqliteFollowupsMap, FOLLOWUP_FILE, 'followup_tracking');
    if (source) {
      let n = 0;
      for (const [uid, entries] of Object.entries(source.map)) {
        for (const e of entries || []) {
          await pool.query('INSERT INTO mother_followups (mother_key, entry) VALUES ($1, $2)', [uidToKey(uid), e]);
          n += 1;
        }
      }
      if (n) console.log(`[STORE] Migrated ${n} follow-up entries from ${source.src}`);
    }
  }
  if ((await count('patient_overrides')) === 0) {
    const source = histSource(sqliteOverridesMap, OVERRIDES_FILE, 'patient_overrides');
    if (source) {
      let n = 0;
      for (const [uid, data] of Object.entries(source.map)) {
        await pool.query(
          `INSERT INTO patient_overrides (mother_key, data) VALUES ($1, $2)
           ON CONFLICT (mother_key) DO NOTHING`,
          [uidToKey(uid), data],
        );
        n += 1;
      }
      if (n) console.log(`[STORE] Migrated ${n} patient overrides from ${source.src}`);
    }
  }
  if (sqliteExists && (await count('call_logs')) === 0) {
    try {
      initDb();
      const rows = getDb().prepare('SELECT * FROM call_logs ORDER BY id').all();
      for (const r of rows) {
        await pool.query(
          `INSERT INTO call_logs (mother_id, mother_key, mother_name, phc, hrt_user, call_date, call_time, outcome, notes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [r.mother_id, r.mother_key || uidToKey(r.mother_id), r.mother_name, r.phc, r.hrt_user, r.call_date, r.call_time, r.outcome, r.notes],
        );
      }
      if (rows.length) console.log(`[STORE] Migrated ${rows.length} call logs from logs.db`);
      const su = getDb().prepare('SELECT * FROM status_updates ORDER BY id').all();
      for (const r of su) {
        await pool.query(
          `INSERT INTO status_updates (mother_id, mother_key, mother_name, phc, hrt_user, new_status, notes, submitted_at, approved_by, approved_at, is_approved, rejection_reason)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [r.mother_id, r.mother_key || uidToKey(r.mother_id), r.mother_name, r.phc, r.hrt_user, r.new_status, r.notes, r.submitted_at, r.approved_by, r.approved_at, r.is_approved, r.rejection_reason],
        );
      }
      if (su.length) console.log(`[STORE] Migrated ${su.length} status updates from logs.db`);
    } catch (e) {
      console.log(`[STORE] SQLite migration skipped: ${e.message}`);
    }
  }
}

export async function initStore() {
  if (!usingPostgres) {
    initDb();
    const migrated = migrateJsonStores();
    if (migrated.calls || migrated.followups || migrated.overrides) {
      console.log(`[STORE] Migrated legacy JSON — calls: ${migrated.calls}, follow-ups: ${migrated.followups}, overrides: ${migrated.overrides}`);
    }
    console.log('[STORE] Local mode — SQLite logs.db (set DATABASE_URL for PostgreSQL)');
    return;
  }

  const { default: pg } = await import('pg');
  // Render's *internal* connection string has a bare hostname (no dots) and
  // its private network speaks plain TCP — asking for SSL there stalls the
  // connection instead of erroring. Only external hosts get SSL.
  let hostname = '';
  try { hostname = new URL(DATABASE_URL).hostname; } catch { /* keep '' */ }
  const plainTcp = !hostname.includes('.') || /^(localhost|127\.0\.0\.1)$/.test(hostname);
  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      pool = new pg.Pool({
        connectionString: DATABASE_URL,
        ssl: plainTcp ? undefined : {
          rejectUnauthorized: true,
          ...(process.env.DATABASE_CA_CERT ? { ca: process.env.DATABASE_CA_CERT } : {}),
        },
        max: 5,
        // Without this a dead/misconfigured host hangs the connect forever,
        // which blocks boot before app.listen and fails the whole deploy.
        connectionTimeoutMillis: 10000,
      });
      await pool.query('SELECT 1');
      break;
    } catch (e) {
      console.log(`[STORE] PostgreSQL connect attempt ${attempt}/${maxAttempts} failed: ${e.message}`);
      try { await pool?.end(); } catch { /* ignore */ }
      pool = null;
      if (attempt === maxAttempts) {
        console.log('[STORE] FATAL: DATABASE_URL is set but PostgreSQL is unreachable — exiting so the platform restarts us.');
        process.exit(1);
      }
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }

  await pool.query(SCHEMA);
  await seedPgUsers();
  await migrateLegacy();
  await loadMirrors();
  const nCalls = Object.values(mem.calls).reduce((s, a) => s + a.length, 0);
  const nFu = Object.values(mem.followups).reduce((s, a) => s + a.length, 0);
  console.log(`[STORE] PostgreSQL ready — ${nCalls} calls, ${nFu} follow-ups, ${Object.keys(mem.overrides).length} overrides loaded`);
}
