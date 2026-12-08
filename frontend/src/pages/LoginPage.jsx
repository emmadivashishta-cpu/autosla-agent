import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, UserCheck, Shield, Crown, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import BrandLogo from '../components/BrandLogo.jsx';

const DEMO_CARDS = [
  {
    role: 'employee',
    title: 'Employee',
    email: 'employee@autosla.dev',
    desc: 'Submit SLA refund tickets, inspect statuses, and view 6-step agent traces.',
    icon: UserCheck,
    accent: 'border-slate-700 hover:border-sky-500/50',
  },
  {
    role: 'manager',
    title: 'Manager',
    email: 'manager@autosla.dev',
    desc: 'All Employee permissions + Human Approval Queue (Approve & Execute / Reject).',
    icon: Shield,
    accent: 'border-indigo-500/40 hover:border-indigo-400',
  },
  {
    role: 'admin',
    title: 'Admin',
    email: 'admin@autosla.dev',
    desc: 'Full approval access + Reset Demo Database (POST /api/seed).',
    icon: Crown,
    accent: 'border-purple-500/40 hover:border-purple-400',
  },
];

export default function LoginPage() {
  const { login, switchDemoRole } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('manager@autosla.dev');
  const [password, setPassword] = useState('Demo@123');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleStandardLogin(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed. Verify backend server & MongoDB connection.');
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
                1-Click Quick Demo Role Switcher (JWT RBAC)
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
                            Continue as {card.title}{' '}
                            <span className="font-mono text-xs text-slate-400 font-normal">({card.email})</span>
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
            Powered by Gemini structured JSON (gemini-3.1-flash-lite + deterministic 429 fallback),
            MongoDB Atlas M0, and deterministic 99.9% INR SLA verification.
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-slate-900/80 border border-slate-800 p-6 sm:p-8 flex flex-col justify-center">
          <h2 className="text-lg font-semibold text-white">Sign in with Credentials</h2>
          <p className="text-xs text-slate-400 mt-1 mb-5">
            Standard bcryptjs + JWT auth. Demo password: <code className="text-indigo-300">Demo@123</code>
          </p>

          {error && (
            <div className="mb-4 rounded-lg bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <form onSubmit={handleStandardLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm py-2.5 transition disabled:opacity-50 cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Sign In
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
