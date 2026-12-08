import { Activity, CheckCircle2, ClockAlert, XCircle, IndianRupee, ServerCrash } from 'lucide-react';
import { formatINR } from '../utils/currency.js';

export default function KpiCards({
  metrics,
  loading = false,
  userRole = 'employee',
  telemetryCount = 0,
}) {
  const isEmployee = userRole === 'employee';
  const gridColsClass = isEmployee
    ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4'
    : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4';

  if (loading) {
    return (
      <div className={gridColsClass} aria-busy="true">
        {Array.from({ length: isEmployee ? 4 : 5 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-24 rounded bg-slate-800/60 animate-pulse" />
              <div className="h-8 w-8 rounded-lg bg-slate-800/60 animate-pulse" />
            </div>
            <div className="space-y-2">
              <div className="h-7 w-20 rounded bg-slate-800/60 animate-pulse" />
              <div className="h-3 w-32 rounded bg-slate-800/60 animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const pendingCount = metrics?.pendingApprovalCount ?? 0;

  const cards = isEmployee
    ? [
        {
          label: 'Tickets Submitted',
          value: metrics?.totalProcessed ?? 0,
          sub: 'Customer claims processed',
          icon: Activity,
          accent: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
        },
        {
          label: 'Auto-Resolved',
          value: metrics?.autoApprovedCount ?? 0,
          sub: `${metrics?.autoApprovedPercent ?? 0}% autonomous clearance`,
          icon: CheckCircle2,
          accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
        },
        {
          label: 'Awaiting Manager Review',
          value: pendingCount,
          badge: pendingCount > 0 ? 'Escalated' : 'Clear',
          sub: 'In Manager Approval Queue',
          icon: ClockAlert,
          accent: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
        },
        {
          label: 'Telemetry Logs Recorded',
          value: telemetryCount,
          sub: 'Verified service incidents',
          icon: ServerCrash,
          accent: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
        },
      ]
    : [
        {
          label: 'Total Processed',
          value: metrics?.totalProcessed ?? 0,
          sub: `${metrics?.approvedByHumanCount ?? 0} human approved`,
          icon: Activity,
          accent: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
        },
        {
          label: 'Auto-Approved (%)',
          value: `${metrics?.autoApprovedPercent ?? 0}%`,
          sub: `${metrics?.autoApprovedCount ?? 0} autonomous resolutions`,
          icon: CheckCircle2,
          accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
        },
        {
          label: 'Pending Human Approval',
          value: pendingCount,
          badge: pendingCount > 0 ? 'Needs Your Review' : 'Queue Clear',
          sub: 'Escalated by 7 risk gates',
          icon: ClockAlert,
          accent: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
        },
        {
          label: 'Rejected',
          value: metrics?.rejectedCount ?? 0,
          sub: 'Disputed or ineligible claims',
          icon: XCircle,
          accent: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
        },
        {
          label: 'Total Credits Issued (₹)',
          value: formatINR(metrics?.totalCreditsIssued ?? 0),
          sub: 'Verified INR SLA credit notes',
          icon: IndianRupee,
          accent: 'text-teal-400 bg-teal-500/10 border-teal-500/20',
        },
      ];

  return (
    <div className={gridColsClass}>
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400">{card.label}</span>
              <span className={`p-2 rounded-lg border ${card.accent}`}>
                <Icon className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-2xl font-bold text-white tracking-tight">{card.value}</span>
                {card.badge && (
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                      pendingCount > 0
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    }`}
                  >
                    {card.badge}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-400 mt-1">{card.sub}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
