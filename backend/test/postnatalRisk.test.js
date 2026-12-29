import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { dmy, login, request, startServer, stopServer } from './server.js';

let officer;
let hrt1;
let hrt6;
let echo;
const get = async (path, cookie = officer) => (await request('GET', path, { cookie })).body;
const post = (path, json, cookie = officer) => request('POST', path, { cookie, json });
const echoRow = async () => (await get('/postnatal-risk?group=active')).records.find((r) => r.uid === echo);

before(async () => {
  await startServer();
  officer = await login('CHO');
  hrt1 = await login('HRT1');
  hrt6 = await login('HRT6');
  const { patients } = await get('/patients?per_page=500');
  echo = patients.find((p) => p.mother_name === 'Testmother Echo').uid;
});
after(stopServer);

test('a delivered mother without any risk is not listed, and one with a risk is', async () => {
  assert.equal(await echoRow(), undefined);
  await request('PATCH', `/patients/${echo}`, { cookie: officer, json: { updates: { high_risk_raw: 'PIH' } } });
  const row = await echoRow();
  assert.deepEqual([row.risk, row.status, row.days_since_delivery, row.can_review], ['PIH', 'Not reviewed', 20, true]);
  await post(`/patients/${echo}/delivery`, { delivery_date: dmy(-3) });
  assert.deepEqual([(await echoRow()).delivery_date, (await echoRow()).days_since_delivery], [dmy(-3).split('-').reverse().join('-'), 3]);
  assert.deepEqual((await get('/postnatal-risk')).groups, { active: 1, later: 0, unknown: 0 });
});

test('the feature follows the same access rules as the rest of the app', async () => {
  assert.equal((await request('GET', '/postnatal-risk')).status, 401);
  assert.equal((await get('/postnatal-risk', hrt6)).total, 0);
  assert.equal((await post(`/patients/${echo}/risk-status`, { status: 'Referred', reason: 'Sent to CMCH' }, hrt6)).status, 404);
  assert.equal((await request('GET', `/patients/${echo}/risk-history`, { cookie: hrt6 })).status, 404);
  assert.equal((await request('GET', '/postnatal-risk/requests', { cookie: hrt1 })).status, 403);
  assert.equal((await post('/postnatal-risk/requests/1/approve', {}, hrt1)).status, 403);
});

test('a status needs a known value, a reason and a delivery', async () => {
  const send = (uid, json) => post(`/patients/${uid}/risk-status`, json);
  assert.equal((await send(echo, { status: 'Fine', reason: 'Because' })).status, 400);
  assert.equal((await send(echo, { status: 'Recovered', reason: ' ' })).status, 400);
  const { patients } = await get('/patients?per_page=500');
  const alpha = patients.find((p) => p.mother_name === 'Testmother Alpha').uid;
  assert.equal((await send(alpha, { status: 'Recovered', reason: 'Not delivered yet' })).status, 400);
});

test('a team can record "Still at risk", but "Recovered" waits for an officer', async () => {
  const before_ = await get('/stats');
  assert.equal((await post(`/patients/${echo}/risk-status`, { status: 'Still at risk', reason: 'BP 150/100' }, hrt1)).body.waiting_for_approval, false);
  assert.equal((await echoRow()).status, 'Still at risk');

  assert.equal((await post(`/patients/${echo}/risk-status`, { status: 'Recovered', reason: 'BP normal twice' }, hrt1)).body.waiting_for_approval, true);
  let row = await echoRow();
  assert.deepEqual([row.status, row.waiting_for_approval], ['Still at risk', true]);
  assert.equal((await post(`/patients/${echo}/risk-status`, { status: 'Referred', reason: 'Second change' }, hrt1)).status, 409);

  const [first] = await get('/postnatal-risk/requests');
  assert.equal((await post(`/postnatal-risk/requests/${first.id}/reject`, {})).status, 400);
  assert.equal((await post(`/postnatal-risk/requests/${first.id}/reject`, { note: 'Check once more' })).status, 200);
  assert.equal((await echoRow()).status, 'Still at risk');

  await post(`/patients/${echo}/risk-status`, { status: 'Recovered', reason: 'Normal at third visit' }, hrt1);
  const [second] = await get('/postnatal-risk/requests');
  assert.equal((await post(`/postnatal-risk/requests/${second.id}/approve`, {})).status, 200);
  assert.equal((await post(`/postnatal-risk/requests/${second.id}/reject`, { note: 'Too late' })).status, 409);
  row = await echoRow();
  assert.deepEqual([row.status, row.waiting_for_approval, row.status_by], ['Recovered', false, 'HRT1']);

  const { statuses } = await get(`/patients/${echo}/risk-history`);
  assert.deepEqual(statuses.map((s) => [s.status, s.decision]), [['Recovered', 1], ['Recovered', -1], ['Still at risk', 1]]);
  assert.deepEqual(await get('/stats'), before_, 'existing counts must not change');
});

test('a new risk after recovery is pointed out', async () => {
  assert.equal((await echoRow()).risk_changed_since, false);
  await request('PATCH', `/patients/${echo}`, { cookie: officer, json: { updates: { high_risk_raw: 'PIH, GDM' } } });
  assert.equal((await echoRow()).risk_changed_since, true);
});
