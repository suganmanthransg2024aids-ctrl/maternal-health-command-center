import { useState, useRef } from 'react';
import {
  Bell, RefreshCw, CheckCircle, AlertTriangle, Info,
  Sun, Moon, X, Upload, Menu,
} from 'lucide-react';

export default function Header({ user, backendOK, lastSync, syncing, onRefresh, notifications, clearNotifications, theme, toggleTheme, onMenuToggle }) {
  const [showBell,    setShowBell]    = useState(false);
  const [uploading,   setUploading]   = useState(false);
  const [uploadMsg,   setUploadMsg]   = useState(null);
  const fileInputRef = useRef();

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadMsg(null);
    const form = new FormData();
    form.append('file', file);
    try {
      const r = await fetch('/api/upload-excel', { method: 'POST', body: form });
      const d = await r.json();
      if (d.success) {
        setUploadMsg({ type: 'ok', text: d.message });
        setTimeout(() => setUploadMsg(null), 6000);
      } else {
        setUploadMsg({ type: 'err', text: d.error || 'Upload failed' });
      }
    } catch {
      setUploadMsg({ type: 'err', text: 'Could not reach server' });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };
  const unread = notifications.length;
  const dark   = theme !== 'bright';

  const typeIcon = (type) => {
    if (type === 'SUCCESS') return <CheckCircle className="w-3.5 h-3.5" style={{ color: 'var(--ccmc-good)' }} />;
    if (type === 'ERROR')   return <AlertTriangle className="w-3.5 h-3.5" style={{ color: 'var(--ccmc-critical)' }} />;
    return <Info className="w-3.5 h-3.5" style={{ color: 'var(--ccmc-info)' }} />;
  };

  return (
    <header className="h-16 px-3 sm:px-6 flex items-center justify-between gap-3 flex-shrink-0 print:hidden"
      style={{ background: 'var(--ccmc-panel)', borderBottom: '1px solid var(--ccmc-border)' }}>
      <div className="flex items-center gap-3 min-w-0">
        <button onClick={onMenuToggle} className="btn-ghost lg:hidden" aria-label="Open menu">
          <Menu className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2 text-sm min-w-0" role="status">
          <span className="live-dot flex-shrink-0" style={{ background: `var(--ccmc-${backendOK ? 'good' : 'critical'})` }} />
          <span className="font-medium">{backendOK ? 'Connected' : 'Not connected'}</span>
          {lastSync && (
            <span className="hidden md:inline truncate" style={{ color: 'var(--ccmc-text-hint)' }}>Updated {lastSync}</span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">

        <button onClick={toggleTheme} className="btn-ghost" aria-label={dark ? 'Use light theme' : 'Use dark theme'}>
          {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Upload Excel — CHO / DMCHO only */}
        {(user?.role === 'CHO' || user?.role === 'DMCHO') && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              style={{ display: 'none' }}
              onChange={handleUpload}
            />
            <button onClick={() => fileInputRef.current?.click()} disabled={uploading} className="btn-ghost" aria-label="Upload Excel file">
              <Upload className="w-4 h-4" />
              <span className="hidden sm:inline">{uploading ? 'Uploading…' : 'Upload'}</span>
            </button>
          </>
        )}

        <button onClick={onRefresh} disabled={syncing} className="btn-ghost" aria-label="Refresh data">
          <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">{syncing ? 'Refreshing…' : 'Refresh'}</span>
        </button>

        {/* Upload result toast */}
        {uploadMsg && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[9999] px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3"
            style={{
              background: uploadMsg.type === 'ok' ? 'var(--ccmc-good-bg)' : 'var(--ccmc-critical-bg)',
              border: `1px solid ${uploadMsg.type === 'ok' ? 'color-mix(in srgb, var(--ccmc-good) 35%, transparent)' : 'color-mix(in srgb, var(--ccmc-critical) 35%, transparent)'}`,
            }}>
            {uploadMsg.type === 'ok'
              ? <CheckCircle className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--ccmc-good)' }} />
              : <AlertTriangle className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--ccmc-critical)' }} />}
            <span className="text-sm font-semibold" style={{ color: uploadMsg.type === 'ok' ? 'var(--ccmc-good)' : 'var(--ccmc-critical)' }}>
              {uploadMsg.text}
            </span>
            <button onClick={() => setUploadMsg(null)} className="ml-2">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Bell */}
        <div className="relative">
          <button
            aria-label={`Notifications, ${unread} unread`}
            aria-expanded={showBell}
            onClick={() => setShowBell(!showBell)}
            className="btn-ghost p-2 rounded-lg relative"
            style={{ padding: '7px' }}
          >
            <Bell className="w-4 h-4" style={{ color: unread > 0 ? 'var(--ccmc-info)' : 'var(--ccmc-text-sec)' }} />
            {unread > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full text-xs font-semibold text-white flex items-center justify-center"
                style={{ background: 'var(--ccmc-critical)', lineHeight: 1 }}>
                {Math.min(unread, 9)}
              </span>
            )}
          </button>

          {showBell && (
            <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-xl overflow-hidden z-50 fade-in"
              style={{
                background: 'var(--ccmc-panel)',
                border: '1px solid var(--ccmc-border)',
              }}>
              <div className="flex items-center justify-between px-5 py-3.5"
                style={{ borderBottom: '1px solid var(--ccmc-border)' }}>
                <span className="text-xs font-semibold" style={{ color: 'var(--ccmc-text)' }}>
                  Notifications
                </span>
                <div className="flex items-center gap-3">
                  {unread > 0 && (
                    <button
                      onClick={() => { clearNotifications(); setShowBell(false); }}
                      className="text-xs font-semibold"
                      style={{ color: 'var(--ccmc-info)' }}
                    >
                      Clear all
                    </button>
                  )}
                  <button onClick={() => setShowBell(false)} style={{ color: 'var(--ccmc-text-hint)' }}>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="max-h-72 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="px-5 py-8 text-center text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>
                    No new notifications
                  </div>
                ) : notifications.slice(0, 10).map(n => (
                  <div key={n.id} className="px-4 py-3 flex gap-3 transition-colors"
                    style={{ borderBottom: '1px solid var(--ccmc-border)' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--ccmc-hover)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                    <div className="mt-0.5 flex-shrink-0">{typeIcon(n.type)}</div>
                    <div>
                      <div className="text-xs font-semibold leading-tight" style={{ color: 'var(--ccmc-text)' }}>{n.title}</div>
                      <div className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--ccmc-text-hint)' }}>{n.message}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
