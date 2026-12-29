import {
  LayoutDashboard, ShieldCheck, Users, Activity, Baby, Phone, CalendarCheck, Bell,
  BarChart2, FileText, LogOut, TrendingUp, ClipboardList, CheckSquare, X, HeartCrack,
} from 'lucide-react';

const everyone = () => true;
const officer = (user) => user.full_access === true;
const team = (user) => user.role.startsWith('HRT');

const NAV_SECTIONS = [
  { label: 'Overview', items: [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard, show: everyone },
    { id: 'executive', label: 'Executive Analytics', icon: TrendingUp, show: officer },
  ] },
  { label: 'Daily work', items: [
    { id: 'workflow', label: 'Daily Workflow', icon: CheckSquare, show: team },
    { id: 'approvals', label: 'Approval Queue', icon: ClipboardList, show: officer },
    { id: 'alerts', label: 'Alerts Center', icon: Bell, show: everyone },
    { id: 'calls', label: 'Call Tracking', icon: Phone, show: everyone },
    { id: 'followups', label: 'Follow-Up Tracking', icon: CalendarCheck, show: everyone },
  ] },
  { label: 'Mothers', items: [
    { id: 'patients', label: 'Patient Explorer', icon: Users, show: everyone },
    { id: 'risk', label: 'Risk Factors', icon: Activity, show: everyone },
    { id: 'delivery', label: 'Delivery Monitoring', icon: Baby, show: everyone },
    { id: 'abortions', label: 'Abortions', icon: HeartCrack, show: everyone },
  ] },
  { label: 'Reporting', items: [
    { id: 'phc', label: 'PHC Analytics', icon: BarChart2, show: everyone },
    { id: 'validation', label: 'Data Validation', icon: ShieldCheck, show: everyone },
    { id: 'reports', label: 'Reports & Exports', icon: FileText, show: everyone },
  ] },
];

export default function Sidebar({ activePage, setActivePage, user, onLogout, mobileOpen, onMobileClose }) {
  const current = activePage === 'patient-profile' ? 'patients' : activePage;
  return (
    <>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" style={{ background: 'var(--ccmc-modal-backdrop)' }} onClick={onMobileClose} />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 flex flex-col flex-shrink-0 print:hidden
          transition-transform duration-200 ease-out lg:static lg:visible lg:translate-x-0 lg:transition-none
          ${mobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'}`}
        style={{ background: 'var(--ccmc-panel)', borderRight: '1px solid var(--ccmc-border)' }}
      >
        <div className="h-16 px-4 flex items-center gap-3 flex-shrink-0" style={{ borderBottom: '1px solid var(--ccmc-border)' }}>
          <span className="w-9 h-9 rounded-full flex items-center justify-center overflow-hidden flex-shrink-0"
            style={{ background: 'white', border: '1px solid var(--ccmc-border)' }}>
            <img src="/images/ccmc-logo.png" alt="" className="w-8 h-8 object-contain" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold leading-tight">CCMC Health</span>
            <span className="block text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>High Risk Mother Tracker</span>
          </span>
          <button onClick={onMobileClose} className="p-2 rounded-lg lg:hidden" aria-label="Close menu">
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Main menu" className="flex-1 px-3 pb-4 overflow-y-auto">
          {NAV_SECTIONS.map(({ label, items }) => (
            <div key={label}>
              <div className="nav-section-label">{label}</div>
              {items.filter((item) => item.show(user)).map(({ id, label: name, icon: Icon }) => (
                <button key={id} onClick={() => setActivePage(id)} aria-current={current === id ? 'page' : undefined}
                  className={`nav-item ${current === id ? 'active' : ''}`}>
                  <Icon aria-hidden="true" className="w-[18px] h-[18px] flex-shrink-0" strokeWidth={1.75} />
                  <span className="truncate">{name}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="p-3 flex-shrink-0" style={{ borderTop: '1px solid var(--ccmc-border)' }}>
          <div className="px-3 pb-2">
            <div className="text-sm font-semibold truncate">{user.name}</div>
            <div className="text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>{user.role}</div>
          </div>
          <button onClick={onLogout} className="nav-item">
            <LogOut aria-hidden="true" className="w-[18px] h-[18px] flex-shrink-0" strokeWidth={1.75} />
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
}
