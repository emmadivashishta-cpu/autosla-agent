import { useState, useMemo, useEffect } from 'react';
import { Play, Zap, ShieldAlert, AlertTriangle, Loader2, CheckCircle2 } from 'lucide-react';
import { TierBadge } from './StatusBadge.jsx';
import { formatINR } from '../utils/currency.js';

const AGENT_PIPELINE_STEPS = [
  '1. Gemini Plan',
  '2. Telemetry Lookup',
  '3. SLA Math',
  '4. AI Synthesis',
  '5. Policy Gate',
  '6. Ledger Action',
];

const SCENARIO_PRESETS = [
  {
    id: 'acc-101',
    label: 'ACC-101 • Auto-Approved',
    badge: 'STANDARD • 65m Outage • ₹1,500',
    icon: Zap,
    tone: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20',
    data: {
      accountId: 'ACC-101',
      requestedRefundType: 'ACCOUNT_CREDIT',
      claimText:
        'Our API-Gateway in Mumbai (ap-south-1) experienced a 65 minute outage earlier today causing HTTP 503 failures. Please apply an SLA credit note per our 99.9% guarantee.',
    },
  },
  {
    id: 'acc-202',
    label: 'ACC-202 • Enterprise Gate',
    badge: 'ENTERPRISE • 140m Outage • ₹40,000',
    icon: ShieldAlert,
    tone: 'border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20',
    data: {
      accountId: 'ACC-202',
      requestedRefundType: 'ACCOUNT_CREDIT',
      claimText:
        'Our production Auth-Service was down for 140 minutes this morning in ap-south-1. We need our 25% Enterprise SLA credit applied to this billing cycle.',
    },
  },
  {
    id: 'acc-303',
    label: 'ACC-303 • Disputed / Repeat',
    badge: 'PRO • 0m Outage • 2 Claims',
    icon: AlertTriangle,
    tone: 'border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20',
    data: {
      accountId: 'ACC-303',
      requestedRefundType: 'BANK_REFUND',
      claimText:
        'We demand an urgent NEFT bank refund immediately for an outage yesterday. This is unacceptable and we may cancel our contract.',
    },
  },
];

export default function TicketSimulator({ accounts = [], onSimulate, submitting }) {
  const [form, setForm] = useState(SCENARIO_PRESETS[0].data);
  const [activePreset, setActivePreset] = useState('acc-101');
  const [activeStepIndex, setActiveStepIndex] = useState(0);

  useEffect(() => {
    if (!submitting) {
      setActiveStepIndex(0);
      return undefined;
    }

    setActiveStepIndex(0);
    const interval = setInterval(() => {
      setActiveStepIndex((prev) => (prev < AGENT_PIPELINE_STEPS.length - 1 ? prev + 1 : prev));
    }, 450);

    return () => clearInterval(interval);
  }, [submitting]);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.accountId === form.accountId) || null,
    [accounts, form.accountId]
  );

  function applyPreset(preset) {
    setActivePreset(preset.id);
    setForm({ ...preset.data });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    await onSimulate(form);
  }

  return (
    <section className="rounded-xl bg-slate-900/80 border border-slate-800 p-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-base font-semibold text-white">New Ticket Simulator</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Select an Indian enterprise/SMB account and run a 1-click preset or custom claim through the 6-step autonomous Gemini pipeline.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {SCENARIO_PRESETS.map((preset) => {
            const Icon = preset.icon;
            const isActive = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={submitting}
                onClick={() => applyPreset(preset)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer disabled:opacity-50 ${
                  preset.tone
                } ${isActive ? 'ring-2 ring-indigo-400/60' : 'opacity-85'}`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{preset.label}</span>
                <span className="hidden sm:inline text-[10px] opacity-80">({preset.badge})</span>
              </button>
            );
          })}
        </div>
      </div>

      {selectedAccount && (
        <div className="mb-4 rounded-lg bg-slate-950/90 border border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="font-mono font-semibold text-indigo-300">{selectedAccount.accountId}</span>
            <span className="text-white font-medium">{selectedAccount.companyName}</span>
            <TierBadge tier={selectedAccount.tier} />
          </div>
          <div className="flex flex-wrap items-center gap-4 text-slate-300">
            <span>
              Monthly Fee: <strong className="text-white">{formatINR(selectedAccount.monthlyFee)}</strong>
            </span>
            <span>
              SLA Guarantee: <strong className="text-white">{selectedAccount.slaGuaranteePercent}%</strong>
            </span>
            <span>
              90d Claims: <strong className="text-white">{selectedAccount.recentClaimsCount90d}</strong>
            </span>
            <span>
              Credit Balance:{' '}
              <strong className="text-teal-300">
                {formatINR(selectedAccount.accountCreditBalance || 0, { minimumFractionDigits: 2 })}
              </strong>
            </span>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-4">
          <label className="block text-[11px] font-medium text-slate-400 mb-1">Target Account</label>
          <select
            value={form.accountId}
            disabled={submitting}
            onChange={(e) => {
              setActivePreset('custom');
              setForm((prev) => ({ ...prev, accountId: e.target.value }));
            }}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 disabled:opacity-60"
          >
            {accounts.length > 0 ? (
              accounts.map((acc) => (
                <option key={acc.accountId} value={acc.accountId}>
                  {acc.accountId} — {acc.companyName} ({acc.tier}, {formatINR(acc.monthlyFee)}/mo)
                </option>
              ))
            ) : (
              <>
                <option value="ACC-101">ACC-101 — BharatMart Retail Pvt. Ltd. (STANDARD)</option>
                <option value="ACC-202">ACC-202 — FinSetu Capital Technologies (ENTERPRISE)</option>
                <option value="ACC-303">ACC-303 — Vayu Commerce Solutions (PRO)</option>
              </>
            )}
          </select>
        </div>

        <div className="md:col-span-4">
          <label className="block text-[11px] font-medium text-slate-400 mb-1">Requested Refund Type</label>
          <select
            value={form.requestedRefundType}
            disabled={submitting}
            onChange={(e) => {
              setActivePreset('custom');
              setForm((prev) => ({ ...prev, requestedRefundType: e.target.value }));
            }}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 disabled:opacity-60"
          >
            <option value="ACCOUNT_CREDIT">ACCOUNT_CREDIT (Invoice Credit Note)</option>
            <option value="BANK_REFUND">BANK_REFUND (NEFT / IMPS / Card Reversal)</option>
          </select>
        </div>

        <div className="md:col-span-4 flex items-end">
          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm px-4 py-2 transition disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Executing 6-Step Agent...
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                Run Autonomous Agent
              </>
            )}
          </button>
        </div>

        <div className="md:col-span-12">
          <label className="block text-[11px] font-medium text-slate-400 mb-1">
            Customer Claim Text <span className="text-slate-500">(omit service name to test all-services fallback)</span>
          </label>
          <textarea
            rows={2}
            required
            minLength={10}
            disabled={submitting}
            value={form.claimText}
            onChange={(e) => {
              setActivePreset('custom');
              setForm((prev) => ({ ...prev, claimText: e.target.value }));
            }}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 disabled:opacity-60"
          />
        </div>
      </form>

      {/* Live 6-Step Agent Progress Indicator */}
      {submitting && (
        <div className="mt-4 rounded-xl bg-slate-950/90 border border-indigo-500/30 p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2.5">
            <span className="font-semibold uppercase tracking-wider text-cyan-300">
              Live Autonomous Execution Pipeline
            </span>
            <span className="font-mono text-indigo-300">
              Step {activeStepIndex + 1} / {AGENT_PIPELINE_STEPS.length}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {AGENT_PIPELINE_STEPS.map((label, idx) => {
              const isCompleted = idx < activeStepIndex;
              const isActive = idx === activeStepIndex;
              return (
                <div
                  key={label}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-medium transition-all duration-300 ${
                    isActive
                      ? 'bg-indigo-600/20 border-cyan-400/60 text-white shadow-[0_0_15px_rgba(6,182,212,0.2)]'
                      : isCompleted
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-slate-900/70 border-slate-800 text-slate-500'
                  }`}
                >
                  {isActive ? (
                    <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
                  ) : isCompleted ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-slate-700 shrink-0" />
                  )}
                  <span className="truncate">{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
