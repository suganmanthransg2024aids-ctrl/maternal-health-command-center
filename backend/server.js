import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const logPath = path.join(process.env.DATA_DIR || __dirname, 'crash.log');

// Overwrite console.log and console.error to also write to a file
const origLog = console.log;
const origErr = console.error;
console.log = (...args) => {
  origLog(...args);
  try { fs.appendFileSync(logPath, `[LOG] ${args.join(' ')}\n`); } catch(e){}
};
console.error = (...args) => {
  origErr(...args);
  try { fs.appendFileSync(logPath, `[ERR] ${args.join(' ')}\n`); } catch(e){}
};

process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION:', err.stack || err);
  process.exit(1);
});
process.on('unhandledRejection', (reason) => {
  console.error('UNHANDLED REJECTION:', reason);
  process.exit(1);
});

import {
  PORT, HOST, EXCEL_URL, EXCEL_PATH, FRONTEND_DIST, DB_PATH, CLOUD_SYNC_INTERVAL,
} from './src/config.js';
import { loadExcel, loadExcelAsync, downloadExcel, startAutoSync, ensureFreshest, cache, syncState } from './src/excelLoader.js';
import { initStore, usingPostgres, getSettingValue, loadParsedSnapshot } from './src/store.js';
import { backupDb } from './src/activityDb.js';

import healthRouter from './src/routes/health.js';
import authRouter from './src/routes/auth.js';
import syncRouter, { webhookRouter } from './src/routes/sync.js';
import patientsRouter from './src/routes/patients.js';
import editsRouter from './src/routes/edits.js';
import alertsRouter from './src/routes/alerts.js';
import callsRouter from './src/routes/calls.js';
import activityRouter from './src/routes/activity.js';
import postnatalRiskRouter from './src/routes/postnatalRisk.js';
import { initPostnatalRisk, startRiskRecorder } from './src/postnatalRisk.js';
import { requireLogin } from './src/auth.js';
import { runOnce } from './src/idempotency.js';

const app = express();

// Number of proxies in front of the app, so limits and logs see the real visitor.
app.set('trust proxy', parseInt(process.env.TRUST_PROXY, 10) || (process.env.RENDER ? 1 : 0));

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:'],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: null,
    },
  },
}));
app.use(express.json({ limit: '100kb' }));
app.use(compression());

app.get('/health', (req, res) => res.status(200).send('OK'));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 3000, // accommodate polling and multi-client activity
  message: 'Too many requests, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

// Enable ETag conditional revalidation on all GET API endpoints
app.use('/api', (req, res, next) => {
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-cache');
  }
  next();
});

app.use('/api', (req, res, next) => {
  if (Object.values(req.query).some((v) => typeof v !== 'string')) {
    return res.status(400).json({ error: 'Invalid query' });
  }
  next();
});

app.use('/api', healthRouter);
app.use('/api', authRouter);
app.use('/api', webhookRouter);
app.use('/api', requireLogin); // everything below needs a signed-in user
app.use('/api', runOnce);
app.use('/api', syncRouter);
app.use('/api', patientsRouter);
app.use('/api', editsRouter);
app.use('/api', alertsRouter);
// activityRouter must be mounted before callsRouter: unlike Flask's routing
// (which always prefers a static rule like /calls/log over a dynamic
// /calls/<uid>), Express matches in registration order, so callsRouter's
// POST /calls/:uid would otherwise swallow POST /calls/log first.
app.use('/api', activityRouter);
app.use('/api', callsRouter);
app.use('/api', postnatalRiskRouter);

// ── Static React frontend ──────────────────────────────────────────────────
app.use(express.static(FRONTEND_DIST));
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Not found' });
  }
  res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
});

// Last: surface async route failures as JSON instead of crashing the process.
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : err.status || (err.name === 'MulterError' ? 400 : 500);
  if (status < 500) return res.status(status).json({ error: status === 413 ? 'Too large' : 'Invalid request' });
  console.error(`[API] ${req.method} ${req.path} failed:`, err);
  res.status(500).json({ error: 'Internal server error' });
});

async function main() {
  console.log('CCMC MATERNAL HEALTH TRACKER - Backend');

  // Durable HRT-update store must be ready before we accept requests.
  await initStore();
  console.log(`HRT store : ${usingPostgres ? 'PostgreSQL (persistent)' : `SQLite (${DB_PATH})`}`);
  if (!usingPostgres) {
    // Local SQLite is the only copy — snapshot it daily. In Postgres mode the
    // managed database has its own durability and the local disk is ephemeral.
    backupDb();
    setInterval(backupDb, 24 * 3600 * 1000);
  }
  // Optional: if its tables cannot be created, only this feature is unavailable.
  try {
    await initPostnatalRisk();
    startRiskRecorder();
  } catch (e) {
    console.error('[POSTNATAL RISK] Not available:', e.message);
  }
  syncState.autoEnabled = (await getSettingValue('auto_sync_enabled', '1')) === '1';

  // Bind port immediately so Render health checks pass without waiting for Excel
  app.listen(PORT, HOST, () => {
    console.log('Node backend ready on', PORT);
  });

  // Heavy lifting in the background
  const initData = async () => {
    if (usingPostgres) {
      const snap = await loadParsedSnapshot();
      if (snap && snap.length > 0) {
        cache.records = snap;
        cache.ts = new Date().toISOString();
        syncState.lastSyncTime = cache.ts;
        console.log(`[BOOT] Preloaded ${snap.length} records from Postgres fallback`);
      }
    }

    if (EXCEL_URL) {
      console.log(`Mode  : CLOUD — Google Sheets sync every ${CLOUD_SYNC_INTERVAL}s`);
        console.log(`Cache : ${EXCEL_PATH}`);
      console.log('Downloading initial data from Google Sheets…');
      await downloadExcel();
    } else {
      console.log('Mode  : LOCAL — mtime watch every 5s');
      console.log(`Excel : ${EXCEL_PATH}`);
    }
    console.log(`Dist  : ${FRONTEND_DIST}`);

    await loadExcelAsync();
    syncState.lastMtime = fs.existsSync(EXCEL_PATH) ? fs.statSync(EXCEL_PATH).mtimeMs : null;
    console.log(`Loaded ${cache.records ? cache.records.length : 0} records`);

    // Swap in the DB's best-known workbook if the boot download was stale.
    await ensureFreshest();
    console.log(`Serving   : ${cache.records ? cache.records.length : 0} records`);
    console.log(`Sync mode : ${syncState.autoEnabled ? 'AUTO' : 'MANUAL only'}`);
    console.log('Auto-sync : ON');
    console.log(`Open      : http://localhost:${PORT}`);
    
    startAutoSync();
  };

  initData().catch(e => console.error("Initial data load failed:", e));
}

main().catch((e) => {
  console.error('Startup failed:', e);
  process.exit(1);
});
