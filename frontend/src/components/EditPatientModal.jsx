import { useState } from 'react';
import Dialog from './Dialog';
import { X, Pencil, RotateCcw } from 'lucide-react';
import { saveJson } from '../api';

const API = '/api';


/* Editable fields, grouped for the form layout. */
const SECTIONS = [
  {
    title: 'Pregnancy',
    fields: [
      { key: 'edd',     label: 'EDD',     placeholder: 'DD-MM-YYYY' },
      { key: 'lmp',     label: 'LMP',     placeholder: 'DD-MM-YYYY' },
      { key: 'weeks',   label: 'Weeks' },
      { key: 'gravida', label: 'Gravida' },
      { key: 'para',    label: 'Para' },
    ],
  },
  {
    title: 'Vitals & Labs',
    fields: [
      { key: 'hb',            label: 'Hb' },
      { key: 'bp',            label: 'BP' },
      { key: 'weight',        label: 'Weight' },
      { key: 'height',        label: 'Height' },
      { key: 'blood_group',   label: 'Blood Group' },
      { key: 'gct',           label: 'GCT' },
      { key: 'ppbs',          label: 'PPBS / FBS' },
      { key: 'tsh',           label: 'TSH' },
      { key: 'usg',           label: 'USG' },
      { key: 'echo_ecg',      label: 'Echo / ECG' },
      { key: 'urine_routine', label: 'Urine Routine' },
      { key: 'sputum_afb',    label: 'Sputum AFB' },
    ],
  },
  {
    title: 'Contact & Identity',
    fields: [
      { key: 'mother_name',  label: 'Mother Name' },
      { key: 'cell_no',      label: 'Mobile Number' },
      { key: 'husband_name', label: 'Husband Name' },
      { key: 'address',      label: 'Address', wide: true },
    ],
  },
  {
    title: 'Risk & Follow-Up',
    fields: [
      { key: 'high_risk_raw',   label: 'High Risk Factors', wide: true, textarea: true },
      { key: 'birth_plan',      label: 'Birth Plan' },
      { key: 'referral',        label: 'Referral' },
      { key: 'last_visit_date', label: 'Last Visit', placeholder: 'DD-MM-YYYY' },
      { key: 'next_visit_date', label: 'Next Visit', placeholder: 'DD-MM-YYYY' },
    ],
  },
];

const cleanVal = (v) => (v === null || v === undefined || v === 'nan' ? '' : String(v));

/**
 * Edit patient details (EDD, Hb, BP…). Sends only changed fields as an app
 * override; days-to-EDD and risk category are recomputed server-side.
 */
export default function EditPatientModal({ patient, onClose, onSaved }) {
  const initial = {};
  for (const s of SECTIONS) for (const f of s.fields) initial[f.key] = cleanVal(patient?.[f.key]);

  const [form,   setForm]   = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  if (!patient) return null;

  const changedKeys = Object.keys(form).filter(k => form[k] !== initial[k]);

  const save = async () => {
    if (changedKeys.length === 0) { onClose(); return; }
    setSaving(true);
    setError('');
    const updates = Object.fromEntries(changedKeys.map(k => [k, form[k]]));
    try {
      const d = await saveJson(`${API}/patients/${patient.uid}`, { updates }, 'PATCH');
      onSaved?.(d.patient);
      onClose();
    } catch (e) { setError(e.message); setSaving(false); }
  };

  const resetOverrides = async () => {
    if (!window.confirm('Remove every change made in this app for this mother, including any delivery or abortion record, and show the spreadsheet values again?')) return;
    setSaving(true);
    setError('');
    try {
      const d = await saveJson(`${API}/patients/${patient.uid}/overrides`, {}, 'DELETE');
      onSaved?.(d.patient);
      onClose();
    } catch (e) { setError(e.message); setSaving(false); }
  };

  const inputStyle = {
    background: 'var(--ccmc-surface)',
    border: '1px solid var(--ccmc-border)',
    color: 'var(--ccmc-text)',
  };

  const hasOverrides = (patient.edited_fields && patient.edited_fields.length > 0)
    || patient.delivery_source === 'app'
    || patient.is_aborted;

  return (
    <Dialog label="Edit Patient Details" onClose={onClose} className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      style={{ background: 'var(--ccmc-modal-backdrop)' }}
      onClick={onClose}>
      <div className="w-full max-w-2xl rounded-xl flex flex-col"
        style={{ background: 'var(--ccmc-panel)', border: '1px solid color-mix(in srgb, var(--ccmc-info) 35%, transparent)', maxHeight: '90vh' }}
        onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-3 flex-shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ background: 'var(--ccmc-info-bg)' }}>
              <Pencil className="w-4 h-4" style={{ color: 'var(--ccmc-info)' }} />
            </div>
            <div>
              <h3 className="text-sm font-semibold" style={{ color: 'var(--ccmc-text)' }}>Edit Patient Details</h3>
              <p className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                {patient.mother_name || 'Unknown'} · {patient.phc_display || ''} · changes are saved as app
                overrides on top of the spreadsheet
              </p>
            </div>
          </div>
          <button aria-label="Close" onClick={onClose}><X className="w-4 h-4" style={{ color: 'var(--ccmc-text-hint)' }} /></button>
        </div>

        {/* Scrollable form body */}
        <div className="flex-1 overflow-y-auto px-6 pb-2 space-y-4">
          {SECTIONS.map(section => (
            <div key={section.title}>
              <div className="text-xs font-semibold mb-2"
                style={{ color: 'var(--ccmc-text-sec)' }}>
                {section.title}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {section.fields.map(f => (
                  <label key={f.key} className={`block ${f.wide ? 'col-span-2 sm:col-span-3' : ''}`}>
                    <span className="text-xs font-semibold"
                      style={{ color: form[f.key] !== initial[f.key] ? 'var(--ccmc-warning)' : 'var(--ccmc-text-hint)' }}>
                      {f.label}{form[f.key] !== initial[f.key] ? ' •' : ''}
                    </span>
                    {f.textarea ? (
                      <textarea value={form[f.key]} rows={2}
                        onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                        placeholder={f.placeholder || ''}
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg text-xs outline-none resize-none"
                        style={inputStyle} />
                    ) : (
                      <input value={form[f.key]}
                        onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                        placeholder={f.placeholder || ''}
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg text-xs outline-none"
                        style={inputStyle} />
                    )}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 flex-shrink-0 space-y-2"
          style={{ borderTop: '1px solid var(--ccmc-border)' }}>
          {error && <p className="text-xs font-semibold" style={{ color: 'var(--ccmc-critical)' }}>{error}</p>}
          <div className="flex items-center gap-2">
            <button onClick={save} disabled={saving}
              className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-on-accent"
              style={{ background: 'var(--ccmc-accent-fill)', opacity: saving ? 0.7 : 1 }}>
              {saving ? 'Saving…' : changedKeys.length > 0
                ? `Save ${changedKeys.length} Change${changedKeys.length > 1 ? 's' : ''}`
                : 'Nothing Changed'}
            </button>
            {hasOverrides && (
              <button onClick={resetOverrides} disabled={saving}
                title="Remove all app edits and revert to spreadsheet values"
                className="px-3 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                style={{ background: 'var(--ccmc-pill-critical-bg)', border: '1px solid color-mix(in srgb, var(--ccmc-critical) 35%, transparent)', color: 'var(--ccmc-pill-critical-text)' }}>
                <RotateCcw className="w-3 h-3" />
                Reset to Sheet
              </button>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
