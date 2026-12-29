import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { dmy, login, ORIGIN, request, startServer, stopServer } from './server.js';

let cookie;
let hrt1;
const get = async (path, as = cookie) => (await request('GET', path, { cookie: as })).body;
const post = (path, json, as = cookie) => request('POST', path, { cookie: as, json });
const find = async (name) => (await get('/patients?per_page=500')).patients.find((p) => p.mother_name === `Testmother ${name}`);

before(async () => {
  await startServer();
  cookie = await login('CHO');
  hrt1 = await login('HRT1');
});
after(stopServer);

test('dashboard counts match the lists behind them', async () => {
  const stats = await get('/stats');
  const list = async (metric) => (await get(`/drill-down?metric=${metric}`)).total;
  assert.equal(stats.overdue_edd, 1);
  assert.equal(await list('overdue_edd'), stats.overdue_edd);
  assert.equal(await list('due_7_days'), stats.due_7_days);
  assert.equal(await list('due_30_days'), stats.due_30_days);
  assert.equal((await request('GET', '/drill-down?metric=nonsense', { cookie })).status, 400);
});

test('due today finds DD-MM-YYYY dates and shows the phone number', async () => {
  const tasks = await get('/tasks/today', hrt1);
  assert.deepEqual(tasks.map((t) => [t.name, t.phone]), [['Testmother Bravo', '9000000002']]);
});

test('the address column is imported', async () => {
  assert.equal((await find('Alpha')).address, 'Invented address');
});

test('five failed calls raise the unreachable alert for a mother with an RCH ID', async () => {
  const { uid } = await find('Alpha');
  for (let i = 0; i < 5; i++) await post(`/calls/${uid}`, { status: 'No Response' });
  const alerts = await get('/alerts');
  assert.deepEqual(alerts.nc_5x_mothers.map((m) => m.uid), [uid]);
});

test('two people saving different fields at once both keep their change', async () => {
  const { uid } = await find('Delta');
  const save = (updates) => request('PATCH', `/patients/${uid}`, { cookie, json: { updates } });
  await Promise.all([save({ hb: '9.1' }), save({ bp: '150/100' }), save({ weight: '61' })]);
  const p = await get(`/patients/${uid}`);
  assert.deepEqual([p.hb, p.bp, p.weight], ['9.1', '150/100', '61']);
});

test('impossible values are refused', async () => {
  const { uid } = await find('Hotel');
  for (const updates of [{ hb: 'banana' }, { hb: '110' }, { cell_no: '12' }, { edd: '45-13-2026' }]) {
    assert.equal((await request('PATCH', `/patients/${uid}`, { cookie, json: { updates } })).status, 400, JSON.stringify(updates));
  }
  assert.equal((await post(`/patients/${uid}/delivery`, { delivered: 'false' })).status, 400);
  assert.equal((await post(`/patients/${uid}/delivery`, { delivery_date: '01-01-1990' })).status, 400);
  assert.equal((await post(`/patients/${uid}/delivery`, { delivery_date: dmy(1) })).status, 400);
  assert.equal((await find('Hotel')).is_delivered, false);
});

test('a delivery can be recorded for today and undone', async () => {
  const { uid } = await find('India');
  const r = await post(`/patients/${uid}/delivery`, { delivery_date: dmy(0) });
  assert.equal(r.body.patient.is_delivered, true);
  assert.equal(r.body.patient.days_since_delivery, 0);
  assert.equal((await post(`/patients/${uid}/delivery`, { delivered: false })).body.patient.is_delivered, false);
});

test('a request can be decided once, and only if it exists', async () => {
  const { uid } = await find('Alpha');
  const { id } = (await post('/status/update', { mother_id: uid, new_status: 'Referred' }, hrt1)).body;
  assert.equal((await post(`/approvals/${id}/approve`, {})).status, 200);
  assert.equal((await post(`/approvals/${id}/reject`, {})).status, 409);
  assert.equal((await post('/approvals/999999/approve', {})).status, 409);
});

test('officer analytics include due, overdue and delivered figures', async () => {
  const data = await get('/executive-analytics');
  assert.equal(data.overdue_edd, 1);
  assert.equal(data.due_7_days, 3);
  assert.equal(data.hrt_data.find((h) => h.hrt === 'HRT1').delivered, 1);
});

test('a save sent twice with the same key is recorded once', async () => {
  const { uid } = await find('Juliet');
  const send = (key) => fetch(`${ORIGIN}/api/calls/${uid}`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ status: 'Connected' }),
  }).then((r) => r.json());
  const same = await Promise.all([send('a'.repeat(32)), send('a'.repeat(32)), send('a'.repeat(32))]);
  assert.deepEqual(same.map((r) => r.total_calls), [1, 1, 1]);
  assert.equal((await send('b'.repeat(32))).total_calls, 2);
});

test('lists are paged and always give the full total', async () => {
  const first = await get('/calls?per_page=3&page=1');
  const last = await get('/calls?per_page=3&page=99');
  assert.equal(first.records.length, 3);
  assert.equal(first.total, 8);
  assert.equal(last.page, 3);
  assert.equal(last.records.length, 2);
  const drill = await get('/drill-down?metric=total&sort=days_to_edd&dir=desc&per_page=2');
  assert.deepEqual([drill.total, drill.mothers[0].mother_name], [8, 'Testmother Juliet']);
  assert.equal((await get('/drill-down?metric=total&search=golf')).total, 1);
});

test('delivery stages add up to every mother with a due date', async () => {
  const { counts } = await get('/deliveries');
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), 8);
  const stage = await get('/deliveries?stage=an_today');
  assert.deepEqual([stage.total, stage.mothers[0].mother_name], [1, 'Testmother Bravo']);
  assert.equal((await request('GET', '/deliveries?stage=toString', { cookie })).status, 400);
});

test('call times come from the server and unknown statuses are refused', async () => {
  const { uid } = await find('Hotel');
  const r = await post(`/calls/${uid}`, { status: 'Connected', date: '2020-01-01', time: '00:00' });
  assert.equal(r.body.entry.date, dmy(0).split('-').reverse().join('-'));
  assert.equal((await post(`/calls/${uid}`, { status: 'Invented' })).status, 400);
  assert.equal((await post(`/followups/${uid}`, { visit_date: '2099-01-01' })).status, 400);
  assert.equal((await post(`/followups/${uid}`, { visit_date: '2099-01-01', status: 'Scheduled' })).status, 200);
});
