/** Runs the real server against invented patients in a temporary folder. */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 18000 + (process.pid % 2000);
export const ORIGIN = `http://127.0.0.1:${PORT}`;
export const WEBHOOK_SECRET = 'test-only-webhook-value';
const PASSWORD = 'test-only-password';
const USERS = ['CHO', 'DMCHO', 'HRT1', 'HRT2', 'HRT3', 'HRT6'];

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccmc-test-'));
const env = {
  ...process.env, DATA_DIR: dataDir, PORT: String(PORT), HOST: '127.0.0.1', EXCEL_URL: '', WEBHOOK_SECRET,
  DATABASE_URL: process.env.TEST_DATABASE_URL || '',
};
let server;

const pad = (n) => String(n).padStart(2, '0');
/** DD-MM-YYYY in India, `offset` days from today. */
export function dmy(offset) {
  const d = new Date(Date.now() + 5.5 * 3600e3 + offset * 864e5);
  return `${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`;
}

const HEADER = ['S.NO', 'RCH ID', 'MOTHER NAME', 'ADDRESS', 'CELL NO', 'HUSBAND NAME', 'GRAVIDA', 'LMP', 'EDD', 'WEEKS', 'HIGH RISK', 'HB', 'BP', 'DELIVERY OUTCOME'];
const row = (n, rch, name, edd, risk = '', hb = '11', outcome = '') => [
  n, rch, `Testmother ${name}`, 'Invented address', `900000000${n}`, 'Testhusband', '1', '', edd, '30', risk, hb, '120/80', outcome,
];

export function sampleSheets() {
  return {
    CTM: [
      row(1, '999000000001', 'Alpha', dmy(3), 'PIH/', '6.5'),
      row(2, '', 'Bravo', dmy(0), 'GDM'),
      row(3, '999000000002', 'Delta', dmy(-10)),
      row(4, '999000000003', 'Echo', dmy(-20), '', '11', 'NVD'),
    ],
    VILANKURICHI: [row(5, '999000000005', 'Golf', dmy(5), 'Heart disease')],
    RATHINAPURI: [row(6, '999000000006', 'Hotel', dmy(90))],
    KURUCHI: [row(7, '999000000007', 'India', dmy(100))],
    GANAPATHY: [row(8, '999000000008', 'Juliet', dmy(120))],
  };
}

export function writeWorkbook(sheets = sampleSheets()) {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([HEADER, ...rows]), name);
  }
  fs.writeFileSync(path.join(dataDir, 'data.xlsx'), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

export async function startServer() {
  writeWorkbook();
  for (const user of USERS) {
    const r = spawnSync(process.execPath, ['scripts/set-password.js', user], { cwd: BACKEND, env, input: `${PASSWORD}\n`, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`Could not set the test password: ${r.stdout}${r.stderr}`);
  }
  let log = '';
  server = spawn(process.execPath, ['server.js'], { cwd: BACKEND, env });
  server.stdout.on('data', (d) => { log += d; });
  server.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100; i++) {
    if (/Serving {3}: [1-9]/.test(log)) return;
    if (server.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Test server did not start:\n${log}`);
}

export async function stopServer() {
  if (server && server.exitCode === null) {
    const closed = new Promise((r) => server.once('exit', r));
    server.kill();
    await closed;
  }
  fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

export async function request(method, apiPath, { cookie, json, text } = {}) {
  const r = await fetch(`${ORIGIN}/api${apiPath}`, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(json !== undefined || text !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: text ?? (json === undefined ? undefined : JSON.stringify(json)),
  });
  return { status: r.status, headers: r.headers, body: await r.json().catch(() => null) };
}

export async function login(username, { raw = false } = {}) {
  const r = await request('POST', '/login', { json: { username, password: PASSWORD } });
  if (r.status !== 200) throw new Error(`Test sign-in failed for ${username}: ${r.status}`);
  return raw ? r : r.headers.get('set-cookie').split(';')[0];
}
