import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import SaveError from './SaveError';
import UserPicker from './UserPicker';

const API = '/api';

const USER_GROUPS = [
  { label: 'Officers', options: [
    { id: 'CHO', name: 'City Health Officer' },
    { id: 'DMCHO', name: 'District MCH Officer' },
  ] },
  { label: 'Tracking teams', options: [
    { id: 'HRT1', name: 'Abarna D' }, { id: 'HRT2', name: 'Girija' },
    { id: 'HRT3', name: 'Nivetha' }, { id: 'HRT4', name: 'Pavithraa M' },
    { id: 'HRT5', name: 'Pavithra' }, { id: 'HRT6', name: 'Ishwarya' },
    { id: 'HRT7', name: 'Swetha' }, { id: 'HRT8', name: 'Abarna V' },
  ] },
];

function Logo({ src, name, detail }) {
  return (
    <div className="flex items-center gap-3">
      <img src={src} alt="" className="h-12 sm:h-15 w-auto flex-shrink-0" />
      <span>
        <span className="block text-sm font-semibold">{name}</span>
        <span className="block text-xs" style={{ color: 'var(--ccmc-text-hint)' }}>{detail}</span>
      </span>
    </div>
  );
}

export default function LoginPage({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!username || !password) { setError('Choose your user ID and enter your password.'); return; }
    setLoading(true);
    try {
      const res = await fetch(`${API}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (data.success) onLogin(data);
      else setError(data.message || 'The user ID or password is not correct.');
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally { setLoading(false); }
  };

  return (
    <main className="min-h-dvh flex flex-col">
      <header className="px-5 sm:px-10 py-3 sm:py-5 flex flex-wrap items-center justify-between gap-3 sm:gap-5"
        style={{ borderBottom: '1px solid var(--ccmc-border)' }}>
        <Logo src="/images/ccmc-logo.webp" name="Coimbatore City Municipal Corporation" detail="Maternal Healthcare Division" />
        <Logo src="/images/tn-emblem.webp" name="Government of Tamil Nadu" detail="National Health Mission" />
      </header>

      <div className="flex-1 w-full max-w-[78rem] mx-auto px-5 sm:px-10 py-6 lg:py-8 grid lg:grid-cols-[minmax(0,1fr)_25rem] xl:grid-cols-[minmax(0,1fr)_28rem] gap-6 lg:gap-16 xl:gap-24 items-center">
        <div>
          <h1 className="text-[2rem] sm:text-[2.75rem] xl:text-[3.25rem] max-lg:[@media(max-height:700px)]:text-[1.625rem] leading-[1.1] font-semibold"
            style={{ fontFamily: 'var(--font-serif)', letterSpacing: '-0.015em' }}>
            Maternal Health Tracker
          </h1>
          <p className="mt-3 lg:mt-4 text-base xl:text-lg max-w-xl max-lg:[@media(max-height:700px)]:hidden" style={{ color: 'var(--ccmc-text-sec)' }}>
            Follow every mother across the city&rsquo;s health centres, from registration to postnatal care.
          </p>
          <img src="/images/mother-baby.webp" alt="A smiling mother holding her sleeping baby" width="600" height="400"
            className="hidden lg:block mt-6 w-full h-auto max-h-[calc(100dvh-24rem)] xl:max-h-[calc(100dvh-21rem)] object-cover object-[50%_72%] rounded-2xl" />
        </div>

        <form onSubmit={handleSubmit} className="card p-6 sm:p-8 space-y-5 w-full max-w-md lg:justify-self-end">
          <div>
            <h2 className="text-xl font-semibold">Sign in</h2>
            <p className="mt-1 text-sm max-lg:[@media(max-height:700px)]:hidden" style={{ color: 'var(--ccmc-text-hint)' }}>For authorised health staff only.</p>
          </div>

          <div>
            <label htmlFor="login-user" className="block text-sm font-medium mb-1.5">User ID</label>
            <UserPicker id="login-user" value={username} onChange={setUsername}
              placeholder="Choose your user ID" groups={USER_GROUPS} />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-medium mb-1.5">Password</label>
            <div className="relative">
              <input id="login-password" autoComplete="current-password" type={showPass ? 'text' : 'password'}
                value={password} onChange={(e) => setPassword(e.target.value)} className="premium-input pr-12" />
              <button type="button" onClick={() => setShowPass(!showPass)} aria-label={showPass ? 'Hide password' : 'Show password'}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg"
                style={{ color: 'var(--ccmc-text-hint)' }}>
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <SaveError message={error} />
          <button type="submit" disabled={loading} className="btn-primary w-full" style={{ minHeight: 44, fontSize: '0.9375rem' }}>
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </main>
  );
}
