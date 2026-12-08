import { useState, useMemo } from 'react';
import { BarChart3, Activity, Search, CheckCircle2, Clock } from 'lucide-react';
import { formatINR } from '../utils/currency.js';

const GUARDRAIL_LABELS = [
  { key: 'duplicateIncidentClaim', label: 'Duplicate Incident (Double-Dip)' },
  { key: 'noVerifiedBreachForClaim', label: 'Telemetry Mismatch' },
  { key: 'highValueCredit', label: 'Credit > ₹10,000 Cap' },
  { key: 'bankRefundRequested', label: 'Bank Refund (NEFT / IMPS)' },
  { key: 'enterpriseOrChurnRisk', label: 'Enterprise / Churn Risk' },
  { key: 'lowConfidence', label: 'AI Confidence < 0.85' },
  { key: 'repeatClaimant', label: 'Repeat Claimant (2+ in 90d)' },
];

export default function AnalyticsAndTelemetryPanel({
  telemetryLogs = [],
  accounts = [],
  analytics = null,
  loading = false,
}) {
  const [activeTab, setActiveTab] = useState('telemetry');
  const [logSearch, setLogSearch] = useState('');

  const slaAllowanceByAccount = useMemo(() => {
    const map = {};
    for (const acc of accounts) {
      const sla = Number(acc.slaGuaranteePercent ?? 99.9);
      map[acc.accountId] = Number((43200 * (1 - sla / 100)).toFixed(2));
    }
    return map;
  }, [accounts]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return telemetryLogs;
    return telemetryLogs.filter(
      (l) =>
        String(l.accountId || '').toLowerCase().includes(q) ||
        String(l.service || '').toLowerCase().includes(q) ||
        String(l.rootCause || '').toLowerCase().includes(q) ||
        String(l.creditedWorkflowId || '').toLowerCase().includes(q)
    );
  }, [telemetryLogs, logSearch]);

  const guardrailTriggers = analytics?.guardrailTriggers || {};
  const maxTriggerCount = Math.max(1, ...Object.values(guardrailTriggers));
  const byTier = analytics?.byTier || {
    STANDARD: { count: 0, creditsInr: 0 },
    PRO: { count: 0, creditsInr: 0 },
    ENTERPRISE: { count: 0, creditsInr: 0 },
  };
  const byService = analytics?.byService || [];

  return (
    <section className="rounded-xl bg-slate-900/80 border border-slate-800 overflow-hidden">
      <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('telemetry')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeTab === 'telemetry'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            Telemetry Log Explorer ({telemetryLogs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeTab === 'analytics'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Escalation &amp; SLA Analytics
          </button>
        </div>

        {activeTab === 'telemetry' && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter account, service, ticket..."
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 w-60"
            />
          </div>
        )}
      </div>

      {activeTab === 'telemetry' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400 bg-slate-950/60">
                <th className="py-3 px-4 font-semibold">Account</th>
                <th className="py-3 px-4 font-semibold">Service</th>
                <th className="py-3 px-4 font-semibold">Downtime</th>
                <th className="py-3 px-4 font-semibold">Root Cause</th>
                <th className="py-3 px-4 font-semibold">Settlement Status</th>
                <th className="py-3 px-4 font-semibold text-right">Logged</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-6 px-4">
                    <div className="h-4 w-full rounded bg-slate-800/60 animate-pulse" />
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No telemetry incidents logged yet. Use &ldquo;Log Telemetry&rdquo; above to record an incident.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono text-indigo-300 whitespace-nowrap">
                      {log.accountId}
                    </td>
                    <td className="py-3 px-4 font-mono text-white whitespace-nowrap">
                      {log.service}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          log.downtimeMinutes > (slaAllowanceByAccount[log.accountId] ?? 43.2)
                            ? 'text-amber-300'
                            : 'text-slate-300'
                        }`}
                      >
                        {log.downtimeMinutes} min
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-300 max-w-sm truncate">{log.rootCause}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {log.settled ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          <CheckCircle2 className="w-3 h-3" />
                          Settled in {log.creditedWorkflowId}
                        </span>
                      ) : log.verifiedOutage ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          <Clock className="w-3 h-3" />
                          Unsettled (Eligible)
                        </span>
                      ) : (
                        <span className="text-slate-500">No Outage</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-400 whitespace-nowrap">
                      {new Date(log.incidentEnd || log.createdAt).toLocaleString('en-IN', {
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
      ) : (
        <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Risk Gate Trigger Breakdown */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Policy Risk Gate Triggers
            </h3>
            <div className="space-y-2.5">
              {GUARDRAIL_LABELS.map((item) => {
                const count = guardrailTriggers[item.key] || 0;
                const widthPct = Math.round((count / maxTriggerCount) * 100);
                return (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">{item.label}</span>
                      <span className="font-mono font-semibold text-white">{count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all"
                        style={{ width: `${count > 0 ? Math.max(8, widthPct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Payouts by Tier & Service Downtime */}
          <div className="space-y-5">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                Claims &amp; SLA Credits by Tier (INR)
              </h3>
              <div className="grid grid-cols-3 gap-3">
                {['STANDARD', 'PRO', 'ENTERPRISE'].map((tier) => (
                  <div
                    key={tier}
                    className="rounded-lg bg-slate-950 border border-slate-800 p-3"
                  >
                    <div className="text-[11px] font-semibold text-slate-400">{tier}</div>
                    <div className="text-sm font-bold text-teal-300 mt-1">
                      {formatINR(byTier[tier]?.creditsInr || 0)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {byTier[tier]?.count || 0} ticket(s)
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                Logged Downtime by Service
              </h3>
              {byService.length === 0 ? (
                <p className="text-xs text-slate-500">No service telemetry logged yet.</p>
              ) : (
                <div className="space-y-2">
                  {byService.map((svc) => (
                    <div
                      key={svc.service}
                      className="flex items-center justify-between rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs"
                    >
                      <span className="font-mono text-indigo-300">{svc.service}</span>
                      <div className="flex items-center gap-3 text-slate-300">
                        <span>{svc.incidents} log(s)</span>
                        <span className="font-semibold text-amber-300">{svc.downtimeMinutes}m</span>
                        <span className="text-emerald-400">{svc.settledCount} settled</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
