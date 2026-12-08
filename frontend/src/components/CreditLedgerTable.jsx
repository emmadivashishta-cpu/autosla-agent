import { ReceiptText } from 'lucide-react';
import { formatINR } from '../utils/currency.js';

export default function CreditLedgerTable({ ledgerEntries = [], loading = false }) {
  return (
    <section className="rounded-xl bg-slate-900/80 border border-slate-800 overflow-hidden">
      <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-teal-500/10 border border-teal-500/20 text-teal-400">
            <ReceiptText className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">Immutable Credit Ledger Audit Trail</h2>
            <p className="text-xs text-slate-400">
              Every settled billing credit and its linked telemetry incidents are recorded once per ticket.
            </p>
          </div>
        </div>
        <span className="text-xs font-mono text-slate-400">{ledgerEntries.length} entries</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400 bg-slate-950/60">
              <th className="py-3 px-4 font-semibold">Ledger ID</th>
              <th className="py-3 px-4 font-semibold">Ticket</th>
              <th className="py-3 px-4 font-semibold">Account</th>
              <th className="py-3 px-4 font-semibold">Settled Incidents</th>
              <th className="py-3 px-4 font-semibold">Credit Amount (₹)</th>
              <th className="py-3 px-4 font-semibold">Approval Mode</th>
              <th className="py-3 px-4 font-semibold">Approved By</th>
              <th className="py-3 px-4 font-semibold text-right">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80 text-xs">
            {loading ? (
              <tr>
                <td colSpan={8} className="py-6 px-4">
                  <div className="h-4 w-full rounded bg-slate-800/60 animate-pulse" />
                </td>
              </tr>
            ) : ledgerEntries.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-400">
                  No billing credits issued yet. Approved claims appear here as immutable ledger entries.
                </td>
              </tr>
            ) : (
              ledgerEntries.map((entry) => (
                <tr key={entry._id} className="hover:bg-slate-800/30">
                  <td className="py-3 px-4 font-mono font-semibold text-teal-300 whitespace-nowrap">
                    {entry.ledgerId}
                  </td>
                  <td className="py-3 px-4 font-mono text-indigo-300 whitespace-nowrap">
                    {entry.ticketId}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-200 whitespace-nowrap">
                    {entry.accountId}
                  </td>
                  <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                    {entry.incidentIds?.length || 0} incident(s)
                  </td>
                  <td className="py-3 px-4 font-semibold text-white whitespace-nowrap">
                    {formatINR(entry.creditAmount, { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                        entry.approvalMode === 'AUTO_APPROVED'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-teal-500/15 text-teal-300 border-teal-500/30'
                      }`}
                    >
                      {entry.approvalMode === 'AUTO_APPROVED' ? 'Autonomous' : 'Human Approved'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-300">{entry.approvedBy}</td>
                  <td className="py-3 px-4 text-right text-slate-400 whitespace-nowrap">
                    {new Date(entry.createdAt).toLocaleString('en-IN', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
