import { useState, useMemo, useEffect } from 'react';
import { Play, Plus, Activity, Loader2, CheckCircle2, X, Database } from 'lucide-react';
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

export default function TicketSimulator({
  accounts = [],
  isAdmin = false,
  onLoadSampleData,
  sampleBusy = false,
  onSimulate,
  onCreateAccount,
  onCreateTelemetry,
  submitting,
}) {
  const [accountId, setAccountId] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [requestedRefundType, setRequestedRefundType] = useState('ACCOUNT_CREDIT');
  const [claimText, setClaimText] = useState('');
  const [activeStepIndex, setActiveStepIndex] = useState(0);

  const [showAccountForm, setShowAccountForm] = useState(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const [newAcc, setNewAcc] = useState({
    accountId: '',
    companyName: '',
    contactEmail: '',
    tier: 'STANDARD',
    monthlyFee: '',
    slaGuaranteePercent: '99.9',
  });

  const [showTelemetryForm, setShowTelemetryForm] = useState(false);
  const [telemetryBusy, setTelemetryBusy] = useState(false);
  const [newLog, setNewLog] = useState({
    accountId: '',
    service: '',
    downtimeMinutes: '',
    verifiedOutage: true,
    rootCause: '',
  });

  useEffect(() => {
    if (accounts.length > 0 && !accounts.some((a) => a.accountId === accountId)) {
      setAccountId(accounts[0].accountId);
      setNewLog((prev) => ({ ...prev, accountId: prev.accountId || accounts[0].accountId }));
    }
  }, [accounts, accountId]);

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
    () => accounts.find((a) => a.accountId === accountId) || null,
    [accounts, accountId]
  );

  useEffect(() => {
    setCustomerEmail(selectedAccount?.contactEmail || '');
  }, [selectedAccount]);

  async function handleSubmitClaim(e) {
    e.preventDefault();
    if (!accountId || claimText.trim().length < 10) return;
    const ok = await onSimulate({
      accountId,
      customerEmail: customerEmail.trim(),
      requestedRefundType,
      claimText: claimText.trim(),
    });
    if (ok !== false) {
      setClaimText('');
    }
  }

  async function handleAddAccount(e) {
    e.preventDefault();
    setAccountBusy(true);
    try {
      const created = await onCreateAccount({
        accountId: newAcc.accountId.trim(),
        companyName: newAcc.companyName.trim(),
        contactEmail: newAcc.contactEmail.trim(),
        tier: newAcc.tier,
        monthlyFee: Number(newAcc.monthlyFee || 0),
        slaGuaranteePercent: Number(newAcc.slaGuaranteePercent || 99.9),
      });
      if (created?.accountId) {
        setAccountId(created.accountId);
        setNewLog((prev) => ({ ...prev, accountId: created.accountId }));
        setNewAcc({
          accountId: '',
          companyName: '',
          contactEmail: '',
          tier: 'STANDARD',
          monthlyFee: '',
          slaGuaranteePercent: '99.9',
        });
        setShowAccountForm(false);
      }
    } finally {
      setAccountBusy(false);
    }
  }

  async function handleAddTelemetry(e) {
    e.preventDefault();
    setTelemetryBusy(true);
    try {
      const created = await onCreateTelemetry({
        accountId: newLog.accountId || accountId,
        service: newLog.service.trim(),
        downtimeMinutes: Number(newLog.downtimeMinutes || 0),
        verifiedOutage: newLog.verifiedOutage,
        rootCause: newLog.rootCause.trim(),
      });
      if (created) {
        setNewLog({
          accountId: accountId || '',
          service: '',
          downtimeMinutes: '',
          verifiedOutage: true,
          rootCause: '',
        });
        setShowTelemetryForm(false);
      }
    } finally {
      setTelemetryBusy(false);
    }
  }

  return (
    <section className="rounded-xl bg-slate-900/80 border border-slate-800 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">Submit SLA / Refund Claim</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Select a customer account, verify against logged telemetry, and run automated SLA resolution.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isAdmin && onLoadSampleData && (
            <button
              type="button"
              disabled={sampleBusy}
              onClick={onLoadSampleData}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition disabled:opacity-50 cursor-pointer ${
                accounts.length === 0
                  ? 'border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200'
                  : 'border-slate-700 bg-slate-950 hover:bg-slate-800 text-slate-200'
              }`}
            >
              {sampleBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
              ) : (
                <Database className="w-3.5 h-3.5 text-emerald-400" />
              )}
              {sampleBusy ? 'Loading Sample Data...' : 'Load Sample Data'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowAccountForm((prev) => !prev);
              setShowTelemetryForm(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 text-xs font-medium text-slate-200 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-indigo-400" />
            Add Account
          </button>
          <button
            type="button"
            disabled={accounts.length === 0}
            onClick={() => {
              setNewLog((prev) => ({ ...prev, accountId: prev.accountId || accountId }));
              setShowTelemetryForm((prev) => !prev);
              setShowAccountForm(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 text-xs font-medium text-slate-200 transition disabled:opacity-40 cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            Log Telemetry
          </button>
        </div>
      </div>

      {/* Inline Add Customer Account Form */}
      {showAccountForm && (
        <form
          onSubmit={handleAddAccount}
          className="rounded-xl bg-slate-950 border border-indigo-500/30 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-indigo-300">New Customer Account</span>
            <button
              type="button"
              onClick={() => setShowAccountForm(false)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <input
              type="text"
              required
              placeholder="Account ID (e.g. ACC-501)"
              value={newAcc.accountId}
              onChange={(e) => setNewAcc((p) => ({ ...p, accountId: e.target.value }))}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              required
              placeholder="Company Name"
              value={newAcc.companyName}
              onChange={(e) => setNewAcc((p) => ({ ...p, companyName: e.target.value }))}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <input
              type="email"
              placeholder="Billing Contact Email"
              value={newAcc.contactEmail}
              onChange={(e) => setNewAcc((p) => ({ ...p, contactEmail: e.target.value }))}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <select
              value={newAcc.tier}
              onChange={(e) => setNewAcc((p) => ({ ...p, tier: e.target.value }))}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="STANDARD">STANDARD</option>
              <option value="PRO">PRO</option>
              <option value="ENTERPRISE">ENTERPRISE</option>
            </select>
            <input
              type="number"
              required
              min="0"
              placeholder="Monthly Fee (₹)"
              value={newAcc.monthlyFee}
              onChange={(e) => setNewAcc((p) => ({ ...p, monthlyFee: e.target.value }))}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={accountBusy}
              className="rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3 py-2 transition disabled:opacity-50 cursor-pointer"
            >
              {accountBusy ? 'Saving...' : 'Save Account'}
            </button>
          </div>
        </form>
      )}

      {/* Inline Log Telemetry Form */}
      {showTelemetryForm && (
        <form
          onSubmit={handleAddTelemetry}
          className="rounded-xl bg-slate-950 border border-cyan-500/30 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-cyan-300">Log Service Telemetry Incident</span>
            <button
              type="button"
              onClick={() => setShowTelemetryForm(false)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <select
              value={newLog.accountId || accountId}
              onChange={(e) => setNewLog((p) => ({ ...p, accountId: e.target.value }))}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
            >
              {accounts.map((acc) => (
                <option key={acc.accountId} value={acc.accountId}>
                  {acc.accountId} — {acc.companyName}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Service (e.g. API-Gateway)"
              value={newLog.service}
              onChange={(e) => setNewLog((p) => ({ ...p, service: e.target.value }))}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <input
              type="number"
              required
              min="0"
              placeholder="Downtime (minutes)"
              value={newLog.downtimeMinutes}
              onChange={(e) => setNewLog((p) => ({ ...p, downtimeMinutes: e.target.value }))}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <input
              type="text"
              required
              placeholder="Root cause summary"
              value={newLog.rootCause}
              onChange={(e) => setNewLog((p) => ({ ...p, rootCause: e.target.value }))}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              disabled={telemetryBusy}
              className="rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold px-3 py-2 transition disabled:opacity-50 cursor-pointer"
            >
              {telemetryBusy ? 'Logging...' : 'Save Incident'}
            </button>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={newLog.verifiedOutage}
              onChange={(e) => setNewLog((p) => ({ ...p, verifiedOutage: e.target.checked }))}
              className="rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-cyan-500"
            />
            Verified platform outage (uncheck to record healthy / unverified telemetry check)
          </label>
        </form>
      )}

      {accounts.length === 0 ? (
        <div className="rounded-xl bg-slate-950/70 border border-dashed border-slate-800 p-6 text-center space-y-3">
          <p className="text-sm text-slate-300">
            No customer accounts in your workspace yet. Add an account to start resolving SLA claims.
          </p>
          <button
            type="button"
            onClick={() => setShowAccountForm(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add First Customer Account
          </button>
        </div>
      ) : (
        <>
          {selectedAccount && (
            <div className="rounded-lg bg-slate-950/90 border border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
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

          <form onSubmit={handleSubmitClaim} className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4">
              <label className="block text-[11px] font-medium text-slate-400 mb-1">Customer Account</label>
              <select
                value={accountId}
                disabled={submitting}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 disabled:opacity-60"
              >
                {accounts.map((acc) => (
                  <option key={acc.accountId} value={acc.accountId}>
                    {acc.accountId} — {acc.companyName} ({acc.tier}, {formatINR(acc.monthlyFee)}/mo)
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="block text-[11px] font-medium text-slate-400 mb-1">Requested Refund Type</label>
              <select
                value={requestedRefundType}
                disabled={submitting}
                onChange={(e) => setRequestedRefundType(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 disabled:opacity-60"
              >
                <option value="ACCOUNT_CREDIT">ACCOUNT_CREDIT (Invoice Credit Note)</option>
                <option value="BANK_REFUND">BANK_REFUND (NEFT / IMPS / Card Reversal)</option>
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Customer Notification Email
              </label>
              <input
                type="email"
                placeholder="billing@customer.in"
                disabled={submitting}
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 disabled:opacity-60"
              />
            </div>

            <div className="md:col-span-9">
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Customer Claim Description
              </label>
              <textarea
                rows={2}
                required
                minLength={10}
                placeholder="Describe the service issue, approximate outage window, and requested resolution (min 10 characters)..."
                disabled={submitting}
                value={claimText}
                onChange={(e) => setClaimText(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 disabled:opacity-60"
              />
            </div>

            <div className="md:col-span-3 flex items-end">
              <button
                type="submit"
                disabled={submitting || claimText.trim().length < 10}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm px-4 py-2.5 transition disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processing Claim...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    Submit &amp; Analyze Claim
                  </>
                )}
              </button>
            </div>
          </form>
        </>
      )}

      {submitting && (
        <div className="rounded-xl bg-slate-950/90 border border-indigo-500/30 p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2.5">
            <span className="font-semibold uppercase tracking-wider text-cyan-300">
              Autonomous Resolution Pipeline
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
