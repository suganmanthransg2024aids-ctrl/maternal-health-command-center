import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccmc-dates-'));
Object.assign(process.env, { DATA_DIR: dataDir, EXCEL_URL: '', DATABASE_URL: '' });
const { cache, buildRecordsFromSheet, getData } = await import('../src/excelLoader.js');
const { timeStr, todayStr } = await import('../src/clock.js');
const { getDb } = await import('../src/activityDb.js');

after(() => {
  getDb().close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('the date changes at midnight in India, not at midnight UTC', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-29T18:29:00Z') });
  assert.deepEqual([todayStr(), timeStr()], ['2026-12-29', '23:59']);
  t.mock.timers.setTime(Date.parse('2026-12-29T19:30:00Z'));
  assert.deepEqual([todayStr(), timeStr()], ['2026-12-30', '01:00']);
});

test('day counts move on even when the sheet has not changed', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-29T06:00:00Z') });
  cache.records = buildRecordsFromSheet('CTM', ['RCH ID', 'MOTHER NAME', 'EDD', 'DELIVERY OUTCOME'], [
    ['999000000001', 'Testmother Alpha', '31-12-2026', ''],
    ['999000000002', 'Testmother Bravo', '20-12-2026', '25.12.26/NVD'],
  ]);
  cache.ts = 'fixed';
  assert.deepEqual([getData()[0].days_to_edd, getData()[1].days_since_delivery], [2, 4]);
  t.mock.timers.setTime(Date.parse('2027-01-01T06:00:00Z'));
  assert.deepEqual([getData()[0].days_to_edd, getData()[1].days_since_delivery], [-1, 7]);
});
