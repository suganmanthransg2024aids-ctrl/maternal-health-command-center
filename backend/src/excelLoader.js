import fs from 'fs';
import { Worker } from 'worker_threads';
import { fileURLToPath } from 'url';
import path from 'path';
import crypto from 'crypto';
import XLSX from 'xlsx';
import {
  EXCEL_PATH, EXCEL_URL, AUTO_SYNC_INTERVAL, CLOUD_SYNC_INTERVAL,
} from './config.js';

// SheetJS's ESM build doesn't auto-detect Node's fs module — wire it up explicitly
// (https://docs.sheetjs.com/docs/getting-started/installation/nodejs#esm)
XLSX.set_fs(fs);
import { SHEET_TO_PHC, PHC_MAP } from './constants.js';
import { saveSheetSnapshot, loadSheetSnapshot } from './activityDb.js';
import { usingPostgres, getWorkbookMeta, getWorkbookBytes, saveWorkbookBytes, saveParsedSnapshot } from './store.js';
import { parseRisk } from './riskEngine.js';
import { parseDate, daysToEdd, parseDeliveryDate, splitNameAddress, formatDDMMYYYY } from './parseUtils.js';
import { applyOverrides, overridesVersion } from './overrides.js';
import { todayStr } from './clock.js';

export const cache = { records: null, ts: null };

export const syncState = {
  lastMtime: null,
  lastSyncTime: null,
  syncing: false,
  syncCount: 0,
  autoEnabled: true,
  usingStoredSheet: false,
};

// Data-hash of a download the sheet guard rejected as stale — repeated
// downloads of the same stale copy are skipped instead of thrashing.
let knownStaleHash = null;

function getFileMtime() {
  try {
    return fs.statSync(EXCEL_PATH).mtimeMs;
  } catch {
    return null;
  }
}

function trimStr(v) {
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

/**
 * Convert a raw cell value (from sheet_to_json with raw:true) to the string
 * form pandas' dtype=str would produce. Using raw:true + this converter (instead
 * of SheetJS's raw:false display-formatting) avoids Excel's "General" number
 * format switching large IDs (e.g. RCH ID) into scientific notation.
 */
function cellToStr(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) {
    // SheetJS builds date cells with the local Date(y,m,d) constructor (not Date.UTC),
    // so the calendar date must be recovered with local getters, not UTC ones.
    const y = v.getFullYear();
    // A handful of source cells are corrupted (e.g. year 20256) from bad manual entry.
    // Python's datetime (max year 9999) fails to construct these and the value silently
    // becomes NaN -> "" via fillna(""); replicate that instead of leaking garbage dates.
    if (y > 9999 || y < 1) return '';
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    // pandas dtype=str renders date-only Excel cells as a full "YYYY-MM-DD 00:00:00" string
    return `${y}-${m}-${d} 00:00:00`;
  }
  if (typeof v === 'number') return String(v);
  return String(v).trim();
}

/** Build a normalized header -> first-column-index map (case+space tolerant). */
function buildColIndex(headerRow) {
  const map = {};
  headerRow.forEach((h, idx) => {
    const key = trimStr(h).toUpperCase();
    if (!(key in map)) map[key] = idx;
  });
  return map;
}

function findColIndex(colIndex, candidates) {
  for (const cand of candidates) {
    const key = String(cand).trim().toUpperCase();
    if (key in colIndex) return colIndex[key];
  }
  return -1;
}

function col(dataRows, idx, defaultVal = '') {
  if (idx < 0) return dataRows.map(() => defaultVal);
  return dataRows.map((r) => trimStr(r[idx]));
}

const HEADER_SKIP_NAMES = new Set([
  'NAME AND ADD', 'MOTHER NAME AND ADDRESS', 'NAME AND ADDRESS', 'MOTHER NAME',
  'MOTHERNAME', 'NAME AND AD', 'NAME',
]);
const DELIVERY_KEYWORDS = ['DELIVERED', 'DOD', 'LSCS', 'NVD', 'FCH', 'MCH'];
const DELIVERY_KW_RES = DELIVERY_KEYWORDS.map((kw) => new RegExp(`\\b${kw}\\b`));

export function buildRecordsFromSheet(sheetName, headerRow, rawDataRows) {
  // ── Normalize column headers ──────────────────────────────────────
  const headers = headerRow.map((h) => trimStr(h));

  // Rename unnamed column immediately after RCH ID as MOTHER NAME
  // (handles sheets like MM HOME where the name column has no header)
  for (const rchCand of ['RCH ID', 'RCH  ID']) {
    const rchUp = rchCand.toUpperCase();
    const colsUp = headers.map((c) => c.toUpperCase());
    const rchPos = colsUp.indexOf(rchUp);
    if (rchPos !== -1) {
      if (rchPos + 1 < headers.length && headers[rchPos + 1] === '') {
        headers[rchPos + 1] = 'MOTHER NAME';
      }
      break;
    }
  }

  // Self-healing fix for sheets (e.g. SELVAPURAM) where the address column has
  // no header and the "ADDRESS" header sits over 10-digit phone numbers.
  const phoneHeaders = new Set(['CELL NO', 'PHONE NO', 'PHONE NUMBER', 'PH NUMBER', 'MOBILE NO', 'MOBILE NUMBER', 'MOBILE', 'PHONE']);
  const addrPos = headers.findIndex((h) => h.toUpperCase() === 'ADDRESS');
  if (addrPos > 0 && headers[addrPos - 1] === '' && !headers.some((h) => phoneHeaders.has(h.toUpperCase()))) {
    const phoneHits = rawDataRows
      .slice(0, 20)
      .map((r) => cellToStr(r[addrPos]).replace(/\D+/g, ''))
      .filter((s) => s.length >= 10 && s.length <= 12);
    if (phoneHits.length >= 5) {
      headers[addrPos - 1] = 'ADDRESS';
      headers[addrPos] = 'CELL NO';
    }
  }

  // Drop fully-empty rows, stringify all cells
  const dataRows = rawDataRows
    .map((r) => headers.map((_, i) => cellToStr(r[i])))
    .filter((r) => r.some((v) => v !== ''));
  if (dataRows.length === 0) return [];

  const colIndex = buildColIndex(headers);
  const idx = (candidates) => findColIndex(colIndex, candidates);

  const rowNo = col(dataRows, idx(['S.NO', 'S.NO.', 'S NO', 'SNO', 'SL NO', '-']));
  const uphcName = col(dataRows, idx(['UPHC NAME', 'UPHC']));
  const hscName = col(dataRows, idx(['HSC NAME', 'HSC', 'SECTOR', 'sector', 'SE']));
  const resType = col(dataRows, idx(['RESIDENT/VISITOR', 'RESIDENT / VISITORS', 'RESIDENT / VISITOR', 'RESIDENT']));
  const rchId = col(dataRows, idx(['RCH ID', 'RCH  ID', 'RCH NUMBER', 'PICME']));
  const motherName = col(dataRows, idx(['MOTHER NAME AND ADDRESS', 'NAME AND ADD', 'NAME AND ADDRESS',
    'MOTHER NAME', 'MOTHERNAME', 'NAME AND AD', 'NAME']));
  const addressCol = col(dataRows, idx(['ADDRESS']));
  const cellNo = col(dataRows, idx(['CELL NO', 'PHONE NO', 'PHONE NUMBER', 'PH NUMBER', 'MOBILE NO', 'MOBILE NUMBER', 'MOBILE', 'PHONE']));
  const husband = col(dataRows, idx(['HUSBAND NAME', 'HUSBAND']));
  const gravida = col(dataRows, idx(['GRAVIDA', 'GRAVIDA  PARA', 'GRAVIDA PARA']));
  const para = col(dataRows, idx(['PARA']));
  const lmp = col(dataRows, idx(['LMP']));
  const edd = col(dataRows, idx(['EDD']));
  const weeks = col(dataRows, idx(['WEEKS', 'WKS', 'weeks']));
  const highRisk = col(dataRows, idx(['HIGH RISK', 'HIGH RISK ', 'HIGH RISH', 'HIGH RISK FACTORS', 'HR DETAILS']));
  const height = col(dataRows, idx(['HEIGHT', 'HT']));
  const weight = col(dataRows, idx(['WT', 'WEIGHT']));
  const bp = col(dataRows, idx(['BP', 'BLOOD PRESSURE']));
  const hb = col(dataRows, idx(['HB', 'HAEMOGLOBIN', 'HEMOGLOBIN']));
  const gct = col(dataRows, idx(['GCT']));
  const ppbs = col(dataRows, idx(['PPBS', 'FBS/PPBS', 'FBS/PPBS ', 'FBS']));
  const echo = col(dataRows, idx(['ECHO/ECG', 'ECG/ECHO', 'ECG/ECO', 'ECHO']));
  const usg = col(dataRows, idx(['USG']));
  const tsh = col(dataRows, idx(['TSH']));
  const bloodGrp = col(dataRows, idx(['BLOOD GROUP', 'BLLOD GROUP']));
  const sputum = col(dataRows, idx(['SPUTUM AFB', 'AFB SP', 'SPUTUM']));
  const urine = col(dataRows, idx(['URINE ROUTINE', 'URINE RE', 'URINE']));
  const birthPlan = col(dataRows, idx(['BIRTH PLAN', 'BIRTH  PLAN', 'BIRTHPLAN', 'REGULAR FOLLOW UP']));
  const referral = col(dataRows, idx(['REFERRAL DETAILS', 'REFERAL DETAILS', 'REFERAL', 'REMARKS']));
  const lastVisit = col(dataRows, idx(['UPHC LAST VISIT DATE', 'LAST VISIT DATE']));
  const actionTaken = col(dataRows, idx(['UPHC ACTION TAKEN \n(1st follow up)', 'UPHC ACTION TAKEN',
    'ACTION TAKEN', 'UPHC ACTION TAKEN \n(1ST FOLLOW UP)']));
  const callDate = col(dataRows, idx(['CALL DATE', 'CALL DT', 'PHC CALL DATE']));
  const nextVisit = col(dataRows, idx(['NEXT VISIT DATE \nONLY FILL BY UPHC', 'NEXT VISIT DATE', 'NEXT VISIT']));
  const uphcResponse = col(dataRows, idx(['UPHC RESPONSE AS PER NEXT VISIT', 'UPHC RESPONSE']));
  const nextPlan = col(dataRows, idx(['NEXT PLAN OF VISIT PLACE AND TIME ', 'NEXT PLAN OF VISIT PLACE AND TIME',
    'PLAN OF NEXT VISIT DATE AND PLACE', 'PLAN OF NEXT VISIT DATE & PLACE ']));
  const deliveryOutcomeCol = col(dataRows, idx(['DELIVERY OUTCOME', 'DELIVERY DETAILS', 'DELIVARY DETAILS',
    'DELIVERY OUTCOME ', ' DELIVERY OUTCOME', 'M,,,']));

  const sheetKey = sheetName.toUpperCase().trim();
  const phcKey = SHEET_TO_PHC[sheetKey] || sheetKey;
  const hrtInfo = PHC_MAP[phcKey] || { hrt_code: 'UNASSIGNED', hrt_name: 'Unassigned', phc_display: sheetName };

  const out = [];
  for (let i = 0; i < dataRows.length; i++) {
    const nameRaw = motherName[i];
    if (HEADER_SKIP_NAMES.has(nameRaw.toUpperCase())) continue;

    const rchValRaw = rchId[i];
    // A lone "0" in EDD is a spreadsheet fill-down artifact (RAJA STREET has
    // hundreds of otherwise-empty rows like this), not a real record.
    const eddValRaw = edd[i] === '0' ? '' : edd[i];
    if (!nameRaw && !rchValRaw && !eddValRaw) continue;

    let { name: cleanName, address } = splitNameAddress(nameRaw);
    if (!cleanName) {
      cleanName = rowNo[i] && !['', 'nan'].includes(rowNo[i]) ? `Entry #${rowNo[i]}` : `Row ${i + 1}`;
    }

    const eddClean = edd[i].split(/\/|Scan|scan/)[0].trim();

    const delOutcomeVal = deliveryOutcomeCol[i];
    const deliveryInfo = delOutcomeVal || (nextPlan[i] || uphcResponse[i]);
    const isDelivered = Boolean(delOutcomeVal.trim())
      || DELIVERY_KW_RES.some((re) => re.test(String(deliveryInfo).toUpperCase()));

    const uphcRespVal = delOutcomeVal || uphcResponse[i];
    const actualDdate = isDelivered ? parseDeliveryDate(uphcRespVal) : null;

    const rch = rchId[i];
    const uid = rch ? `${phcKey}_${i}_${rch}` : `${phcKey}_${i}`;

    const { score, factors, category } = parseRisk(highRisk[i]);

    out.push(withCurrentDays({
      uid,
      row_no: rowNo[i],
      phc_key: phcKey,
      phc_display: hrtInfo.phc_display,
      hrt_code: hrtInfo.hrt_code,
      hrt_name: hrtInfo.hrt_name,
      uphc_name: uphcName[i] || hrtInfo.phc_display,
      hsc_name: hscName[i],
      resident_type: resType[i],
      rch_id: rch,
      mother_name: cleanName,
      address: addressCol[i] || address,
      cell_no: cellNo[i],
      husband_name: husband[i],
      gravida: gravida[i],
      para: para[i],
      lmp: lmp[i],
      edd: eddClean,
      weeks: weeks[i],
      high_risk_raw: highRisk[i],
      risk_score: score,
      risk_factors: factors,
      risk_category: category,
      height: height[i],
      weight: weight[i],
      bp: bp[i],
      hb: hb[i],
      gct: gct[i],
      ppbs: ppbs[i],
      echo_ecg: echo[i],
      usg: usg[i],
      tsh: tsh[i],
      blood_group: bloodGrp[i],
      sputum_afb: sputum[i],
      urine_routine: urine[i],
      birth_plan: birthPlan[i],
      referral: referral[i],
      last_visit_date: lastVisit[i],
      action_taken: actionTaken[i],
      call_date: callDate[i],
      next_visit_date: nextVisit[i],
      uphc_response: uphcResponse[i],
      delivery_info: deliveryInfo,
      delivery_date: actualDdate ? formatDDMMYYYY(actualDdate) : '',
      is_delivered: isDelivered,
    }));
  }
  return out;
}

/** Day counts depend on today's date, so they are worked out on read, not only on import. */
function withCurrentDays(r) {
  const daysLeft = daysToEdd(r.edd);
  const sinceDelivery = r.delivery_date ? daysToEdd(r.delivery_date) : daysLeft;
  return {
    ...r,
    days_to_edd: daysLeft,
    days_since_delivery: r.is_delivered && sinceDelivery !== null && (r.delivery_date || sinceDelivery < 0)
      ? Math.abs(sinceDelivery) : null,
  };
}

/** Spreadsheet file unusable — serve the last good dataset from the DB (or memory). */
function loadFromDbFallback(reason) {
  if (cache.records && cache.records.length > 0) {
    console.error(`[FALLBACK] ${reason} — keeping ${cache.records.length} records currently in memory.`);
    return cache.records;
  }
  let records = null;
  try {
    records = loadSheetSnapshot();
  } catch (e) {
    console.error(`[DB] Snapshot read failed:`, e);
  }
  if (records) {
    console.error(`[FALLBACK] ${reason} — serving ${records.length} records from database snapshot.`);
  } else {
    console.error(`[CRITICAL] ${reason} — no fallback data available (serving empty array)!`);
  }
  cache.records = records || [];
  cache.ts = new Date().toISOString();
  return cache.records;
}

export function loadExcel() {
  return loadFromDbFallback('Initial load requested');
}

export async function executeParseAndStore() {
  let fileBuffer;
  try {
    fileBuffer = fs.readFileSync(EXCEL_PATH);
  } catch (e) {
    throw new Error(`Failed to read file from disk (${e.message})`);
  }

  let wbMeta;
  try {
    wbMeta = XLSX.read(fileBuffer, { type: 'buffer', bookSheets: true });
  } catch (e) {
    throw new Error(`Spreadsheet unreadable (${e.message})`);
  }
  
  const records = [];

  for (const sheetName of wbMeta.SheetNames) {
    // Yield the event loop to allow incoming requests to process
    await new Promise(r => setTimeout(r, 10));
    
    const sheetKey = sheetName.toUpperCase().trim();
    if (sheetKey.startsWith('SHEET') && !(sheetKey in SHEET_TO_PHC)) {
      continue;
    }

    let rows;
    try {
      // Parse ONLY the specific sheet we need from the pre-loaded buffer!
      // This prevents Native Memory (Buffers) from spiking to 1.7GB!
      const wbSingle = XLSX.read(fileBuffer, { 
        type: 'buffer',
        cellDates: true, 
        dense: true, 
        sheets: sheetName 
      });
      
      rows = XLSX.utils.sheet_to_json(wbSingle.Sheets[sheetName], {
        header: 1, raw: true, defval: '',
      });
    } catch {
      continue;
    }
    
    if (!rows || rows.length === 0) continue;
    
    const headerIdx = rows.findIndex((r) => {
      const up = r.map((v) => trimStr(String(v)).toUpperCase().replace(/[^A-Z]/g, ''));
      return up.some(v => 
        v === 'RCHID' || 
        v.includes('MOTHERNAME') || 
        v === 'SNO' || 
        v === 'SLNO' || 
        v === 'EDD' ||
        v === 'LMP'
      );
    });
    if (headerIdx === -1) continue;
    const headerRow = rows[headerIdx];
    const dataRows = rows.slice(headerIdx + 1);
    records.push(...buildRecordsFromSheet(sheetName, headerRow, dataRows));
  }

  if (records.length === 0) {
    throw new Error('Spreadsheet parsed to 0 records');
  }

  let oldRecords = null;
  try {
    oldRecords = loadSheetSnapshot();
  } catch (e) {
    console.warn(`[SYNC] Could not read SQLite snapshot for drop check: ${e.message}`);
  }
  if (oldRecords && oldRecords.length > 0) {
    const dropThreshold = oldRecords.length * 0.5;
    if (records.length < dropThreshold) {
      throw new Error(`Suspicious row count drop (${oldRecords.length} -> ${records.length})`);
    }
    if (records.length < oldRecords.length) {
      console.warn(`[SYNC] Record count decreased: ${oldRecords.length} -> ${records.length} (${oldRecords.length - records.length} fewer)`);
    }
  }

  saveSheetSnapshot(records);
  return records;
}

export async function loadExcelAsync() {
  if (!fs.existsSync(EXCEL_PATH)) {
    return loadFromDbFallback('Spreadsheet file missing');
  }

  return new Promise((resolve) => {
    const workerUrl = fileURLToPath(new URL('./excelWorker.js', import.meta.url));
    // CRITICAL: Clear inherited flags to avoid ERR_WORKER_INVALID_EXEC_ARGV if main process
    // was started with --max-old-space-size, which cannot be applied to worker isolates directly.
    const worker = new Worker(workerUrl, {
      execArgv: []
    });
    
    worker.on('message', (msg) => {
      if (msg.success) {
        // Read the newly parsed SQLite snapshot back into main thread memory instantly!
        const records = loadSheetSnapshot();
        if (records) {
          cache.records = records;
          cache.ts = new Date().toISOString();
          syncState.lastSyncTime = cache.ts;
          
          if (usingPostgres) {
            saveParsedSnapshot(records).catch(e => console.error(`[STORE] Failed to save postgres snapshot: ${e.message}`));
          }

          resolve(records);
        } else {
          resolve(loadFromDbFallback('Worker parsed but snapshot missing'));
        }
      } else {
        console.error(`[WORKER FAILED] ${msg.error}`);
        resolve(loadFromDbFallback(`Worker failed: ${msg.error}`));
      }
    });

    worker.on('error', (err) => {
      console.error(`[WORKER OOM/CRASH]`, err);
      resolve(loadFromDbFallback(`Worker crashed: ${err.message}`));
    });

    worker.on('exit', (code) => {
      if (code !== 0) {
        console.error(`[WORKER EXIT] code ${code}`);
        resolve(loadFromDbFallback(`Worker exited with code ${code}`));
      }
    });

    worker.postMessage('start');
  });
}

// Merged view = Excel base data + app-side patient overrides. Recomputed when
// the Excel cache reloads, an override is saved, or the date changes in India.
const merged = { records: null, baseTs: null, version: -1, day: '' };

export function getData() {
  if (cache.records === null) loadExcel();
  if (merged.records === null || merged.baseTs !== cache.ts || merged.version !== overridesVersion() || merged.day !== todayStr()) {
    merged.records = applyOverrides(cache.records.map(withCurrentDays));
    merged.day = todayStr();
    merged.baseTs = cache.ts;
    merged.version = overridesVersion();
  }
  return merged.records;
}

/**
 * Hash only the worksheet data inside the xlsx (zip entry CRC32s of
 * xl/worksheets/* and xl/sharedStrings.xml). Google Sheets' export rewrites
 * zip metadata/timestamps on every download, so hashing raw bytes would
 * report "changed" every sync cycle even when no cell was edited.
 */
function xlsxDataHash(filePath) {
  try {
    const buf = fs.readFileSync(filePath);
    // End Of Central Directory record — search backwards (sig 0x06054b50)
    let eocd = -1;
    const minEocd = Math.max(0, buf.length - 65557);
    for (let i = buf.length - 22; i >= minEocd; i--) {
      if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) return null;
    const count = buf.readUInt16LE(eocd + 10);
    let off = buf.readUInt32LE(eocd + 16);
    const entries = [];
    for (let n = 0; n < count; n++) {
      if (off + 46 > buf.length || buf.readUInt32LE(off) !== 0x02014b50) break;
      const crc = buf.readUInt32LE(off + 16);
      const nameLen = buf.readUInt16LE(off + 28);
      const extraLen = buf.readUInt16LE(off + 30);
      const commentLen = buf.readUInt16LE(off + 32);
      const name = buf.toString('utf8', off + 46, off + 46 + nameLen);
      if (name.startsWith('xl/worksheets/') || name === 'xl/sharedStrings.xml') {
        entries.push(`${name}:${crc}`);
      }
      off += 46 + nameLen + extraLen + commentLen;
    }
    if (entries.length === 0) return null;
    entries.sort();
    return crypto.createHash('md5').update(entries.join('|')).digest('hex');
  } catch {
    return null;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Replace dest with src. On Windows the destination is often briefly locked
 * (file open in Excel, antivirus scan, OneDrive sync) and rename throws
 * EPERM/EBUSY — retry with backoff, then fall back to copy+delete.
 */
export async function replaceFile(src, dest) {
  let lastErr;
  for (let i = 0; i < 5; i++) {
    try {
      fs.renameSync(src, dest);
      return;
    } catch (e) {
      lastErr = e;
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
      await sleep(200 * (i + 1));
    }
  }
  try {
    fs.copyFileSync(src, dest);
    fs.unlinkSync(src);
  } catch {
    throw lastErr;
  }
}

/** Download Excel from EXCEL_URL. Supports GitHub release assets and Google Sheets. */
export async function downloadExcel() {
  if (!EXCEL_URL) return false;
  const tmp = `${EXCEL_PATH}.download`;
  const githubToken = (process.env.GITHUB_TOKEN || '').trim();

  try {
    let resp;
    if (githubToken && EXCEL_URL.includes('api.github.com')) {
      resp = await fetch(EXCEL_URL, {
        headers: {
          Authorization: `token ${githubToken}`,
          Accept: 'application/octet-stream',
          'User-Agent': 'CCMC-Tracker/1.0',
        },
      });
    } else if (EXCEL_URL.includes('docs.google.com')) {
      const bustUrl = EXCEL_URL + (EXCEL_URL.includes('?') ? '&' : '?') + `cachebuster=${Date.now()}`;
      resp = await fetch(bustUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
          Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,*/*',
          'Cache-Control': 'no-cache, no-store',
          Pragma: 'no-cache',
        },
      });
    } else {
      resp = await fetch(EXCEL_URL, { headers: { 'User-Agent': 'Mozilla/5.0 CCMC-Tracker' } });
    }

    if (!resp.ok) {
      console.log(`[CLOUD-SYNC] Download failed: HTTP ${resp.status}`);
      return false;
    }

    if (EXCEL_URL.includes('docs.google.com')) {
      const type = resp.headers.get('content-type') || '';
      if (!type.includes('spreadsheet') && !type.includes('excel') && !type.includes('octet-stream')) {
        console.log(`[CLOUD-SYNC] Google Sheets returned non-Excel content (${type}) - possibly blocked`);
        return false;
      }
    }

    // STREAM directly to disk to prevent massive memory spike (OOM crash)
    const { pipeline } = await import('stream/promises');
    const { Readable } = await import('stream');
    const dest = fs.createWriteStream(tmp);
    if (resp.body.getReader) {
      // Node 18+ Web ReadableStream
      await pipeline(Readable.fromWeb(resp.body), dest);
    } else {
      // Node-fetch standard Node Readable
      await pipeline(resp.body, dest);
    }

    let changed = true;
    if (fs.existsSync(EXCEL_PATH)) {
      const oldHash = xlsxDataHash(EXCEL_PATH);
      const newHash = xlsxDataHash(tmp);
      if (oldHash && newHash && oldHash === newHash) changed = false;
    }

    if (changed && knownStaleHash) {
      const newHash = xlsxDataHash(tmp);
      if (newHash && newHash === knownStaleHash) {
        fs.unlinkSync(tmp);
        console.log('[SHEET-GUARD] Source is still serving the known-stale copy — ignored');
        return false;
      }
    }

    if (changed) {
      await replaceFile(tmp, EXCEL_PATH);
      console.log('[CLOUD-SYNC] Data changed — new spreadsheet downloaded');
    } else {
      fs.unlinkSync(tmp);
      console.log('[CLOUD-SYNC] No data change detected');
    }
    return changed;
  } catch (e) {
    console.log(`[CLOUD-SYNC] Download error: ${e.message}`);
    return false;
  }
}

/**
 * Postgres mode: keep the best-known workbook in the DB and reject stale
 * downloads. The configured source can serve an outdated copy (a frozen
 * GitHub release asset, or Google's export cache); if the current parse has
 * ≥3% fewer records than the stored best, swap the stored workbook in.
 * Fresher parses become the new stored best. `forceStore` (admin upload)
 * always replaces the stored best — explicit admin intent wins.
 */
export async function ensureFreshest({ forceStore = false } = {}) {
  if (!usingPostgres) return;
  try {
    const cur = cache.records ? cache.records.length : 0;

    if (forceStore && cur > 0) {
      await saveWorkbookBytes(fs.readFileSync(EXCEL_PATH), cur, 'admin-upload');
      syncState.usingStoredSheet = false;
      knownStaleHash = null;
      console.log(`[SHEET-GUARD] Admin upload stored as best-known workbook (${cur} records)`);
      return;
    }

    const meta = await getWorkbookMeta();
    if (meta && cur < meta.record_count * 0.97) {
      const bytes = await getWorkbookBytes();
      if (bytes && bytes.length) {
        knownStaleHash = xlsxDataHash(EXCEL_PATH);
        fs.writeFileSync(EXCEL_PATH, bytes);
        await loadExcelAsync();
        syncState.lastMtime = getFileMtime();
        syncState.usingStoredSheet = true;
        console.log(`[SHEET-GUARD] Source copy had ${cur} records vs ${meta.record_count} best-known `
          + `(${meta.source}, ${meta.saved_at}) — serving stored workbook (${cache.records ? cache.records.length : 0} records)`);
      }
      return;
    }

    if (cur > 0 && meta && cur < meta.record_count) {
      console.warn(`[SHEET-GUARD] Parsed count is below best-known: ${cur} vs ${meta.record_count} (${meta.record_count - cur} fewer)`);
    }

    if (cur > 0 && (!meta || cur >= meta.record_count)) {
      await saveWorkbookBytes(fs.readFileSync(EXCEL_PATH), cur, 'download');
      syncState.usingStoredSheet = false;
    }
  } catch (e) {
    console.log(`[SHEET-GUARD] Check failed: ${e.message}`);
  }
}

/** Background loop: local mtime check (every 5s) or cloud re-download (every 24h). */
export function startAutoSync() {
  let cloudElapsed = 0;

  setTimeout(() => {
    syncState.lastMtime = getFileMtime();

    setInterval(async () => {
      if (!syncState.autoEnabled) return;
      if (syncState.syncing) {
        console.log('[SYNC] Previous sync run is still executing. Skipping this interval.');
        return;
      }

      let shouldReload = false;

      if (EXCEL_URL) {
        cloudElapsed += AUTO_SYNC_INTERVAL;
        if (cloudElapsed >= CLOUD_SYNC_INTERVAL) {
          cloudElapsed = 0;
          console.log('[CLOUD-SYNC] Checking Google Sheets for updates…');
          if (await downloadExcel()) {
            console.log('[CLOUD-SYNC] Data changed — reloading…');
            shouldReload = true;
          } else {
            console.log('[CLOUD-SYNC] No change.');
          }
        }
      } else {
        const currentMtime = getFileMtime();
        if (currentMtime && currentMtime !== syncState.lastMtime) {
          console.log('[AUTO-SYNC] Excel file changed — reloading…');
          shouldReload = true;
        }
      }

      if (shouldReload) {
        syncState.syncing = true;
        try {
          await loadExcelAsync();
          await ensureFreshest();
          syncState.lastMtime = getFileMtime();
          syncState.lastSyncTime = new Date().toISOString();
          syncState.syncCount += 1;
          console.log(`[SYNC] Done — ${cache.records ? cache.records.length : 0} records live`);
        } catch (e) {
          console.log(`[SYNC] Reload error: ${e.message}`);
        } finally {
          syncState.syncing = false;
        }
      }
    }, AUTO_SYNC_INTERVAL * 1000);
  }, 20000);
}

/**
 * Directly insert or update a patient row pushed from a Google Sheets Webhook.
 * Never uses row index 0 as a UID — matches by RCH ID first, then by exact
 * (phc_key + normalized mother_name + cell_no/husband_name). Brand-new rows
 * receive a collision-free UID so existing mothers are never overwritten.
 */
export async function processWebhookUpdate(sheetName, headers, rowData) {
  // 1. Build the single record exactly how the normal parser does
  const records = buildRecordsFromSheet(sheetName, headers, [rowData]);
  if (!records || records.length === 0) return null;
  const newRecord = records[0];

  // 2. Match safely against the existing in-memory cache
  if (!cache.records) cache.records = [];
  const norm = (v) => String(v || '').trim().toUpperCase().replace(/\s+/g, ' ');
  const incomingRch = String(newRecord.rch_id || '').trim();
  const incomingName = norm(newRecord.mother_name);
  const incomingCell = String(newRecord.cell_no || '').replace(/\D+/g, '');
  const incomingHusband = norm(newRecord.husband_name);

  let existingIdx = -1;
  if (incomingRch && /^\d{10,13}$/.test(incomingRch)) {
    // Prefer same PHC + RCH ID; fall back to any record with the same RCH ID.
    existingIdx = cache.records.findIndex(
      (r) => r.phc_key === newRecord.phc_key && String(r.rch_id || '').trim() === incomingRch,
    );
    if (existingIdx === -1) {
      existingIdx = cache.records.findIndex(
        (r) => String(r.rch_id || '').trim() === incomingRch,
      );
    }
  } else if (incomingName) {
    // Without a valid RCH ID, require same PHC + name AND matching phone/husband
    // (or a unique same-PHC + name match) so adding a new mother never overwrites row 0.
    const samePhcAndName = cache.records
      .map((r, idx) => ({ r, idx }))
      .filter(({ r }) => r.phc_key === newRecord.phc_key && norm(r.mother_name) === incomingName);
    if (incomingCell) {
      const hit = samePhcAndName.find(({ r }) => String(r.cell_no || '').replace(/\D+/g, '') === incomingCell);
      if (hit) existingIdx = hit.idx;
    }
    if (existingIdx === -1 && incomingHusband) {
      const hit = samePhcAndName.find(({ r }) => norm(r.husband_name) === incomingHusband);
      if (hit) existingIdx = hit.idx;
    }
    if (existingIdx === -1 && samePhcAndName.length === 1 && !incomingCell && !incomingHusband) {
      existingIdx = samePhcAndName[0].idx;
    }
  }

  let action;
  if (existingIdx !== -1) {
    // Preserve the existing UID so linked overrides/calls stay attached.
    newRecord.uid = cache.records[existingIdx].uid;
    cache.records[existingIdx] = newRecord;
    action = 'update';
    console.log(`[WEBHOOK] Updated existing record: ${newRecord.uid}`);
  } else {
    // Collision-free UID for webhook-inserted records (never `${phcKey}_0`).
    const hash = crypto
      .createHash('sha1')
      .update(`${newRecord.phc_key}|${incomingRch}|${incomingName}|${incomingCell}|${Date.now()}|${Math.random()}`)
      .digest('hex')
      .slice(0, 10);
    newRecord.uid = incomingRch
      ? `${newRecord.phc_key}_wh_${hash}_${incomingRch}`
      : `${newRecord.phc_key}_wh_${hash}`;
    cache.records.push(newRecord);
    action = 'insert';
    console.log(`[WEBHOOK] Inserted new record: ${newRecord.uid}`);
  }

  cache.ts = new Date().toISOString();
  syncState.lastSyncTime = cache.ts;
  syncState.syncCount += 1;

  // 3. Save the new snapshot to Postgres so it survives a reboot
  if (usingPostgres) {
    await saveParsedSnapshot(cache.records).catch((e) => console.error('[STORE] Failed to save webhook snapshot', e));
  }

  // 4. Force merged records to recompute next time getData() is called
  merged.baseTs = null;

  return { record: newRecord, action };
}
