/** Each screen has its own address, so Back, Refresh and bookmarks work. */
export const PAGES = [
  'overview', 'executive', 'workflow', 'approvals', 'alerts', 'calls', 'followups',
  'patients', 'patient-profile', 'risk', 'delivery', 'postnatal-risk', 'abortions', 'phc', 'validation', 'reports',
];

const OFFICER_PAGES = new Set(['executive', 'approvals']);

/** The server enforces access. This only avoids opening a page that would stay empty. */
export function canOpen(page, user) {
  if (OFFICER_PAGES.has(page)) return Boolean(user?.full_access);
  return page !== 'workflow' || Boolean(user?.role.startsWith('HRT'));
}

export function readAddress({ pathname, search } = window.location) {
  const [first = '', second = ''] = pathname.split('/').filter(Boolean);
  if (first === 'patients' && second) {
    try { return { page: 'patient-profile', uid: decodeURIComponent(second) }; } catch { return { page: 'patients', uid: null }; }
  }
  const page = first || new URLSearchParams(search).get('page') || 'overview';
  return { page: PAGES.includes(page) && page !== 'patient-profile' ? page : 'overview', uid: null };
}

export function addressOf(page, uid) {
  if (page === 'patient-profile' && uid) return `/patients/${encodeURIComponent(uid)}`;
  return page === 'overview' ? '/' : `/${page}`;
}
