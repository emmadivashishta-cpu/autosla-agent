import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, UserCheck, Shield, Crown, Loader2, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import BrandLogo from '../components/BrandLogo.jsx';

const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEMO_CARDS = [
  {
    role: 'admin',
    title: 'Admin (Emmadi Vashishta)',
    email: 'emmadivashishta@gmail.com',
    desc: 'Primary Admin — full approval authority + Reset Demo Database (POST /api/seed).',
    icon: Crown,
    accent: 'border-purple-500/40 hover:border-purple-400',
  },
  {
    role: 'manager',
    title: 'Manager (Rohan Deshmukh)',
    email: 'manager@autosla.dev',
    desc: 'All Employee permissions + Human Approval Queue (Approve & Execute / Reject).',
    icon: Shield,
    accent: 'border-indigo-500/40 hover:border-indigo-400',
  },
  {
    role: 'employee',
    title: 'Employee (Ananya Sharma)',
    email: 'employee@autosla.dev',
    desc: 'Submit SLA refund tickets, inspect statuses, and view 6-step agent traces.',
    icon: UserCheck,
    accent: 'border-slate-700 hover:border-sky-500/50',
  },
];

export default function LoginPage() {
  const { login, register, switchDemoRole } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleFormSubmit(e) {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!STRICT_EMAIL_REGEX.test(trimmedEmail)) {
      setError('Please enter a valid email address (e.g., name@domain.com).');
      return;
    }

    if (mode === 'register') {
      if (name.trim().length < 2) {
        setError('Full name must be at least 2 characters.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
    } else if (!password) {
      setError('Please enter your password.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'register') {
        await register(name, trimmedEmail, password);
      } else {
        await login(trimmedEmail, password);
      }
      navigate('/', { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.error ||
          'Authentication failed. Please check your credentials and try again.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDemoRole(role) {
    setError('');
    setBusy(true);
    try {
      await switchDemoRole(role);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Quick demo sign-in failed. Is the backend running?');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-slate-900/80 border border-slate-800 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="mb-4 space-y-1.5">
              <BrandLogo size="md" />
              <p className="text-xs text-slate-400 pl-12">
                Autonomous Support Refund &amp; 99.9% SLA Breach Resolution Agent
              </p>
            </div>

            <div className="mt-6">
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-300 mb-3">
                1-Click Judge Demo Login (Verified via POST /api/auth/login)
              </div>
              <div className="space-y-3">
                {DEMO_CARDS.map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.role}
                      type="button"
                      disabled={busy}
                      onClick={() => handleDemoRole(card.role)}
                      className={`w-full text-left p-4 rounded-xl bg-slate-950/90 border transition flex items-center justify-between gap-4 cursor-pointer disabled:opacity-50 ${card.accent}`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-indigo-300">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-white">
                            {card.title}{' '}
                            <span className="font-mono text-xs text-slate-400 font-normal">
                              ({card.email})
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5">{card.desc}</p>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-800 text-xs text-slate-400">
            All logins verify bcryptjs password hashes against MongoDB Atlas and issue signed JWTs.
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-slate-900/80 border border-slate-800 p-6 sm:p-8 flex flex-col justify-center">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950 border border-slate-800 mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                mode === 'login' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                mode === 'register' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Register
            </button>
          </div>

          <h2 className="text-lg font-semibold text-white">
            {mode === 'login' ? 'Sign in with Credentials' : 'Create Employee Account'}
          </h2>
          <p className="text-xs text-slate-400 mt-1 mb-5">
            {mode === 'login'
              ? 'Enter a registered email and password verified with bcryptjs.'
              : 'New accounts start with Employee RBAC permissions.'}
          </p>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-lg bg-rose-500/15 border border-rose-500/30 px-3 py-2.5 text-xs text-rose-200 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Full Name</label>
                <input
                  type="text"
                  placeholder="Emmadi Vashishta"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
              <input
                type="email"
                placeholder="emmadivashishta@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
              <input
                type="password"
                placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm py-2.5 transition disabled:opacity-50 cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
