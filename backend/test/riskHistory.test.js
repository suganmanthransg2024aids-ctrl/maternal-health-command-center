import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccmc-risk-'));
Object.assign(process.env, { DATA_DIR: dataDir, EXCEL_URL: '', DATABASE_URL: process.env.TEST_DATABASE_URL || '' });
const store = await import('../src/store.js');
const { getDb } = await import('../src/activityDb.js');
const risk = await import('../src/postnatalRisk.js');

before(async () => {
  await store.initStore();
  await risk.initPostnatalRisk();
});
after(async () => {
  if (store.usingPostgres) await store.closeStore();
  else getDb().close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

const mother = (n, text, extra = {}) => ({
  uid: `CTM_${n}`, rch_id: String(999000000000 + n), high_risk_raw: text, risk_category: 'High', ...extra,
});

test('a risk is kept after the spreadsheet clears it', async () => {
  assert.equal(await risk.recordRiskChanges([mother(1, 'PIH'), mother(2, '')]), 1);
  assert.equal(await risk.recordRiskChanges([mother(1, ' pih '), mother(2, 'NIL')]), 0, 'spacing and capitals are not a change');
  assert.equal(await risk.recordRiskChanges([mother(1, ''), mother(2, '')]), 1);
  assert.equal(risk.lastRiskFor('RCH_999000000001').risk_text, 'PIH');
  const { risks } = await risk.riskTimeline('RCH_999000000001');
  assert.deepEqual(risks.map((r) => r.risk_text), ['', 'PIH']);
});

test('nothing is stored for a mother without an RCH ID', async () => {
  assert.equal(await risk.recordRiskChanges([mother(3, 'GDM', { rch_id: '' })]), 0);
});

test('two rows with one RCH ID do not count as a change on every run', async () => {
  const rows = [mother(4, 'GDM'), mother(4, 'PIH')];
  assert.equal(await risk.recordRiskChanges(rows), 1);
  assert.equal(await risk.recordRiskChanges([...rows].reverse()), 0);
});

test('a spreadsheet fault that blanks every risk is ignored', async () => {
  const many = Array.from({ length: 150 }, (_, i) => mother(100 + i, 'GDM'));
  assert.equal(await risk.recordRiskChanges(many), 150);
  assert.equal(await risk.recordRiskChanges(many.map((m) => ({ ...m, high_risk_raw: '' }))), 0);
  assert.equal(risk.lastRiskFor('RCH_999000000100').risk_text, 'GDM');
});

test('statuses and history are loaded again after a restart', async () => {
  await risk.setRiskStatus({ key: 'RCH_999000000001', status: 'Referred', reason: 'Sent to CMCH', risk: 'PIH', user: 'HRT1', needsApproval: false });
  await risk.initPostnatalRisk();
  assert.equal(risk.statusFor('RCH_999000000001').current.status, 'Referred');
  assert.equal(risk.lastRiskFor('RCH_999000000001').risk_text, 'PIH');
});
