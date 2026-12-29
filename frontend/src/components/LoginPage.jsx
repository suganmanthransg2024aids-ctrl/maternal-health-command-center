import { useState } from 'react';
import { Eye, EyeOff, ChevronDown } from 'lucide-react';
import SaveError from './SaveError';

const API = '/api';

const TEAMS = [
  ['HRT1', 'Abarna D'], ['HRT2', 'Girija'], ['HRT3', 'Nivetha'], ['HRT4', 'Pavithraa M'],
  ['HRT5', 'Pavithra'], ['HRT6', 'Ishwarya'], ['HRT7', 'Swetha'], ['HRT8', 'Abarna V'],
];

function Logo({ src, name, detail }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-14 h-14 rounded-full flex items-center justify-center overflow-hidden flex-shrink-0"
        style={{ background: 'white', border: '1px solid var(--ccmc-border)' }}>
        <img src={src} alt="" className="w-12 h-12 object-contain" />
      </span>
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
    <main className="min-h-screen flex flex-col">
      <header className="px-5 sm:px-10 py-5 flex flex-wrap items-center justify-between gap-5"
        style={{ borderBottom: '1px solid var(--ccmc-border)' }}>
        <Logo src="/images/ccmc-logo.png" name="Coimbatore City Municipal Corporation" detail="Maternal Healthcare Division" />
        <Logo src="/images/tn-gov.png" name="Government of Tamil Nadu" detail="National Health Mission" />
      </header>

      <div className="flex-1 w-full max-w-5xl mx-auto px-5 sm:px-10 py-10 lg:py-16 grid lg:grid-cols-2 gap-10 lg:gap-20 items-center">
        <div>
          <h1 className="text-[2rem] sm:text-[2.75rem] leading-[1.12] font-semibold"
            style={{ fontFamily: 'var(--font-serif)', letterSpacing: '-0.015em' }}>
            High Risk Mother Tracker
          </h1>
          <p className="mt-4 text-base max-w-md" style={{ color: 'var(--ccmc-text-sec)' }}>
            Follow every high-risk pregnancy across the city&rsquo;s health centres, from registration to postnatal care.
          </p>
          <img src="/images/mother-baby.webp" alt="A smiling mother holding her sleeping baby" width="600" height="400"
            className="hidden lg:block mt-8 w-full max-w-md h-auto rounded-xl" />
        </div>

        <form onSubmit={handleSubmit} className="card p-6 sm:p-8 space-y-5 w-full max-w-md lg:justify-self-end">
          <div>
            <h2 className="text-xl font-semibold">Sign in</h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--ccmc-text-hint)' }}>For authorised health staff only.</p>
          </div>

          <div>
            <label htmlFor="login-user" className="block text-sm font-medium mb-1.5">User ID</label>
            <div className="relative">
              <select id="login-user" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)}
                className="premium-input appearance-none pr-10">
                <option value="">Choose your user ID</option>
                <optgroup label="Administration">
                  <option value="CHO">CHO: City Health Officer</option>
                  <option value="DMCHO">DMCHO: District MCH Officer</option>
                </optgroup>
                <optgroup label="Tracking teams">
                  {TEAMS.map(([id, name]) => <option key={id} value={id}>{id}: {name}</option>)}
                </optgroup>
              </select>
              <ChevronDown aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" />
            </div>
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
