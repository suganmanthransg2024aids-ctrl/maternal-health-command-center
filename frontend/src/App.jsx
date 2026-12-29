import { useState, useEffect, useCallback, useRef } from 'react';
import { AlertTriangle, Zap, Phone, X } from 'lucide-react';
import { useTheme } from './ThemeContext';
import { apiFetch, LOAD_FAILED, SESSION_ENDED } from './api';
import LoginPage            from './components/LoginPage';
import Sidebar              from './components/Sidebar';
import Header               from './components/Header';
import DashboardOverview    from './components/DashboardOverview';
import DataValidationCenter from './components/DataValidationCenter';
import PatientExplorer      from './components/PatientExplorer';
import RiskIntelligence     from './components/RiskIntelligence';
import DeliveryMonitoring   from './components/DeliveryMonitoring';
import AbortionMonitoring   from './components/AbortionMonitoring';
import CallTracking         from './components/CallTracking';
import FollowUpTracking     from './components/FollowUpTracking';
import AlertsCenter         from './components/AlertsCenter';
import PHCAnalytics         from './components/PHCAnalytics';
import Reports              from './components/Reports';
import ExecutiveAnalytics   from './components/ExecutiveAnalytics';
import PatientDrawer        from './components/PatientDrawer';
import DailyWorkflow        from './components/DailyWorkflow';
import ApprovalQueue        from './components/ApprovalQueue';

const API = '/api';

function LoginAlertToast({ toast, onClose }) {
  const { theme } = useTheme();
  const dark = theme !== 'bright';

  useEffect(() => {
    const t = setTimeout(onClose, 12000);
    return () => clearTimeout(t);
  }, [onClose]);

  if (!toast) return null;
  const items = [
    toast.due_today  > 0 && { icon: Zap,           color: '#DC2626', label: `${toast.due_today} mother${toast.due_today > 1 ? 's' : ''} DUE TODAY` },
    toast.due_3days  > 0 && { icon: AlertTriangle,  color: '#EA580C', label: `${toast.due_3days} due in next 3 days` },
    toast.nc_5x      > 0 && { icon: Phone,          color: '#60A5FA', label: `${toast.nc_5x} mothers unreachable (5+ attempts)` },
  ].filter(Boolean);

  if (items.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[9999] w-80 max-w-[calc(100vw-2.5rem)] rounded-xl shadow-2xl overflow-hidden"
      style={{
        background: dark ? '#0F1729' : '#FFFFFF',
        border: `1px solid ${dark ? 'rgba(239,68,68,0.4)' : 'rgba(220,38,38,0.25)'}`,
        boxShadow: dark ? '0 8px 32px rgba(0,0,0,0.5)' : '0 8px 32px rgba(0,0,0,0.12)',
      }}>
      <div className="flex items-center justify-between px-4 py-2.5"
        style={{
          background: dark ? 'rgba(239,68,68,0.12)' : '#FEF2F2',
          borderBottom: `1px solid ${dark ? 'rgba(239,68,68,0.2)' : '#FEE2E2'}`,
        }}>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full animate-pulse" style={{ background: '#DC2626' }} />
          <span className="text-xs font-bold" style={{ color: dark ? '#FCA5A5' : '#B91C1C', fontFamily: 'Poppins,sans-serif' }}>
            DASHBOARD ALERTS
          </span>
        </div>
        <button aria-label="Close alert" onClick={onClose} className="w-5 h-5 flex items-center justify-center rounded"
          style={{ color: dark ? '#94A3B8' : '#94A3B8' }}>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="px-4 py-3 space-y-2">
        {items.map(({ icon: Icon, color, label }, i) => (
          <div key={i} className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ background: `${color}18` }}>
              <Icon className="w-3.5 h-3.5" style={{ color }} />
            </div>
            <span className="text-xs font-semibold" style={{ color: dark ? '#E2E8F0' : '#334155' }}>{label}</span>
          </div>
        ))}
      </div>
      <div className="px-4 pb-3">
        <p className="text-[10px]" style={{ color: dark ? '#475569' : '#94A3B8' }}>
          Go to Alerts Center for full details
        </p>
      </div>
    </div>
  );
}

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const [user,       setUser]       = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [restoring,  setRestoring]  = useState(true);
  const [activePage, setActivePage] = useState('overview');
  const [stats,      setStats]      = useState(null);
  const [lastSync,   setLastSync]   = useState(null);
  const [syncing,    setSyncing]    = useState(false);
  const [backendOK,  setBackendOK]  = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loginToast, setLoginToast] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false); // mobile drawer only

  // Auto-sync: tracks backend sync_count to detect Excel reloads
  const syncCountRef = useRef(0);

  // Patient drawer state (global — any page can open it)
  const [drawerUid,  setDrawerUid]  = useState(null);
  // Patient full-page state (for "View Full Record" from drawer)
  const [fullPageUid, setFullPageUid] = useState(null);
  // Coordinated refresh trigger: signals all active sub-pages to re-fetch
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  useEffect(() => {
    const onFail = () => setLoadFailed(true);
    window.addEventListener(LOAD_FAILED, onFail);
    return () => window.removeEventListener(LOAD_FAILED, onFail);
  }, []);

  // Restore session from the server's cookie
  useEffect(() => {
    fetch(`${API}/me`)
      .then(r => (r.ok ? r.json() : null))
      .then(setUser)
      .catch(() => {})
      .finally(() => setRestoring(false));
  }, []);

  const handleLogin = async (userData) => {
    setUser(userData);
    try {
      const r = await apiFetch(`${API}/alerts?role=${userData.role}`);
      const d = await r.json();
      if ((d.due_today || 0) + (d.due_3days || 0) + (d.nc_5x_count || 0) > 0) {
        setLoginToast({ due_today: d.due_today || 0, due_3days: d.due_3days || 0, nc_5x: d.nc_5x_count || 0 });
      }
    } catch { /* silent */ }
  };

  const clearSession = useCallback(() => {
    setUser(null);
    setStats(null);
    setNotifications([]);
    setLoginToast(null);
    setActivePage('overview');
    setDrawerUid(null);
    setFullPageUid(null);
  }, []);

  const handleLogout = async () => {
    try {
      const r = await fetch(`${API}/logout`, { method: 'POST' });
      if (!r.ok) throw new Error();
      clearSession();
    } catch {
      pushNotification('Still signed in', 'Could not reach the server to sign out. Try again.', 'ERROR');
    }
  };

  useEffect(() => {
    window.addEventListener(SESSION_ENDED, clearSession);
    return () => window.removeEventListener(SESSION_ENDED, clearSession);
  }, [clearSession]);

  const ping = useCallback(async () => {
    try {
      const r = await apiFetch(`${API}/health`);
      if (r.ok) {
        const d = await r.json();
        setBackendOK(d.status === 'ONLINE');
        setLastSync(new Date().toLocaleTimeString());
      }
    } catch { setBackendOK(false); }
  }, []);

  const loadStats = useCallback(async () => {
    if (!user) return;
    try {
      const r = await apiFetch(`${API}/stats?role=${user.role}`);
      if (r.ok) setStats(await r.json());
    } catch { /* silent */ }
  }, [user]);

  // ── Manual Refresh: Instant UI update + background sheet sync check ─────
  const handleRefresh = async () => {
    setSyncing(true);
    try {
      // 1. Instantly reload stats & signal currently active screen to reload
      await loadStats();
      setRefreshTrigger(t => t + 1);
      setLastSync(new Date().toLocaleTimeString());

      // 2. Trigger background check for any new Google Sheets changes
      const res = await apiFetch(`${API}/refresh`, { method: 'POST' });
      if (!res.ok) throw new Error('Refresh failed');
      const data = await res.json();
      const src = data.source === 'google_sheets' ? 'Google Sheets' : 'database';
      const rec = data.records ? ` — ${data.records.toLocaleString()} records live` : '';
      pushNotification(
        'Data Refreshed',
        `Dashboard records updated from ${src}${rec}.`,
        'SUCCESS'
      );
    } catch {
      pushNotification('Refresh failed', 'Could not reach the server. The figures shown may be out of date.', 'ERROR');
    } finally {
      setSyncing(false);
    }
  };

  const pushNotification = (title, message, type) => {
    setNotifications(prev => [{ id: Date.now(), title, message, type }, ...prev.slice(0, 19)]);
  };

  // Initial load on user login
  useEffect(() => {
    if (user) {
      ping();
      loadStats();
    }
  }, [user, ping, loadStats]);

  // ── Unified 5-Minute Master Pulse + Page Visibility Detection ──────────
  // Replaces independent 10s/15s/30s polling loops with a single, gentle 5-minute pulse.
  // When the browser tab is minimized or hidden, polling pauses completely to save bandwidth.
  useEffect(() => {
    if (!user) return;

    const checkMasterSync = async () => {
      // If user minimized or switched away from tab, do not make any requests
      if (typeof document !== 'undefined' && document.hidden) return;

      try {
        const r = await apiFetch(`${API}/sync-status`);
        if (!r.ok) {
          setBackendOK(false);
          return;
        }
        setBackendOK(true);
        const d = await r.json();

        // If the server's sync_count increased (due to Excel reload or Google Sheet webhook edit):
        if (d.sync_count > syncCountRef.current && syncCountRef.current > 0) {
          await loadStats();
          setRefreshTrigger(t => t + 1);
          setLastSync(new Date().toLocaleTimeString());
          pushNotification(
            'Data Auto-Updated',
            `Latest updates synced — ${(d.records || 0).toLocaleString()} records live.`,
            'SUCCESS'
          );
        }
        syncCountRef.current = d.sync_count;
      } catch {
        setBackendOK(false);
      }
    };

    // 5-minute interval (300,000 ms)
    const FIVE_MINUTES_MS = 5 * 60 * 1000;
    const timer = setInterval(checkMasterSync, FIVE_MINUTES_MS);

    // When staff switches back into this tab, check immediately
    const handleVisibility = () => {
      if (!document.hidden) {
        checkMasterSync();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user, loadStats]);

  // Opens the patient drawer overlay on any page
  const openPatient = (uid) => {
    setDrawerUid(uid);
  };

  // Opens the full patient profile page (from drawer "View Full Record")
  const openPatientFullPage = (uid) => {
    setDrawerUid(null);
    setFullPageUid(uid);
    setActivePage('patient-profile');
  };

  if (restoring) return null;
  if (!user) return <LoginPage onLogin={handleLogin} />;

  const renderPage = () => {
    const commonProps = { user, openPatient, refreshTrigger };
    switch (activePage) {
      case 'overview':
        return <DashboardOverview stats={stats} user={user} onRefresh={handleRefresh}
                  syncing={syncing} setActivePage={setActivePage} openPatient={openPatient}
                  refreshTrigger={refreshTrigger} />;
      case 'workflow':
        return <DailyWorkflow user={user} />;
      case 'approvals':
        return <ApprovalQueue user={user} />;
      case 'executive':
        return <ExecutiveAnalytics user={user} />;
      case 'validation':
        return <DataValidationCenter user={user} />;
      case 'patients':
        return <PatientExplorer {...commonProps} />;
      case 'patient-profile':
        return <PatientExplorer {...commonProps} defaultUid={fullPageUid}
                  onBack={() => setActivePage('patients')} />;
      case 'risk':
        return <RiskIntelligence {...commonProps} />;
      case 'delivery':
        return <DeliveryMonitoring {...commonProps} />;
      case 'abortions':
        return <AbortionMonitoring {...commonProps} />;
      case 'calls':
        return <CallTracking {...commonProps} />;
      case 'followups':
        return <FollowUpTracking {...commonProps} />;
      case 'alerts':
        return <AlertsCenter {...commonProps} setActivePage={setActivePage} />;
      case 'phc':
        return <PHCAnalytics {...commonProps} />;
      case 'reports':
        return <Reports {...commonProps} />;
      default:
        return (
          <div className="flex items-center justify-center h-full">
            <p className="text-slate-500 font-semibold uppercase tracking-wider">
              Module coming soon
            </p>
          </div>
        );
    }
  };

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--ccmc-bg)' }}>
      <a href="#main" className="skip-link">Skip to main content</a>
      <Sidebar
        activePage={activePage}
        setActivePage={(id) => { setActivePage(id); setSidebarOpen(false); }}
        user={user}
        onLogout={handleLogout}
        stats={stats}
        mobileOpen={sidebarOpen}
        onMobileClose={() => setSidebarOpen(false)}
      />
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <Header
          user={user}
          backendOK={backendOK}
          lastSync={lastSync}
          syncing={syncing}
          onRefresh={handleRefresh}
          notifications={notifications}
          clearNotifications={() => setNotifications([])}
          stats={stats}
          theme={theme}
          toggleTheme={toggleTheme}
          onMenuToggle={() => setSidebarOpen(true)}
        />
        <main
          id="main"
          tabIndex={-1}
          className="flex-1 overflow-y-auto p-4 sm:p-5 lg:p-7"
          style={{ background: 'var(--ccmc-bg)' }}
        >
          {loadFailed && (
            <div role="alert" className="mb-4 px-4 py-3 rounded-lg text-sm font-semibold flex items-center justify-between gap-3"
              style={{ background: 'var(--ccmc-pill-critical-bg)', color: 'var(--ccmc-pill-critical-text)' }}>
              <span>Some information could not be loaded. Lists and figures may be incomplete. Check your connection and refresh.</span>
              <button onClick={() => setLoadFailed(false)} aria-label="Dismiss warning"><X className="w-4 h-4" /></button>
            </div>
          )}
          {renderPage()}
        </main>
      </div>

      {/* Global Patient Drawer — renders over any page */}
      {drawerUid && (
        <PatientDrawer
          uid={drawerUid}
          user={user}
          onClose={() => setDrawerUid(null)}
          onViewFull={openPatientFullPage}
        />
      )}

      {/* Login alert pop-out */}
      <LoginAlertToast toast={loginToast} onClose={() => setLoginToast(null)} />
    </div>
  );
}
