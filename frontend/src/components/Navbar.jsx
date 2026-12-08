import { LogOut, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import BrandLogo from './BrandLogo.jsx';

function getInitials(name) {
  return String(name || 'U')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

const WORKSPACE_LABELS = {
  employee: {
    title: 'Operations Intake Desk',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  manager: {
    title: 'Approval & Governance Console',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  admin: {
    title: 'Executive & System Control',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  },
};

export default function Navbar({ onOpenTeam }) {
  const { user, isAdmin, logout } = useAuth();
  const roleMeta = WORKSPACE_LABELS[user?.role] || WORKSPACE_LABELS.employee;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BrandLogo size="md" showSubtitle />
          <span
            className={`hidden md:inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${roleMeta.badgeClass}`}
          >
            {roleMeta.title}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {isAdmin && onOpenTeam && (
            <button
              type="button"
              onClick={onOpenTeam}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-purple-200 bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 transition cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Team &amp; Access</span>
            </button>
          )}

          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-xs font-semibold text-indigo-300">
              {getInitials(user?.name)}
            </div>
            <div className="text-left hidden sm:block">
              <div className="text-xs font-medium text-white leading-tight">{user?.name}</div>
              <div className="text-[11px] text-slate-400 leading-tight">
                {user?.email} • <span className="capitalize text-indigo-300">{user?.role}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
