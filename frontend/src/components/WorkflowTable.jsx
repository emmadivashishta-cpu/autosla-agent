import { Search, ChevronRight, ShieldAlert } from 'lucide-react';
import { StatusBadge, TierBadge, SentimentBadge } from './StatusBadge.jsx';
import { formatINR } from '../utils/currency.js';

export default function WorkflowTable({
  workflows,
  loading,
  pendingCount = 0,
  userRole = 'employee',
  statusFilter,
  onStatusFilterChange,
  searchQuery,
  onSearchQueryChange,
  selectedWorkflowId,
  onSelectWorkflow,
}) {
  const employeeView = userRole === 'employee';
  const tabs = [
    { value: 'ALL', label: 'All' },
    {
      value: 'PENDING_APPROVAL',
      label: employeeView ? 'Escalated to Manager' : 'Pending Approval',
      badge: pendingCount,
    },
    { value: 'AUTO_APPROVED', label: 'Auto-Approved' },
    { value: 'APPROVED_BY_HUMAN', label: 'Human Approved' },
    { value: 'REJECTED', label: 'Rejected' },
  ];

  return (
    <section className="rounded-xl bg-slate-900/80 border border-slate-800 overflow-hidden">
      <div className="p-4 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-semibold text-white">
              {employeeView ? 'Submitted SLA Claims & Operational Status' : 'Ticket Workflows & Human Approval Queue'}
            </h2>
            {!employeeView && pendingCount > 0 && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/35">
                Needs Your Review ({pendingCount})
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            {employeeView
              ? 'Inspect real-time claim progress and read-only telemetry execution traces.'
              : 'Select any workflow to inspect AI reasoning, approve or override INR credits, and dispatch notices.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search ticket, account, service..."
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              className="pl-9 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 w-56"
            />
          </div>

          <div className="flex flex-wrap gap-1 bg-slate-950 border border-slate-800 rounded-lg p-1">
            {tabs.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => onStatusFilterChange(tab.value)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition cursor-pointer ${
                  statusFilter === tab.value
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500/25 text-amber-200 border border-amber-400/30">
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400 bg-slate-950/60">
              <th className="py-3 px-4 font-semibold">Ticket</th>
              <th className="py-3 px-4 font-semibold">Account & Tier</th>
              <th className="py-3 px-4 font-semibold">AI Assessment</th>
              <th className="py-3 px-4 font-semibold">SLA Credit (₹)</th>
              <th className="py-3 px-4 font-semibold">Risk Gate</th>
              <th className="py-3 px-4 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold text-right">Trace</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80 text-sm">
            {loading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={idx} aria-busy="true">
                  <td className="py-4 px-4">
                    <div className="h-3.5 w-20 rounded bg-slate-800/60 animate-pulse mb-1.5" />
                    <div className="h-2.5 w-12 rounded bg-slate-800/60 animate-pulse" />
                  </td>
                  <td className="py-4 px-4">
                    <div className="h-3.5 w-36 rounded bg-slate-800/60 animate-pulse mb-1.5" />
                    <div className="h-3 w-24 rounded bg-slate-800/60 animate-pulse" />
                  </td>
                  <td className="py-4 px-4">
                    <div className="h-3.5 w-56 rounded bg-slate-800/60 animate-pulse mb-1.5" />
                    <div className="h-3 w-36 rounded bg-slate-800/60 animate-pulse" />
                  </td>
                  <td className="py-4 px-4">
                    <div className="h-3.5 w-16 rounded bg-slate-800/60 animate-pulse mb-1.5" />
                    <div className="h-2.5 w-20 rounded bg-slate-800/60 animate-pulse" />
                  </td>
                  <td className="py-4 px-4">
                    <div className="h-3.5 w-14 rounded bg-slate-800/60 animate-pulse" />
                  </td>
                  <td className="py-4 px-4">
                    <div className="h-5 w-24 rounded-full bg-slate-800/60 animate-pulse" />
                  </td>
                  <td className="py-4 px-4 text-right">
                    <div className="h-4 w-4 rounded bg-slate-800/60 animate-pulse inline-block" />
                  </td>
                </tr>
              ))
            ) : workflows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-400 text-sm">
                  No ticket workflows match this filter.
                </td>
              </tr>
            ) : (
              workflows.map((wf) => {
                const isSelected = selectedWorkflowId === wf._id;
                const ai = wf.aiAssessment || {};
                const escalationCount = ai.escalationReasons?.length ?? 0;

                return (
                  <tr
                    key={wf._id}
                    onClick={() => onSelectWorkflow(wf)}
                    className={`cursor-pointer transition ${
                      isSelected ? 'bg-indigo-950/40' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-mono text-xs font-semibold text-indigo-300">{wf.ticketId}</div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(wf.createdAt).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-medium text-white text-xs">
                        {wf.account?.companyName || wf.accountId}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="font-mono text-[11px] text-slate-400">{wf.accountId}</span>
                        {wf.account?.tier && <TierBadge tier={wf.account.tier} />}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="text-xs text-slate-100 truncate">{wf.claimText}</div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[11px] font-mono text-slate-400">
                          {ai.extractedService || 'UNKNOWN'}
                        </span>
                        <SentimentBadge sentiment={ai.sentiment} />
                        <span className="text-[11px] text-slate-400">
                          {Math.round((ai.confidenceScore ?? 0) * 100)}% conf
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="text-xs font-semibold text-teal-300">
                        {formatINR(wf.approvedCreditAmount ?? ai.calculatedCredit ?? 0, {
                          minimumFractionDigits: 2,
                        })}
                        {wf.approvedCreditAmount !== null &&
                        wf.approvedCreditAmount !== undefined &&
                        wf.approvedCreditAmount !== ai.calculatedCredit ? (
                          <span className="ml-1 text-[10px] text-amber-300 font-normal">(Adjusted)</span>
                        ) : null}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {wf.ledgerId ? (
                          <span className="font-mono text-emerald-300">{wf.ledgerId}</span>
                        ) : wf.requestedRefundType === 'BANK_REFUND' ? (
                          'Bank Refund (NEFT)'
                        ) : (
                          'Credit Note'
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {ai.duplicateIncidentClaim ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-500/15 text-rose-300 border border-rose-500/30">
                          <ShieldAlert className="w-3 h-3" />
                          Duplicate Blocked
                        </span>
                      ) : escalationCount > 0 ? (
                        <span className="inline-flex items-center gap-1 text-xs text-amber-300">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          {escalationCount} rule{escalationCount > 1 ? 's' : ''}
                        </span>
                      ) : (
                        <span className="text-xs text-emerald-400">All Clear</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge status={wf.status} employeeView={employeeView} />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <ChevronRight className="w-4 h-4 text-slate-400 inline-block" />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
