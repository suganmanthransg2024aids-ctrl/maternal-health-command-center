export const HRT_TEAMS = [
  { value: 'HRT1', code: 'HRT1', label: 'Abarna D' },
  { value: 'HRT2', code: 'HRT2', label: 'Girija' },
  { value: 'HRT3', code: 'HRT3', label: 'Nivetha' },
  { value: 'HRT4', code: 'HRT4', label: 'Pavithraa M' },
  { value: 'HRT5', code: 'HRT5', label: 'Pavithra' },
  { value: 'HRT6', code: 'HRT6', label: 'Ishwarya' },
  { value: 'HRT7', code: 'HRT7', label: 'Swetha' },
  { value: 'HRT8', code: 'HRT8', label: 'Abarna V' },
];

export const USER_GROUPS = [
  { label: 'Officers', options: [
    { value: 'CHO', code: 'CHO', label: 'City Health Officer' },
    { value: 'DMCHO', code: 'DMCHO', label: 'District MCH Officer' },
  ] },
  { label: 'Tracking teams', options: HRT_TEAMS },
];

export const HRT_FILTER = [{ value: '', label: 'All HRTs' }, ...HRT_TEAMS];

export const phcFilter = (phcs) => [
  { value: '', label: 'All PHCs' },
  ...phcs.map((p) => ({ value: p.phc_key, label: p.phc_display, count: p.count })),
];
