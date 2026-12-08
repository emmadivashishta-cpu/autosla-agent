import { useState } from 'react';
import { LogOut, RotateCcw, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import BrandLogo from './BrandLogo.jsx';

const DEMO_ROLES = [
  { role: 'employee', label: 'Employee', hint: 'Sign in as employee@autosla.dev' },
  { role: 'manager', label: 'Manager', hint: 'Sign in as manager@autosla.dev' },
  { role: 'admin', label: 'Admin', hint: 'Sign in as emmadivashishta@gmail.com' },
];

export default function Navbar({ onReseed, reseeding, onRoleSwitch, onRoleError }) {
  const { user, switchDemoRole, logout, isAdmin } = useAuth();
  const [switchingRole, setSwitchingRole] = useState('');

  async function handleRoleClick(role) {
    if (switchingRole || user?.role === role) return;
    setSwitchingRole(role);
    try {
      const updated = await switchDemoRole(role);
      if (onRoleSwitch && updated) onRoleSwitch(updated);
    } catch (err) {
      if (onRoleError) {
        onRoleError(err.response?.data?.error || 'Failed to switch role via /api/auth/login.');
      }
    } finally {
      setSwitchingRole('');
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <BrandLogo size="md" showSubtitle />

        <div className="flex items-center gap-3 flex-wrap justify-end">
          {/* 1-Click Quick Role Switcher (real POST /api/auth/login) */}
          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-lg p-1 gap-1">
            <span className="text-[11px] text-slate-400 px-2 hidden lg:inline">Quick Role:</span>
            {DEMO_ROLES.map((item) => {
              const active = user?.role === item.role;
              const isBusy = switchingRole === item.role;
              return (
                <button
                  key={item.role}
                  type="button"
                  title={item.hint}
                  disabled={Boolean(switchingRole)}
                  onClick={() => handleRoleClick(item.role)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer disabled:opacity-70 ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                  {item.label}
                </button>
              );
            })}
          </div>

          {isAdmin && onReseed && (
            <button
              type="button"
              onClick={onReseed}
              disabled={reseeding}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 transition disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${reseeding ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{reseeding ? 'Resetting...' : 'Reset Demo'}</span>
            </button>
          )}

          <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
            <div className="text-right hidden sm:block">
              <div className="text-xs font-medium text-white">{user?.name}</div>
              <div className="text-[11px] text-slate-400 capitalize">{user?.role} RBAC</div>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
