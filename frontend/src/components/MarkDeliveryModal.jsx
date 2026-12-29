import { useState } from 'react';
import Dialog from './Dialog';
import { X, Baby, HeartCrack, CheckCircle2, RotateCcw } from 'lucide-react';
import { saveJson } from '../api';

const API = '/api';


const DELIVERY_MODES = ['NVD', 'LSCS', 'Assisted', 'Other'];
const ABORTION_TYPES = ['Spontaneous', 'MTP', 'Missed', 'Incomplete', 'Other'];

/**
 * Pregnancy Outcome modal — assign a mother to Delivery OR Abortion (or undo).
 * Available from every portal; saved as an app override so it survives the
 * Google Sheets re-sync. Delivered mothers flow into the Delivered KPI + PN
 * monitoring; aborted mothers flow into the Abortions page and leave all
 * due/AN lists.
 */
export default function MarkDeliveryModal({ patient, onClose, onSaved }) {
  const today = new Date().toISOString().slice(0, 10);
  const [tab,     setTab]     = useState(patient?.is_aborted ? 'abortion' : 'delivery');
  const [date,    setDate]    = useState(today);
  const [mode,    setMode]    = useState('NVD');
  const [abType,  setAbType]  = useState('Spontaneous');
  const [place,   setPlace]   = useState('');
  const [remarks, setRemarks] = useState('');
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState('');

  if (!patient) return null;

  const accent = (tab === 'delivery' ? 'var(--ccmc-good)' : 'var(--ccmc-critical)');

  const post = async (path, body) => {
    setSaving(true);
    setError('');
    try {
      const d = await saveJson(`${API}/patients/${patient.uid}/${path}`, body);
      onSaved?.(d.patient);
      onClose();
    } catch (e) { setError(e.message); setSaving(false); }
  };

  const save = () => {
    if (tab === 'delivery') {
      post('delivery', {
        delivered: true, delivery_date: date, delivery_mode: mode,
        delivery_place: place, remarks,
      });
    } else {
      post('abortion', {
        aborted: true, abortion_date: date, abortion_type: abType,
        abortion_place: place, remarks,
      });
    }
  };

  const undoDelivery = () => post('delivery', { delivered: false });
  const undoAbortion = () => post('abortion', { aborted: false });

  const inputStyle = {
    background: 'var(--ccmc-surface)',
    border: '1px solid var(--ccmc-border)',
    color: 'var(--ccmc-text)',
  };

  const typeOptions = tab === 'delivery' ? DELIVERY_MODES : ABORTION_TYPES;
  const typeValue   = tab === 'delivery' ? mode : abType;
  const setType     = tab === 'delivery' ? setMode : setAbType;

  return (
    <Dialog label="Pregnancy Outcome" onClose={onClose} className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      style={{ background: 'var(--ccmc-modal-backdrop)' }}
      onClick={onClose}>
      <div className="w-full max-w-md rounded-xl p-6"
        style={{ background: 'var(--ccmc-panel)', border: `1px solid color-mix(in srgb, ${accent} 33%, transparent)` }}
        onClick={e => e.stopPropagation()}>

        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ background: `color-mix(in srgb, ${accent} 13%, transparent)` }}>
              {tab === 'delivery'
                ? <Baby className="w-4 h-4" style={{ color: accent }} />
                : <HeartCrack className="w-4 h-4" style={{ color: accent }} />}
            </div>
            <h3 className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)' }}>
              Pregnancy Outcome
            </h3>
          </div>
          <button aria-label="Close" onClick={onClose}><X className="w-4 h-4" style={{ color: 'var(--ccmc-text-hint)' }} /></button>
        </div>
        <p className="text-xs mb-4" style={{ color: 'var(--ccmc-text-hint)' }}>
          {patient.mother_name || 'Unknown'} · {patient.phc_display || ''}
        </p>

        {/* Outcome type tabs */}
        <div className="grid grid-cols-2 gap-2 mb-4">
          <button onClick={() => setTab('delivery')}
            className="flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs font-semibold transition-all"
            style={{
              background: tab === 'delivery' ? 'var(--ccmc-pill-success-bg)' : 'var(--ccmc-surface)',
              border: `1.5px solid ${tab === 'delivery' ? 'var(--ccmc-good)' : 'var(--ccmc-border)'}`,
              color: tab === 'delivery' ? 'var(--ccmc-pill-success-text)' : 'var(--ccmc-text-hint)',
            }}>
            <Baby className="w-3.5 h-3.5" /> Delivery
          </button>
          <button onClick={() => setTab('abortion')}
            className="flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs font-semibold transition-all"
            style={{
              background: tab === 'abortion' ? 'var(--ccmc-pill-critical-bg)' : 'var(--ccmc-surface)',
              border: `1.5px solid ${tab === 'abortion' ? 'var(--ccmc-critical)' : 'var(--ccmc-border)'}`,
              color: tab === 'abortion' ? 'var(--ccmc-pill-critical-text)' : 'var(--ccmc-text-hint)',
            }}>
            <HeartCrack className="w-3.5 h-3.5" /> Abortion
          </button>
        </div>

        {patient.is_delivered && (
          <div className="mb-3 px-3 py-2 rounded-lg text-xs flex items-center gap-2"
            style={{ background: 'var(--ccmc-pill-success-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-good) 35%, transparent)', color: 'var(--ccmc-pill-success-text)' }}>
            <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
            Marked as delivered{patient.delivery_date ? ` on ${patient.delivery_date}` : ''}.
            Saving again updates the details.
          </div>
        )}
        {patient.is_aborted && (
          <div className="mb-3 px-3 py-2 rounded-lg text-xs flex items-center gap-2"
            style={{ background: 'var(--ccmc-pill-critical-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-critical) 35%, transparent)', color: 'var(--ccmc-pill-critical-text)' }}>
            <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
            Marked as abortion{patient.abortion_date ? ` on ${patient.abortion_date}` : ''}.
            Saving again updates the details.
          </div>
        )}

        <div className="space-y-3">
          <label className="block">
            <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-text-hint)' }}>
              {tab === 'delivery' ? 'Delivery Date' : 'Abortion Date'}
            </span>
            <input type="date" value={date} max={today}
              onChange={e => setDate(e.target.value)}
              className="w-full mt-1 px-3 py-2 rounded-lg text-sm outline-none"
              style={inputStyle} />
          </label>

          <div>
            <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-text-hint)' }}>
              {tab === 'delivery' ? 'Delivery Mode' : 'Abortion Type'}
            </span>
            <div className={`grid gap-2 mt-1 ${typeOptions.length === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}>
              {typeOptions.map(m => (
                <button key={m} onClick={() => setType(m)}
                  className="py-2 rounded-lg text-xs font-semibold transition-all"
                  style={{
                    background: typeValue === m ? `color-mix(in srgb, ${accent} 13%, transparent)` : 'var(--ccmc-surface)',
                    border: `1.5px solid ${typeValue === m ? accent : 'var(--ccmc-border)'}`,
                    color: typeValue === m ? accent : 'var(--ccmc-text-hint)',
                  }}>
                  {m}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-text-hint)' }}>
              Place
            </span>
            <input value={place} onChange={e => setPlace(e.target.value)}
              placeholder="e.g. FCH / MCH / Govt Hospital / Private…"
              className="w-full mt-1 px-3 py-2 rounded-lg text-sm outline-none"
              style={inputStyle} />
          </label>

          <label className="block">
            <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-text-hint)' }}>
              Remarks
            </span>
            <textarea value={remarks} onChange={e => setRemarks(e.target.value)} rows={2}
              placeholder={tab === 'delivery' ? 'Baby details, outcome notes… (optional)' : 'Clinical notes… (optional)'}
              className="w-full mt-1 px-3 py-2 rounded-lg text-sm outline-none resize-none"
              style={inputStyle} />
          </label>

          {error && (
            <p className="text-xs font-semibold" style={{ color: 'var(--ccmc-pill-critical-text)' }}>{error}</p>
          )}

          <button onClick={save} disabled={saving}
            className="w-full py-2.5 rounded-lg text-sm font-semibold text-on-accent"
            style={{
              background: tab === 'delivery'
                ? 'var(--ccmc-good)'
                : 'var(--ccmc-critical)',
              opacity: saving ? 0.7 : 1,
            }}>
            {saving ? 'Saving…' : tab === 'delivery' ? 'Confirm Delivery' : 'Confirm Abortion'}
          </button>

          {patient.is_delivered && (
            <button onClick={undoDelivery} disabled={saving}
              className="w-full py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
              style={{ background: 'var(--ccmc-pill-critical-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-critical) 35%, transparent)', color: 'var(--ccmc-pill-critical-text)' }}>
              <RotateCcw className="w-3 h-3" />
              Undo — mark as NOT delivered
            </button>
          )}
          {patient.is_aborted && (
            <button onClick={undoAbortion} disabled={saving}
              className="w-full py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
              style={{ background: 'var(--ccmc-pill-critical-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-critical) 35%, transparent)', color: 'var(--ccmc-pill-critical-text)' }}>
              <RotateCcw className="w-3 h-3" />
              Undo — remove abortion status
            </button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
