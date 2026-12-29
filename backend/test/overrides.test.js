import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccmc-overrides-'));
Object.assign(process.env, { DATA_DIR: dataDir, EXCEL_URL: '', DATABASE_URL: process.env.TEST_DATABASE_URL || '' });
const store = await import('../src/store.js');
const { getDb } = await import('../src/activityDb.js');
await store.initStore();

after(async () => {
  if (store.usingPostgres) await store.closeStore();
  else getDb().close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

const mother = { uid: 'CTM_5_999000000005', rch_id: '999000000005' };

test('an edit saved under an older key is carried over and can be removed', async () => {
  await store.putOverride('CTM_5', { fields: { hb: '8' } }, 'HRT1');
  const [key, ...older] = store.overrideKeys(mother);
  assert.deepEqual([key, ...older], ['RCH_999000000005', 'CTM_5_999000000005', 'CTM_5']);

  const entry = { ...store.overrideFor(store.getOverridesMap(), mother) };
  entry.fields = { ...entry.fields, bp: '120/80' };
  await store.putOverride(key, entry, 'HRT1', older);
  assert.deepEqual(store.overrideFor(store.getOverridesMap(), mother).fields, { hb: '8', bp: '120/80' });
  assert.equal(store.getOverridesMap().CTM_5, undefined);

  assert.equal(await store.removeOverride('CHO', ...store.overrideKeys(mother)), true);
  assert.equal(store.overrideFor(store.getOverridesMap(), mother), undefined);
});
