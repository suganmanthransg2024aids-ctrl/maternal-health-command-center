import assert from 'node:assert/strict';
import net from 'node:net';
import { after, before, test } from 'node:test';
import { ORIGIN, WEBHOOK_SECRET, login, request, startServer, stopServer } from './server.js';

let officer;
let hrt1;
let hrt6;
let patients;
const uidOf = (name) => patients.find((p) => p.mother_name === `Testmother ${name}`).uid;

before(async () => {
  await startServer();
  officer = await login('CHO');
  hrt1 = await login('HRT1');
  hrt6 = await login('HRT6');
  patients = (await request('GET', '/patients?per_page=500', { cookie: officer })).body.patients;
});
after(stopServer);

test('nothing but health and sign-in answers without a session', async () => {
  const reads = ['/patients', '/stats', '/validation', '/phc-audit', '/approvals', '/webhook/logs',
    '/sync-status', '/daily-summary', '/me', '/drill-down?metric=total', '/calls?role=CHO', '/abortions',
    `/patients/${uidOf('Golf')}`, `/calls/history/${uidOf('Golf')}`];
  for (const path of reads) assert.equal((await request('GET', path)).status, 401, path);
  const writes = ['/refresh', '/sync-auto', '/upload-excel', '/calls/log', '/status/update',
    '/approvals/1/approve', `/calls/${uidOf('Golf')}`, `/followups/${uidOf('Golf')}`, `/patients/${uidOf('Golf')}/delivery`];
  for (const path of writes) assert.equal((await request('POST', path, { json: { role: 'CHO' } })).status, 401, path);
  assert.equal((await request('PATCH', `/patients/${uidOf('Golf')}`, { json: {} })).status, 401);
  assert.equal((await request('DELETE', `/patients/${uidOf('Golf')}/overrides`)).status, 401);
});

test('a team cannot widen its access by sending another role', async () => {
  const own = (await request('GET', '/patients', { cookie: hrt6 })).body.total;
  assert.equal(own, 1);
  for (const role of ['CHO', 'DMCHO', 'HRT1']) {
    assert.equal((await request('GET', `/patients?role=${role}`, { cookie: hrt6 })).body.total, own);
  }
});

test('a team cannot read or change another team\'s patient', async () => {
  const uid = uidOf('Golf');
  assert.equal((await request('GET', `/patients/${uid}`, { cookie: hrt6 })).status, 200);
  assert.equal((await request('GET', `/patients/${uid}`, { cookie: hrt1 })).status, 404);
  assert.equal((await request('PATCH', `/patients/${uid}`, { cookie: hrt1, json: { updates: { hb: '9' } } })).status, 404);
  assert.equal((await request('DELETE', `/patients/${uid}/overrides`, { cookie: hrt1 })).status, 404);
  for (const path of [`/calls/${uid}`, `/followups/${uid}`, `/patients/${uid}/delivery`, `/patients/${uid}/abortion`]) {
    assert.equal((await request('POST', path, { cookie: hrt1, json: {} })).status, 404, path);
  }
  assert.equal((await request('POST', '/calls/log', { cookie: hrt1, json: { mother_id: uid, outcome: 'busy' } })).status, 404);
});

test('officer actions are refused to teams', async () => {
  for (const path of ['/approvals', '/webhook/logs', '/daily-summary', '/executive-analytics', '/phc-audit']) {
    assert.equal((await request('GET', path, { cookie: hrt1 })).status, 403, path);
  }
  for (const path of ['/approvals/1/approve', '/approvals/1/reject', '/sync-auto', '/upload-excel']) {
    assert.equal((await request('POST', path, { cookie: hrt1, json: { role: 'CHO', enabled: true } })).status, 403, path);
  }
});

test('changes are recorded under the signed-in user, not a name from the browser', async () => {
  const r = await request('PATCH', `/patients/${uidOf('Alpha')}`, {
    cookie: hrt1, json: { updates: { hb: '8.5' }, updated_by: 'DMCHO' },
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.patient.last_edited_by, 'HRT1');
});

test('signing out ends the session on the server', async () => {
  const cookie = await login('HRT2');
  assert.equal((await request('GET', '/me', { cookie })).status, 200);
  await request('POST', '/logout', { cookie });
  assert.equal((await request('GET', '/me', { cookie })).status, 401);
});

test('the session cookie is protected and the reply has no password', async () => {
  const r = await login('HRT3', { raw: true });
  const cookie = r.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.ok(!('password' in r.body));
});

test('repeated wrong passwords are blocked', async () => {
  const statuses = [];
  for (let i = 0; i < 12; i++) {
    statuses.push((await request('POST', '/login', { json: { username: 'HRT8', password: `wrong-${i}` } })).status);
  }
  assert.equal(statuses[0], 401);
  assert.equal(statuses.at(-1), 429);
});

test('files outside the website folder are never served', async () => {
  const { port, hostname } = new URL(ORIGIN);
  const raw = (path) => new Promise((resolve) => {
    let data = '';
    const c = net.connect(Number(port), hostname, () => c.write(`GET ${path} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`));
    c.on('data', (d) => { data += d; });
    c.on('close', () => resolve(data));
  });
  for (const path of ['/../../backend/package.json', '/../../backend/src/constants.js', '/..%2f..%2fbackend/package.json', '/..\\..\\backend\\package.json']) {
    const reply = await raw(path);
    assert.ok(!reply.includes('ccmc-maternal-backend') && !reply.includes('PHC_MAP'), path);
  }
});

test('a call for an unknown or reserved id is refused and the app keeps working', async () => {
  for (const uid of ['__proto__', 'constructor', 'NO_SUCH_MOTHER']) {
    assert.equal((await request('POST', `/calls/${uid}`, { cookie: officer, json: {} })).status, 404);
    assert.equal((await request('POST', `/followups/${uid}`, { cookie: officer, json: {} })).status, 404);
  }
  assert.equal((await request('GET', '/stats', { cookie: officer })).status, 200);
});

test('the webhook needs the configured secret', async () => {
  const row = { sheetName: 'CTM', headers: ['RCH ID', 'MOTHER NAME', 'EDD'], rowData: ['999000000077', 'Testmother Hook', '01-01-2030'] };
  assert.equal((await request('POST', '/webhook/sheets', { json: { ...row, secret: 'wrong' } })).status, 401);
  assert.equal((await request('POST', '/webhook/sheets', { json: row })).status, 401);
  assert.equal((await request('POST', '/webhook/sheets', { json: { ...row, secret: WEBHOOK_SECRET } })).status, 200);
});

test('bad input is a 400, not a server error', async () => {
  assert.equal((await request('GET', '/patients?phc[]=a', { cookie: officer })).status, 400);
  assert.equal((await request('POST', '/login', { text: '{bad json' })).status, 400);
  assert.equal((await request('POST', '/approvals/abc/approve', { cookie: officer, json: {} })).status, 404);
  assert.equal((await request('GET', '/patients?page=-1', { cookie: officer })).body.page, 1);
});

test('security headers are present and other sites are not allowed in', async () => {
  const r = await fetch(`${ORIGIN}/`);
  assert.ok(r.headers.get('content-security-policy'));
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('x-powered-by'), null);
  assert.equal(r.headers.get('access-control-allow-origin'), null);
});

test('the sheet link is not exposed', async () => {
  assert.ok(!('excel_url' in (await request('GET', '/sync-status', { cookie: officer })).body));
});
