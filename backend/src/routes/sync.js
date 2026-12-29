import { Router } from 'express';
import fs from 'fs';
import multer from 'multer';
import XLSX from 'xlsx';
import { EXCEL_PATH, EXCEL_URL, AUTO_SYNC_INTERVAL, CLOUD_SYNC_INTERVAL } from '../config.js';
import { cache, syncState, loadExcel, loadExcelAsync, downloadExcel, replaceFile, ensureFreshest, processWebhookUpdate } from '../excelLoader.js';
import { setSettingValue, addWebhookLog, getWebhookLogs } from '../store.js';
import { asyncRoute } from '../helpers.js';
import { requireOfficer, safeEqual } from '../auth.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 1, fields: 5 },
});

router.post('/refresh', (req, res) => {
  if (syncState.syncing) {
    return res.json({ success: true, message: "Sync already in progress" });
  }
  syncState.syncing = true;
  
  // Fire and forget the background worker so the HTTP request doesn't timeout after 30s
  (async () => {
    try {
      let downloaded = false;
      if (EXCEL_URL) {
        console.log('[REFRESH] Force-downloading from Google Sheets…');
        downloaded = await downloadExcel();
        console.log(`[REFRESH] Download ${downloaded ? 'changed' : 'no change'}`);
      }
      await loadExcelAsync();
      await ensureFreshest();
      syncState.lastSyncTime = new Date().toISOString();
      syncState.syncCount += 1;
      syncState.lastMtime = fs.existsSync(EXCEL_PATH) ? fs.statSync(EXCEL_PATH).mtimeMs : null;
    } catch (e) {
      console.error(`[REFRESH] Background sync failed: ${e.message}`);
    } finally {
      syncState.syncing = false;
    }
  })();

  res.json({
    success: true,
    message: "Background sync started",
    ts: cache.ts,
    source: EXCEL_URL ? 'google_sheets' : 'local_file',
  });
});

router.post('/upload-excel', requireOfficer, upload.single('file'), asyncRoute(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file provided' });
  }
  const filename = req.file.originalname || '';
  if (!(filename.endsWith('.xlsx') || filename.endsWith('.xls'))) {
    return res.status(400).json({ error: 'Only Excel files (.xlsx / .xls) are accepted' });
  }

  if (syncState.syncing) {
    return res.status(409).json({ error: 'The spreadsheet is being updated. Try again in a minute.' });
  }
  syncState.syncing = true;
  try {
    await replaceWorkbook(req, res);
  } finally {
    syncState.syncing = false;
  }
}));

async function replaceWorkbook(req, res) {
  const tmp = `${EXCEL_PATH}.upload_tmp`;
  let sheetCount = 0;
  try {
    fs.writeFileSync(tmp, req.file.buffer);
    // bookSheets: names only — a full parse here plus the reload below can
    // exceed the memory of small cloud instances.
    const wb = XLSX.readFile(tmp, { bookSheets: true });
    sheetCount = wb.SheetNames.length;
    if (sheetCount < 5) {
      fs.unlinkSync(tmp);
      return res.status(400).json({ error: 'File appears invalid — fewer than 5 sheets found' });
    }
    await replaceFile(tmp, EXCEL_PATH);
  } catch (e) {
    if (fs.existsSync(tmp)) try { fs.unlinkSync(tmp); } catch { /* tmp may be locked too */ }
    if (['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) {
      return res.status(500).json({
        error: 'Upload failed: the Excel data file is locked by another program. '
          + 'Close it in Microsoft Excel (or pause OneDrive sync) and try again.',
      });
    }
    return res.status(500).json({ error: `Upload failed: ${e.message}` });
  }

  try {
    await loadExcelAsync();
    await ensureFreshest({ forceStore: true });
    syncState.lastSyncTime = new Date().toISOString();
    syncState.syncCount += 1;
    syncState.lastMtime = fs.existsSync(EXCEL_PATH) ? fs.statSync(EXCEL_PATH).mtimeMs : null;
  } catch (e) {
    return res.status(500).json({ error: `Sync failed: ${e.message}` });
  }

  const records = cache.records ? cache.records.length : 0;
  res.json({
    success: true,
    records,
    sheets: sheetCount,
    ts: cache.ts,
    message: `Data updated — ${records.toLocaleString()} mother records loaded from ${sheetCount} PHC sheets.${EXCEL_URL && syncState.autoEnabled ? ' The Google Sheet replaces this file at the next automatic update.' : ''}`,
  });
}

/** Switch between automatic (every 60s) and manual-only spreadsheet sync.
 *  Admin only. The choice is stored in the DB so it survives restarts. */
router.post('/sync-auto', requireOfficer, asyncRoute(async (req, res) => {
  const b = req.body || {};
  const { role } = req.user;
  if (typeof b.enabled !== 'boolean') {
    return res.status(400).json({ error: '"enabled" must be true or false' });
  }
  syncState.autoEnabled = b.enabled;
  await setSettingValue('auto_sync_enabled', b.enabled ? '1' : '0', role);
  console.log(`[SYNC] ${role} set sync mode: ${b.enabled ? 'AUTO (interval)' : 'MANUAL only'}`);
  res.json({ success: true, auto_enabled: syncState.autoEnabled });
}));

/** Returns real-time sync state for the frontend auto-refresh polling. */
router.get('/sync-status', (req, res) => {
  res.json({
    last_sync_time: syncState.lastSyncTime || cache.ts,
    syncing: syncState.syncing,
    sync_count: syncState.syncCount,
    auto_enabled: syncState.autoEnabled,
    interval_sec: EXCEL_URL ? CLOUD_SYNC_INTERVAL : AUTO_SYNC_INTERVAL,
    records: cache.records ? cache.records.length : 0,
    excel_modified: syncState.lastMtime,
    using_stored_sheet: Boolean(syncState.usingStoredSheet),
  });
});

/** Webhook endpoint for Google Sheets Apps Script */
export const webhookRouter = Router();

webhookRouter.post('/webhook/sheets', asyncRoute(async (req, res) => {
  const { secret, sheetName, headers, rowData } = req.body || {};
  
  const expectedSecret = process.env.WEBHOOK_SECRET;
  if (!expectedSecret) {
    return res.status(503).json({ error: 'Webhook is not configured' });
  }
  if (!safeEqual(secret, expectedSecret)) {
    addWebhookLog({ sheetName, action: 'unauthorized', status: 401, error: 'Invalid webhook secret' });
    return res.status(401).json({ error: 'Unauthorized webhook request' });
  }

  if (!sheetName || !headers || !rowData || !Array.isArray(headers) || !Array.isArray(rowData)) {
    addWebhookLog({ sheetName, action: 'invalid', status: 400, error: 'Invalid payload format' });
    return res.status(400).json({ error: 'Invalid payload format' });
  }

  try {
    const result = await processWebhookUpdate(sheetName, headers, rowData);
    if (!result || !result.record) {
      addWebhookLog({ sheetName, action: 'invalid', status: 400, error: 'Failed to build record from payload' });
      return res.status(400).json({ error: 'Failed to build record from payload' });
    }
    const { record: newRecord, action } = result;
    addWebhookLog({
      sheetName,
      action,
      uid: newRecord.uid,
      rchId: newRecord.rch_id,
      motherName: newRecord.mother_name,
      status: 200,
    });
    res.json({ success: true, action, uid: newRecord.uid, message: `Record ${action === 'insert' ? 'inserted' : 'updated'} successfully via webhook` });
  } catch (e) {
    console.error(`[WEBHOOK] Error processing update:`, e);
    addWebhookLog({ sheetName, action: 'error', status: 500, error: e.message });
    res.status(500).json({ error: 'Internal server error processing webhook' });
  }
}));

/** Inspect recent Google Sheets webhook activity (admin / debugging). */
router.get('/webhook/logs', requireOfficer, asyncRoute(async (req, res) => {
  const logs = await getWebhookLogs(req.query.limit);
  res.json({ count: logs.length, logs });
}));

export default router;
