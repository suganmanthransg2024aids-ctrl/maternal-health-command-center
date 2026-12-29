import { useState, useEffect, useCallback } from 'react';
import { pressable } from '../pressable';
import Dialog from './Dialog';
import { X, Search, Download, FileText } from 'lucide-react';
import Pager from './Pager';
import { apiFetch } from '../api';
import { todayInIndia } from '../dates';
import { csvCell, escapeHtml, escapeRecord } from '../exportUtils';

const API = '/api';

const CALL_BADGE = {
  'No Call':      { bg: 'var(--ccmc-pill-neutral-bg)', color: 'var(--ccmc-pill-neutral-text)' },
  'Answered':     { bg: 'var(--ccmc-pill-success-bg)',  color: 'var(--ccmc-pill-success-text)' },
  'Not Answered': { bg: 'var(--ccmc-pill-critical-bg)', color: 'var(--ccmc-pill-critical-text)' },
  'Busy':         { bg: 'var(--ccmc-pill-warning-bg)',  color: 'var(--ccmc-pill-warning-text)' },
  'Scheduled':    { bg: 'var(--ccmc-pill-info-bg)',     color: 'var(--ccmc-pill-info-text)' },
};

const FU_BADGE = {
  'No Follow-Up': { bg: 'var(--ccmc-pill-neutral-bg)', color: 'var(--ccmc-pill-neutral-text)' },
  'Completed':    { bg: 'var(--ccmc-pill-success-bg)',  color: 'var(--ccmc-pill-success-text)' },
  'Pending':      { bg: 'var(--ccmc-pill-warning-bg)',  color: 'var(--ccmc-pill-warning-text)' },
  'Missed':       { bg: 'var(--ccmc-pill-critical-bg)', color: 'var(--ccmc-pill-critical-text)' },
  'Scheduled':    { bg: 'var(--ccmc-pill-info-bg)',     color: 'var(--ccmc-pill-info-text)' },
};

const PER_PAGE = 100;

const SORT_COLS = [
  { key: 'mother_name',    label: 'Mother Name' },
  { key: 'days_to_edd',    label: 'Days' },
  { key: 'phc_display',    label: 'PHC' },
  { key: 'call_status',    label: 'Call' },
];

function Th({ children, col, sortCol, sortDir, onSort, className = '' }) {
  const active = col === sortCol;
  return (
    <th
      {...pressable(() => onSort(col), null)}
      className={`px-3 py-2.5 text-left text-xs font-semibold cursor-pointer select-none whitespace-nowrap ${className}`}
      style={{ color: active ? 'var(--ccmc-info)' : 'var(--ccmc-text-sec)', background: 'var(--ccmc-panel)' }}
    >
      {children}
      <span className="ml-1" style={{ opacity: active ? 1 : 0.35 }}>
        {active ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}
      </span>
    </th>
  );
}

function callStyle(s)    { return CALL_BADGE[s]    || { bg: 'var(--ccmc-pill-neutral-bg)', color: 'var(--ccmc-pill-neutral-text)' }; }
function fuStyle(s)      { return FU_BADGE[s]      || { bg: 'var(--ccmc-pill-neutral-bg)', color: 'var(--ccmc-pill-neutral-text)' }; }

function dayLabel(m) {
  if (m.is_delivered) return { text: 'Delivered', color: 'var(--ccmc-good)' };
  if (m.days_to_edd === null || m.days_to_edd === undefined) return { text: '—', color: 'var(--ccmc-text-sec)' };
  if (m.days_to_edd === 0)  return { text: 'TODAY',                    color: 'var(--ccmc-critical)' };
  if (m.days_to_edd < 0)   return { text: `${Math.abs(m.days_to_edd)}d past`, color: 'var(--ccmc-critical)' };
  if (m.days_to_edd <= 7)  return { text: `${m.days_to_edd}d`,        color: 'var(--ccmc-warning)' };
  if (m.days_to_edd <= 30) return { text: `${m.days_to_edd}d`,        color: 'var(--ccmc-warning)' };
  return                           { text: `${m.days_to_edd}d`,        color: 'var(--ccmc-text-hint)' };
}

export default function DrillDownModal({ metric, title, onClose, openPatient }) {
  const [mothers,    setMothers]    = useState([]);
  const [total,      setTotal]      = useState(0);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState('');
  const [search,     setSearch]     = useState('');
  const [phcFilter,  setPhcFilter]  = useState('');
  const [hrtFilter,  setHrtFilter]  = useState('');
  const [sortCol,    setSortCol]    = useState('mother_name');
  const [sortDir,    setSortDir]    = useState('asc');
  const [page,       setPage]       = useState(1);
  const [options,    setOptions]    = useState({ phc: [], hrt: [] });

  const query = useCallback((extra) => {
    const q = new URLSearchParams({ metric, sort: sortCol, dir: sortDir, ...extra });
    if (search.trim()) q.set('search', search.trim());
    if (phcFilter) q.set('phc', phcFilter);
    if (hrtFilter) q.set('hrt', hrtFilter);
    return apiFetch(`${API}/drill-down?${q}`).then(r => r.json());
  }, [metric, search, phcFilter, hrtFilter, sortCol, sortDir]);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      query({ page, per_page: PER_PAGE })
        .then(d => {
          if (!current) return;
          setMothers(d.mothers); setTotal(d.total); setError('');
          setOptions({ phc: d.phc_options, hrt: d.hrt_options });
        })
        .catch(() => { if (current) setError('The list could not be loaded. Check your connection and try again.'); })
        .finally(() => { if (current) setLoading(false); });
    }, 200);
    return () => { current = false; clearTimeout(timer); };
  }, [query, page]);

  const withAll = async (action) => {
    setError('');
    try { action((await query({ per_page: 20000 })).mothers); } catch { setError('The export was not created. Check your connection and try again.'); }
  };

  const toggleSort = (col) => {
    setPage(1);
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortCol(col); setSortDir('asc'); }
  };

  const clearFilters = () => { setSearch(''); setPhcFilter(''); setHrtFilter(''); setPage(1); };
  const hasFilters   = search || phcFilter || hrtFilter;

  /* ── CSV Export ─────────────────────────────────────────────────────────── */
  const exportCSV = () => withAll((filtered) => {
    const headers = [
      '#','RCH ID','Mother Name','Mobile','PHC','HRT Code','HRT Name',
      'Staff Nurse','Gravida','Risk Category','Risk Score',
      'EDD','Days to EDD','Delivered','Delivery Date','Days Since Delivery',
      'Call Status','Last Call Date','Follow-Up Status','Last Follow-Up Date','Address',
    ];
    const rows = filtered.map((m, i) => [
      i + 1, m.rch_id, m.mother_name, m.cell_no, m.phc_display,
      m.hrt_code, m.hrt_name, m.hsc_name, m.gravida,
      m.risk_category, m.risk_score, m.edd,
      m.days_to_edd ?? '', m.is_delivered ? 'Yes' : 'No',
      m.delivery_date, m.days_since_delivery ?? '',
      m.call_status, m.last_call_date,
      m.followup_status, m.last_followup_date, m.address,
    ]);
    const csv = [headers, ...rows]
      .map(r => r.map(csvCell).join(','))
      .join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/\s+/g, '_')}_${todayInIndia()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  /* ── Print / PDF ─────────────────────────────────────────────────────────── */
  const exportPDF = () => withAll((filtered) => {
    const printWindow = window.open('', '_blank');
    const rows = filtered.map(escapeRecord).map((m, i) => `
      <tr>
        <td>${(page - 1) * PER_PAGE + i + 1}</td>
        <td>${m.rch_id || ''}</td>
        <td><strong>${m.mother_name || ''}</strong></td>
        <td>${m.cell_no || ''}</td>
        <td>${m.phc_display || ''}</td>
        <td>${m.hrt_code || ''}</td>
        <td>${m.hsc_name || ''}</td>
        <td>${m.edd || ''}</td>
        <td>${m.is_delivered ? 'Delivered' : (m.days_to_edd != null ? m.days_to_edd + 'd' : '—')}</td>
        <td>${m.call_status || ''}</td>
        <td>${m.followup_status || ''}</td>
      </tr>`).join('');
    printWindow.document.write(`<!DOCTYPE html><html><head>
      <title>${escapeHtml(title)}</title>
      <style>
        body { font-family: Arial,sans-serif; font-size: 10px; padding: 16px; }
        h2 { font-size: 14px; margin-bottom: 4px; }
        p  { color: #666; margin-bottom: 12px; font-size: 9px; }
        table { width: 100%; border-collapse: collapse; }
        th { background: #1e3a5f; color: white; padding: 5px 6px; text-align: left; font-size: 9px; }
        td { padding: 4px 6px; border-bottom: 1px solid #e5e7eb; }
        tr:nth-child(even) td { background: #f8fafc; }
      </style></head><body>
      <h2>CCMC — ${escapeHtml(title)}</h2>
      <p>Exported ${new Date().toLocaleString()} · ${filtered.length} of ${total} mothers</p>
      <table><thead><tr>
        <th>#</th><th>RCH ID</th><th>Mother Name</th><th>Mobile</th>
        <th>PHC</th><th>HRT</th><th>Staff Nurse</th>
        <th>EDD</th><th>Days</th><th>Call</th><th>Follow-Up</th>
      </tr></thead><tbody>${rows}</tbody></table>
    </body></html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  });

  /* ── Render ───────────────────────────────────────────────────────────────── */
  return (
    <Dialog label={title} onClose={onClose} className="fixed inset-0 z-50 flex flex-col"
      style={{ background: 'var(--ccmc-panel)' }}>

      {/* ── Header ── */}
      <div className="flex items-center justify-between px-6 py-4 flex-shrink-0"
        style={{ background: 'var(--ccmc-panel)', borderBottom: '1px solid var(--ccmc-border)' }}>
        <div className="flex items-center gap-3">
          <div className="w-1.5 h-8 rounded-full flex-shrink-0"
            style={{ background: 'var(--ccmc-accent-fill)' }} />
          <div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)' }}>{title}</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ccmc-text-hint)' }}>
              {loading ? 'Loading records…'
                : error ? 'Error loading data'
                : `${total.toLocaleString()} mothers${hasFilters ? ' match these filters' : ''}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Export buttons */}
          {!loading && !error && (
            <>
              <button onClick={exportCSV}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                style={{ background: 'var(--ccmc-pill-success-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-good) 35%, transparent)', color: 'var(--ccmc-pill-success-text)' }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--ccmc-good-bg)'}
                onMouseLeave={e => e.currentTarget.style.background = 'var(--ccmc-pill-success-bg)'}>
                <Download className="w-3.5 h-3.5" /> Excel/CSV
              </button>
              <button onClick={exportPDF}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                style={{ background: 'var(--ccmc-pill-info-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-info) 35%, transparent)', color: 'var(--ccmc-pill-info-text)' }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--ccmc-info-bg)'}
                onMouseLeave={e => e.currentTarget.style.background = 'var(--ccmc-pill-info-bg)'}>
                <FileText className="w-3.5 h-3.5" /> PDF/Print
              </button>
            </>
          )}
          <button onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-all"
            style={{ background: 'var(--ccmc-pill-critical-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-critical) 35%, transparent)', color: 'var(--ccmc-pill-critical-text)' }}
            onMouseEnter={e => e.currentTarget.style.background = 'var(--ccmc-critical-bg)'}
            onMouseLeave={e => e.currentTarget.style.background = 'var(--ccmc-pill-critical-bg)'}>
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ── Filter bar ── */}
      <div className="flex flex-wrap items-center gap-2.5 px-6 py-3 flex-shrink-0"
        style={{ background: 'var(--ccmc-bar)', borderBottom: '1px solid var(--ccmc-bar-border)' }}>
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5" style={{ color: 'var(--ccmc-text-hint)' }} />
          <input aria-label="Search name, mobile, RCH ID"
            value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search name, mobile, RCH ID…"
            className="pl-8 pr-3 py-2 rounded-lg text-xs outline-none w-64"
            style={{ background: 'var(--ccmc-input-bg)', border: '1px solid var(--ccmc-input-border)', color: 'var(--ccmc-text)' }}
            onFocus={e => e.target.style.borderColor = 'var(--ccmc-info)'}
            onBlur={e => e.target.style.borderColor = 'var(--ccmc-input-border)'}
          />
        </div>

        {/* PHC filter */}
        <select aria-label="Filter by PHC" value={phcFilter} onChange={e => { setPhcFilter(e.target.value); setPage(1); }}
          className="py-2 pl-3 pr-7 rounded-lg text-xs outline-none appearance-none"
          style={{ background: 'var(--ccmc-input-bg)', border: '1px solid var(--ccmc-input-border)', color: phcFilter ? 'var(--ccmc-text)' : 'var(--ccmc-text-hint)' }}>
          <option value="">All PHCs</option>
          {options.phc.map(p => <option key={p} value={p}>{p}</option>)}
        </select>

        {/* HRT filter */}
        <select aria-label="Filter by HRT" value={hrtFilter} onChange={e => { setHrtFilter(e.target.value); setPage(1); }}
          className="py-2 pl-3 pr-7 rounded-lg text-xs outline-none appearance-none"
          style={{ background: 'var(--ccmc-input-bg)', border: '1px solid var(--ccmc-input-border)', color: hrtFilter ? 'var(--ccmc-text)' : 'var(--ccmc-text-hint)' }}>
          <option value="">All HRTs</option>
          {options.hrt.map(h => <option key={h} value={h}>{h}</option>)}
        </select>

        {/* Sort quick-select */}
        <select aria-label="Sort by" value={sortCol} onChange={e => setSortCol(e.target.value)}
          className="py-2 pl-3 pr-7 rounded-lg text-xs outline-none appearance-none"
          style={{ background: 'var(--ccmc-input-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-info) 35%, transparent)', color: 'var(--ccmc-pill-info-text)' }}>
          {SORT_COLS.map(c => <option key={c.key} value={c.key}>Sort: {c.label}</option>)}
        </select>

        <button onClick={() => setSortDir(d => d === 'asc' ? 'desc' : 'asc')}
          className="px-2.5 py-2 rounded-lg text-xs font-semibold"
          style={{ background: 'var(--ccmc-pill-info-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-info) 35%, transparent)', color: 'var(--ccmc-pill-info-text)' }}>
          {sortDir === 'asc' ? '↑ ASC' : '↓ DESC'}
        </button>

        {hasFilters && (
          <button onClick={clearFilters}
            className="px-2.5 py-2 rounded-lg text-xs font-semibold transition-all"
            style={{ background: 'var(--ccmc-pill-critical-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-critical) 35%, transparent)', color: 'var(--ccmc-pill-critical-text)' }}
            onMouseEnter={e => e.currentTarget.style.background = 'var(--ccmc-critical-bg)'}
            onMouseLeave={e => e.currentTarget.style.background = 'var(--ccmc-pill-critical-bg)'}>
            ✕ Clear
          </button>
        )}
      </div>

      {/* ── Table body ── */}
      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-full gap-3">
            <div className="w-10 h-10 border-2 border-[var(--ccmc-accent)] border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-slate-500">Loading {metric} mothers…</p>
          </div>
        ) : error ? (
          <div className="flex items-center justify-center h-full text-sm" style={{ color: 'var(--ccmc-pill-critical-text)' }}>{error}</div>
        ) : mothers.length === 0 ? (
          <div className="flex items-center justify-center h-full text-sm text-slate-500">
            No mothers match the current filters
          </div>
        ) : (
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="px-3 py-2.5 text-xs font-semibold text-slate-600 text-left w-10"
                  style={{ background: 'var(--ccmc-panel)' }}>#</th>
                <Th col="rch_id"          sortCol={sortCol} sortDir={sortDir} onSort={toggleSort}>RCH ID</Th>
                <Th col="mother_name"     sortCol={sortCol} sortDir={sortDir} onSort={toggleSort}>Mother Name</Th>
                <Th col="cell_no"         sortCol={sortCol} sortDir={sortDir} onSort={toggleSort}>Mobile</Th>
                <Th col="phc_display"     sortCol={sortCol} sortDir={sortDir} onSort={toggleSort}>PHC</Th>
                <Th col="hrt_code"        sortCol={sortCol} sortDir={sortDir} onSort={toggleSort}>HRT</Th>
                <Th col="hsc_name"        sortCol={sortCol} sortDir={sortDir} onSort={toggleSort}>Staff Nurse</Th>
                <Th col="gravida"         sortCol={sortCol} sortDir={sortDir} onSort={toggleSort} className="text-center">G</Th>
                <Th col="edd"             sortCol={sortCol} sortDir={sortDir} onSort={toggleSort}>EDD</Th>
                <Th col="days_to_edd"     sortCol={sortCol} sortDir={sortDir} onSort={toggleSort} className="text-right">Days</Th>
                <Th col="call_status"     sortCol={sortCol} sortDir={sortDir} onSort={toggleSort}>Call</Th>
                <Th col="followup_status" sortCol={sortCol} sortDir={sortDir} onSort={toggleSort}>Follow-Up</Th>
              </tr>
            </thead>
            <tbody>
              {mothers.map((m, i) => {
                const cs  = callStyle(m.call_status);
                const fus = fuStyle(m.followup_status);
                const dl  = dayLabel(m);
                return (
                  <tr key={m.uid}
                    {...pressable(() => openPatient(m.uid), null)}
                    className="border-b cursor-pointer transition-colors"
                    style={{ borderColor: 'var(--ccmc-border)' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--ccmc-hover)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-600">{i + 1}</td>
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-500">{m.rch_id || '—'}</td>
                    <td className="px-3 py-2.5 max-w-[160px]">
                      <div className="font-semibold truncate" style={{ color: 'var(--ccmc-text)' }}>{m.mother_name || '—'}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono" style={{ color: m.cell_no ? 'var(--ccmc-pill-info-text)' : 'var(--ccmc-text-hint)' }}>
                      {m.cell_no || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-slate-300 max-w-[120px] truncate">{m.phc_display}</td>
                    <td className="px-3 py-2.5">
                      <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
                        style={{ background: 'var(--ccmc-pill-info-bg)', color: 'var(--ccmc-pill-info-text)' }}>
                        {m.hrt_code}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-400 max-w-[110px] truncate text-xs">
                      {m.hsc_name || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-center text-slate-400">{m.gravida || '—'}</td>
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-400">{m.edd || '—'}</td>
                    <td className="px-3 py-2.5 text-right">
                      <span className="font-semibold text-xs" style={{ color: dl.color }}>{dl.text}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="text-xs px-1.5 py-0.5 rounded"
                        style={{ background: cs.bg, color: cs.color }}>
                        {m.call_status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="text-xs px-1.5 py-0.5 rounded"
                        style={{ background: fus.bg, color: fus.color }}>
                        {m.followup_status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex-shrink-0" style={{ background: 'var(--ccmc-panel)' }}>
        <Pager page={page} perPage={PER_PAGE} total={total} onPage={setPage} />
      </div>
    </Dialog>
  );
}
