import { useEffect, useState, useCallback } from 'react';
import { AlertTriangle, AlertCircle, CheckCircle, RefreshCw, Phone, User } from 'lucide-react';
import Pager from './Pager';
import { apiFetch } from '../api';
import { useTheme } from '../theme';

const API = '/api';


function StatCard({ label, value, color, icon: Icon }) {
  return (
    <div className="rounded-xl p-4 flex items-center gap-3"
      style={{ background: 'var(--ccmc-panel)', border: `1px solid color-mix(in srgb, ${color} 19%, transparent)` }}>
      <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
        style={{ background: `color-mix(in srgb, ${color} 8%, transparent)` }}>
        <Icon className="w-5 h-5" style={{ color }} />
      </div>
      <div>
        <div className="text-xl font-semibold" style={{ color }}>{value ?? '—'}</div>
        <div className="text-xs text-slate-500 font-semibold">{label}</div>
      </div>
    </div>
  );
}

function QualityGauge({ score }) {
  const color = (score >= 80 ? 'var(--ccmc-good)' : score >= 60 ? 'var(--ccmc-warning)' : 'var(--ccmc-critical)');
  const label = score >= 80 ? 'Good' : score >= 60 ? 'Fair' : 'Poor';
  return (
    <div className="rounded-xl p-5 flex flex-col items-center justify-center gap-2"
      style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
      <div className="text-xs font-semibold text-slate-400">Data Quality Score</div>
      <div className="text-5xl font-semibold mt-1" style={{ color, }}>
        {score ?? '—'}%
      </div>
      <div className="w-full h-2 rounded-full mt-2" style={{ background: 'var(--ccmc-border-s)' }}>
        <div className="h-full rounded-full transition-all duration-1000"
          style={{ width: `${score || 0}%`, background: color }} />
      </div>
      <div className="text-sm font-semibold" style={{ color }}>{label} Quality</div>
    </div>
  );
}

function RecordsTable({ title, records, color }) {
  const [page, setPage] = useState(1);
  const shown = records.slice((page - 1) * 20, page * 20);
  if (records.length === 0) return null;
  return (
    <div className="rounded-xl overflow-hidden"
      style={{ background: 'var(--ccmc-panel)', border: `1px solid color-mix(in srgb, ${color} 19%, transparent)` }}>
      <div className="flex items-center justify-between px-4 py-3 border-b"
        style={{ borderColor: `color-mix(in srgb, ${color} 13%, transparent)` }}>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ background: color }} />
          <span className="text-xs font-semibold text-white">{title}</span>
          <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
            style={{ background: `color-mix(in srgb, ${color} 8%, transparent)`, color }}>
            {records.length}
          </span>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Mother Name</th><th>PHC</th><th>HRT</th><th>Cell No</th><th>RCH ID</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={i}>
                <td className="font-medium text-white">{r.mother_name || <span className="text-red-400 italic">MISSING</span>}</td>
                <td className="text-slate-400">{r.phc_display}</td>
                <td><span className="text-xs font-semibold px-1.5 py-0.5 rounded"
                  style={{ background: 'var(--ccmc-pill-info-bg)', color: 'var(--ccmc-pill-info-text)' }}>{r.hrt_name}</span></td>
                <td className={!r.cell_no ? 'text-red-400 italic' : 'text-slate-400'}>{r.cell_no || 'MISSING'}</td>
                <td className="text-slate-500 text-xs">{r.rch_id || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} perPage={20} total={records.length} onPage={setPage} />
    </div>
  );
}

export default function DataValidationCenter({ refreshTrigger }) {
  const { theme } = useTheme();
  const dark = theme !== 'bright';
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab,     setTab]     = useState('missing');

  const load = useCallback(() => {
    apiFetch(`${API}/validation`)
      .then(r => r.json()).then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load, refreshTrigger]);

  const tabs = [
    { id: 'missing',   label: 'Missing Data',    color: 'var(--ccmc-critical)' },
    { id: 'invalid',   label: 'Invalid Data',    color: 'var(--ccmc-warning)' },
    { id: 'duplicates',label: 'Duplicates',      color: 'var(--ccmc-warning)' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">
            Data Validation Center
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time data quality analysis across all {data?.total_records?.toLocaleString() ?? '…'} records
          </p>
        </div>
        <button onClick={() => { setLoading(true); load(); }} disabled={loading} className="btn-ghost">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Revalidate
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-center">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-3" style={{ color: 'var(--ccmc-pill-info-text)' }} />
            <p className="text-sm text-slate-500">Running validation engine…</p>
          </div>
        </div>
      ) : data ? (
        <>
          {/* Stats + gauge */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <QualityGauge score={data.quality_score} dark={dark} />
            <StatCard label="Missing Names"   value={data.missing_name}    color={'var(--ccmc-critical)'} icon={User} />
            <StatCard label="Missing Phone"   value={data.missing_phone}   color={'var(--ccmc-critical)'} icon={Phone} />
            <StatCard label="Invalid Phone"   value={data.invalid_phone}   color={'var(--ccmc-warning)'} icon={AlertTriangle} />
            <StatCard label="Missing RCH ID"  value={data.missing_rch}     color={'var(--ccmc-warning)'} icon={AlertCircle} />
            <StatCard label="Missing EDD"     value={data.missing_edd}     color={'var(--ccmc-warning)'} icon={AlertCircle} />
            <StatCard label="Duplicate Phone" value={data.duplicate_phone} color={'var(--ccmc-warning)'} icon={AlertTriangle} />
            <StatCard label="Duplicate RCH"   value={data.duplicate_rch}   color={'var(--ccmc-warning)'} icon={AlertTriangle} />
          </div>

          {/* Summary banner */}
          <div className="rounded-xl p-4 flex items-center gap-4"
            style={{ background: 'var(--ccmc-pill-success-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-good) 35%, transparent)' }}>
            <CheckCircle className="w-8 h-8 flex-shrink-0" style={{ color: 'var(--ccmc-good)' }} />
            <div>
              <div className="text-sm font-semibold text-white">
                {data.total_records?.toLocaleString()} records analysed across all PHC sheets
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                Quality score: <span style={{ color: (data.quality_score >= 80 ? 'var(--ccmc-good)' : data.quality_score >= 60 ? 'var(--ccmc-warning)' : 'var(--ccmc-critical)') }}>
                  {data.quality_score}%
                </span> &nbsp;·&nbsp;
                {data.missing_name + data.missing_phone + data.invalid_phone + data.duplicate_phone + data.duplicate_rch} total issues detected
              </div>
            </div>
          </div>

          {/* Tab navigation */}
          <div className="flex gap-1 p-1 rounded-xl" style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border)' }}>
            {tabs.map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className="flex-1 py-2 rounded-lg text-xs font-semibold transition-all"
                style={{
                  background: tab === t.id ? `color-mix(in srgb, ${t.color} 8%, transparent)` : 'transparent',
                  color: tab === t.id ? t.color : 'var(--ccmc-text-hint)',
                  border: tab === t.id ? `1px solid color-mix(in srgb, ${t.color} 19%, transparent)` : '1px solid transparent',
                }}>
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab content */}
          {tab === 'missing' && (
            <div className="space-y-4">
              <RecordsTable title="Missing Mother Name" records={data.missing_name_records || []}
                color={'var(--ccmc-critical)'} />
              <RecordsTable title="Missing Phone Number" records={data.missing_phone_records || []}
                color={'var(--ccmc-critical)'} />
            </div>
          )}
          {tab === 'invalid' && (
            <RecordsTable title="Invalid Phone Numbers" records={data.invalid_phone_records || []}
              color={'var(--ccmc-warning)'} />
          )}
          {tab === 'duplicates' && (
            <div className="space-y-4">
              <RecordsTable title="Duplicate Phone Numbers" records={data.duplicate_phone_records || []}
                color={'var(--ccmc-warning)'} />
              <RecordsTable title="Duplicate RCH IDs" records={data.duplicate_rch_records || []}
                color={'var(--ccmc-warning)'} />
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-20 text-slate-500">
          Failed to load validation data. Ensure the backend is running.
        </div>
      )}
    </div>
  );
}
