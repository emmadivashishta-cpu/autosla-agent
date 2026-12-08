import { useState, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Cpu,
  Terminal,
  ChevronDown,
  ChevronUp,
  Copy,
  Lock,
  Loader2,
  ReceiptText,
  Printer,
  Download,
  Mail,
  ExternalLink,
  Send,
} from 'lucide-react';
import { StatusBadge, TierBadge, SentimentBadge, PhaseBadge } from './StatusBadge.jsx';
import { formatINR } from '../utils/currency.js';

const POLICY_RULES = [
  { key: 'duplicateIncidentClaim', label: 'Duplicate Incident' },
  { key: 'noVerifiedBreachForClaim', label: 'Telemetry Mismatch' },
  { key: 'highValueCredit', label: 'Credit > ₹10,000' },
  { key: 'bankRefundRequested', label: 'Bank Refund (NEFT)' },
  { key: 'enterpriseOrChurnRisk', label: 'Enterprise / Churn Risk' },
  { key: 'lowConfidence', label: 'Confidence < 0.85' },
  { key: 'repeatClaimant', label: '2+ Claims (90d)' },
];

export default function AgentTraceDrawer({
  workflow,
  canApprove,
  userRole,
  onClose,
  onDecision,
  onResendEmail,
  actionLoading,
  emailSending = false,
}) {
  const [expandedSteps, setExpandedSteps] = useState({});
  const [reviewNotes, setReviewNotes] = useState('');
  const [replyDraft, setReplyDraft] = useState('');
  const [approvedAmount, setApprovedAmount] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [showGstNote, setShowGstNote] = useState(false);
  const [customRecipient, setCustomRecipient] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (workflow) {
      setReplyDraft(workflow.aiAssessment?.draftedCustomerReply || '');
      setReviewNotes('');
      setApprovedAmount(
        String(workflow.approvedCreditAmount ?? workflow.aiAssessment?.calculatedCredit ?? 0)
      );
      setOverrideReason(workflow.overrideReason || '');
      setCustomRecipient(
        workflow.emailDelivery?.recipient ||
          workflow.customerEmail ||
          workflow.account?.contactEmail ||
          ''
      );
      setShowGstNote(false);
      setExpandedSteps({});
    }
  }, [workflow]);

  useEffect(() => {
    if (!workflow) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [workflow, onClose]);

  if (!workflow) return null;

  const ai = workflow.aiAssessment || {};
  const trace = workflow.agentTrace || [];
  const telemetryStep = trace.find((s) => s.toolName === 'queryTelemetryAndAccount');
  const slaStep = trace.find((s) => s.toolName === 'calculateSlaCredit');
  const policyStep = trace.find((s) => s.toolName === 'evaluatePolicyGate');
  const policyChecks = policyStep?.output?.checks || {};

  const serviceFallbackTriggered = Boolean(telemetryStep?.output?.fallbackTriggered);
  const confidencePct = Math.round((ai.confidenceScore ?? 0) * 100);

  function toggleStep(stepNumber) {
    setExpandedSteps((prev) => ({ ...prev, [stepNumber]: !prev[stepNumber] }));
  }

  async function handleCopyReply() {
    try {
      await navigator.clipboard.writeText(replyDraft);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in insecure contexts
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-2xl bg-slate-950 border-l border-slate-800 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-start justify-between gap-4 bg-slate-900/70">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-sm font-bold text-indigo-300">{workflow.ticketId}</span>
              <StatusBadge status={workflow.status} employeeView={!canApprove} />
              {workflow.account?.tier && <TierBadge tier={workflow.account.tier} />}
              <SentimentBadge sentiment={ai.sentiment} />
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {workflow.account?.companyName || workflow.accountId} ({workflow.accountId}) • Refund:{' '}
              <strong className="text-slate-200">{workflow.requestedRefundType}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trace drawer"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Customer Claim */}
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Customer Claim
            </div>
            <p className="text-sm text-slate-200 leading-relaxed">{workflow.claimText}</p>
          </div>

          {/* Confidence Meter & SLA Snapshot */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-4">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold uppercase tracking-wider text-slate-400">
                  AI Confidence Meter
                </span>
                <span className="font-bold text-white">{confidencePct}%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    confidencePct >= 85 ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                  style={{ width: `${confidencePct}%` }}
                />
              </div>
              <div className="mt-2.5 flex items-center gap-2 flex-wrap text-[11px]">
                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                  {ai.modelUsed || 'gemini-3.1-flash-lite'}
                </span>
                {ai.fallbackTriggered && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    Model Fallback Active
                  </span>
                )}
                {serviceFallbackTriggered && (
                  <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                    All-Services Fallback
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Deterministic SLA Math (INR)
                </div>
                {workflow.approvedCreditAmount !== null &&
                  workflow.approvedCreditAmount !== undefined &&
                  workflow.approvedCreditAmount !== (ai.calculatedCredit ?? 0) && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      Manager Override
                    </span>
                  )}
              </div>
              <div className="text-lg font-bold text-teal-300">
                {formatINR(workflow.approvedCreditAmount ?? ai.calculatedCredit ?? 0, {
                  minimumFractionDigits: 2,
                })}{' '}
                <span className="text-xs font-normal text-slate-400">
                  ({slaStep?.output?.creditPercent ?? 0}% of{' '}
                  {formatINR(slaStep?.output?.monthlyFee ?? 0)})
                </span>
              </div>
              {workflow.approvedCreditAmount !== null &&
                workflow.approvedCreditAmount !== undefined &&
                workflow.approvedCreditAmount !== (ai.calculatedCredit ?? 0) && (
                  <div className="mt-1 text-xs text-amber-200">
                    AI recommended {formatINR(ai.calculatedCredit ?? 0, { minimumFractionDigits: 2 })}
                    {workflow.overrideReason ? ` — Reason: ${workflow.overrideReason}` : ''}
                  </div>
                )}
              <div className="mt-1 font-mono text-[11px] text-slate-300">
                {slaStep?.output?.formula || 'No SLA calculation logged'}
              </div>

              {(workflow.status === 'AUTO_APPROVED' || workflow.status === 'APPROVED_BY_HUMAN') &&
                workflow.gstBreakdown && (
                  <div className="mt-3 pt-3 border-t border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setShowGstNote((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300 hover:text-indigo-200 cursor-pointer"
                      >
                        <ReceiptText className="w-3.5 h-3.5" />
                        {showGstNote ? 'Hide GST Credit Note' : 'Preview Indian B2B GST Credit Note'}
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const g = workflow.gstBreakdown;
                            const company = workflow.account?.companyName || workflow.accountId;
                            const txt = [
                              'TAX CREDIT NOTE (INDIAN B2B GST)',
                              `Credit Note / Ledger ID: ${workflow.ledgerId || workflow.ticketId}`,
                              `Ticket: ${workflow.ticketId}`,
                              `Account: ${company} (${workflow.accountId})`,
                              `SAC Code: ${g.sacCode || '998314'}`,
                              `Taxable Value: INR ${Number(g.taxableBaseInr || 0).toFixed(2)}`,
                              `CGST (9%): INR ${Number(g.cgst9PercentInr || 0).toFixed(2)}`,
                              `SGST (9%): INR ${Number(g.sgst9PercentInr || 0).toFixed(2)}`,
                              `Total GST (18%): INR ${Number(g.totalGst18PercentInr || 0).toFixed(2)}`,
                              `Total Credit Issued: INR ${Number(g.totalCreditInr || 0).toFixed(2)}`,
                              `Override Reason: ${workflow.overrideReason || 'Standard Policy Settlement'}`,
                            ].join('\n');
                            const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `${workflow.ticketId}-gst-credit-note.txt`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          Download
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const g = workflow.gstBreakdown;
                            const company = workflow.account?.companyName || workflow.accountId;
                            const esc = (s) =>
                              String(s ?? '')
                                .replace(/&/g, '&amp;')
                                .replace(/</g, '&lt;')
                                .replace(/>/g, '&gt;');
                            const html = `<!doctype html><html><head><title>GST Credit Note - ${esc(workflow.ticketId)}</title>
                              <style>body{font-family:Arial,sans-serif;color:#0f172a;padding:32px;max-width:680px;margin:0 auto}
                              h1{font-size:20px;margin:0 0 4px} .sub{color:#475569;font-size:12px;margin-bottom:24px}
                              table{width:100%;border-collapse:collapse;margin:16px 0} td,th{border:1px solid #cbd5e1;padding:8px 12px;font-size:13px;text-align:left}
                              th{background:#f1f5f9} .right{text-align:right;font-family:monospace} .total{font-weight:bold;background:#ecfdf5}</style></head>
                              <body>
                                <h1>TAX CREDIT NOTE (INDIAN B2B GST)</h1>
                                <div class="sub">AutoSLA Autonomous Billing Settlement • SAC ${esc(g.sacCode || '998314')}</div>
                                <p><strong>Ledger / Note ID:</strong> ${esc(workflow.ledgerId || workflow.ticketId)}<br/>
                                <strong>Ticket:</strong> ${esc(workflow.ticketId)}<br/>
                                <strong>Customer:</strong> ${esc(company)} (${esc(workflow.accountId)})<br/>
                                <strong>Settlement Note:</strong> ${esc(workflow.overrideReason || 'Standard Policy Settlement')}</p>
                                <table>
                                  <thead><tr><th>Particulars</th><th class="right">Amount (INR)</th></tr></thead>
                                  <tbody>
                                    <tr><td>Taxable Base Value</td><td class="right">${esc(formatINR(g.taxableBaseInr, { minimumFractionDigits: 2 }))}</td></tr>
                                    <tr><td>CGST @ 9%</td><td class="right">${esc(formatINR(g.cgst9PercentInr, { minimumFractionDigits: 2 }))}</td></tr>
                                    <tr><td>SGST @ 9%</td><td class="right">${esc(formatINR(g.sgst9PercentInr, { minimumFractionDigits: 2 }))}</td></tr>
                                    <tr class="total"><td>Total Credit Issued (18% GST Inclusive)</td><td class="right">${esc(formatINR(g.totalCreditInr, { minimumFractionDigits: 2 }))}</td></tr>
                                  </tbody>
                                </table>
                              </body></html>`;
                            const iframe = document.createElement('iframe');
                            iframe.style.position = 'fixed';
                            iframe.style.right = '0';
                            iframe.style.bottom = '0';
                            iframe.style.width = '0';
                            iframe.style.height = '0';
                            iframe.style.border = '0';
                            document.body.appendChild(iframe);
                            iframe.contentDocument.open();
                            iframe.contentDocument.write(html);
                            iframe.contentDocument.close();
                            iframe.contentWindow.focus();
                            iframe.contentWindow.print();
                            setTimeout(() => document.body.removeChild(iframe), 1500);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          Print
                        </button>
                      </div>
                    </div>

                    {showGstNote && (
                      <div className="mt-3 rounded-lg bg-slate-950 border border-slate-800 p-3 text-xs space-y-1.5">
                        <div className="flex items-center justify-between text-slate-300 font-semibold border-b border-slate-800 pb-1.5">
                          <span>B2B GST Credit Note ({workflow.ledgerId || workflow.ticketId})</span>
                          <span className="font-mono text-[11px] text-indigo-300">
                            SAC {workflow.gstBreakdown.sacCode || '998314'}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>Taxable Base Value</span>
                          <span className="font-mono text-slate-200">
                            {formatINR(workflow.gstBreakdown.taxableBaseInr, { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>CGST @ 9%</span>
                          <span className="font-mono text-slate-200">
                            {formatINR(workflow.gstBreakdown.cgst9PercentInr, { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>SGST @ 9%</span>
                          <span className="font-mono text-slate-200">
                            {formatINR(workflow.gstBreakdown.sgst9PercentInr, { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="flex justify-between font-semibold text-teal-300 border-t border-slate-800 pt-1.5">
                          <span>Total Credit (18% GST Inclusive)</span>
                          <span className="font-mono">
                            {formatINR(workflow.gstBreakdown.totalCreditInr, { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
            </div>
          </div>

          {/* 7-Rule Policy & Risk Gate Matrix */}
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Deterministic Policy & Risk Guardrails (7 Rules)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {POLICY_RULES.map((rule) => {
                const triggered = Boolean(policyChecks[rule.key]);
                return (
                  <div
                    key={rule.key}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-medium ${
                      triggered
                        ? 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                        : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                    }`}
                  >
                    {triggered ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    )}
                    <span>{rule.label}</span>
                  </div>
                );
              })}
            </div>
            {ai.escalationReasons?.length > 0 && (
              <ul className="space-y-1 text-xs text-amber-200 list-disc list-inside pt-1">
                {ai.escalationReasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Incident Deduplication & Credit Ledger Audit */}
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <ReceiptText className="w-4 h-4 text-teal-400" />
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Incident Deduplication &amp; Credit Ledger Audit
                </span>
              </div>
              {workflow.ledgerId ? (
                <span className="font-mono text-[11px] px-2.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Ledger ID: {workflow.ledgerId}
                </span>
              ) : (
                <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  No Ledger Mutation
                </span>
              )}
            </div>

            {(ai.duplicateIncidentClaim || workflow.duplicateIncidentRefs?.length > 0) && (
              <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  Duplicate Claim Blocked
                </div>
                <p className="text-xs text-rose-100/90">
                  Already credited in{' '}
                  <strong className="font-mono">
                    {workflow.duplicateIncidentRefs?.join(', ') || 'a prior ticket'}
                  </strong>
                  . Unsettled downtime excluded to prevent double-dipping.
                </p>
              </div>
            )}

            <div className="text-xs text-slate-300">
              {workflow.ledgerId ? (
                <span>
                  Settled <strong>{workflow.linkedIncidentIds?.length || 0}</strong> telemetry incident(s) under
                  immutable ledger ID <strong className="font-mono text-teal-300">{workflow.ledgerId}</strong>.
                </span>
              ) : (
                <span>
                  Unsettled telemetry incidents linked to this claim:{' '}
                  <strong>{workflow.linkedIncidentIds?.length || 0}</strong>
                </span>
              )}
            </div>
          </div>

          {/* Synthesis & Drafted Customer Email */}
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-indigo-400" />
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  AI Reasoning & Drafted Customer Email
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyReply}
                className="inline-flex items-center gap-1 text-[11px] text-indigo-300 hover:text-indigo-200 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <p className="text-xs text-slate-300">{ai.reasoningSummary}</p>
            <textarea
              rows={3}
              value={replyDraft}
              onChange={(e) => setReplyDraft(e.target.value)}
              disabled={workflow.status !== 'PENDING_APPROVAL' || !canApprove}
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500 disabled:opacity-80"
            />
          </div>

          {/* Email Dispatch Status & Preview / Resend */}
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Automated Email Dispatch
                </span>
              </div>
              {(() => {
                const emailStatus = workflow.emailDelivery?.status || 'PENDING';
                const badgeClass =
                  emailStatus === 'SENT'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : emailStatus === 'FAILED'
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    : 'bg-slate-800 text-slate-300 border-slate-700';
                return (
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badgeClass}`}>
                    {emailStatus}
                  </span>
                );
              })()}
            </div>

            {workflow.emailDelivery?.recipient ? (
              <div className="text-xs text-slate-300 space-y-1">
                <div>
                  <span className="text-slate-400">Type:</span>{' '}
                  <strong>
                    {workflow.emailDelivery.kind === 'MANAGER_ESCALATION_ALERT'
                      ? 'Manager Escalation Alert'
                      : 'Customer Resolution & GST Notice'}
                  </strong>{' '}
                  • <span className="text-slate-400">Via:</span>{' '}
                  <span className="font-mono uppercase text-[11px] text-cyan-300">
                    {workflow.emailDelivery.transport || 'smtp'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400">Recipient:</span>{' '}
                  <span className="font-mono text-slate-100">{workflow.emailDelivery.recipient}</span>
                </div>
                {workflow.emailDelivery.messageId && (
                  <div className="text-[11px] text-slate-400 truncate">
                    Message ID: <span className="font-mono text-slate-300">{workflow.emailDelivery.messageId}</span>
                  </div>
                )}
                {workflow.emailDelivery.error && (
                  <div className="text-[11px] text-rose-300">
                    Error: {workflow.emailDelivery.error}
                  </div>
                )}
                {workflow.emailDelivery.previewUrl && (
                  <div className="pt-1">
                    <a
                      href={workflow.emailDelivery.previewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Live Email Preview (Ethereal Inbox)
                    </a>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No email dispatch recorded for this workflow yet.</p>
            )}

            {canApprove && onResendEmail && (
              <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  placeholder="Override recipient email (optional)"
                  value={customRecipient}
                  onChange={(e) => setCustomRecipient(e.target.value)}
                  className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="button"
                  disabled={emailSending}
                  onClick={() => onResendEmail(workflow._id, customRecipient.trim())}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-200 border border-cyan-500/40 transition disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {emailSending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  {emailSending ? 'Sending...' : 'Test / Resend Email'}
                </button>
              </div>
            )}
          </div>

          {/* Interactive 6-Step Agent Trace Timeline */}
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-4">
            <div className="flex items-center gap-2 mb-3">
              <Terminal className="w-4 h-4 text-indigo-400" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Agent Execution Trace Timeline
              </span>
            </div>

            <div className="space-y-2.5">
              {trace.map((step) => {
                const isExpanded = Boolean(expandedSteps[step.step]);
                return (
                  <div
                    key={step.step}
                    className="rounded-lg bg-slate-950 border border-slate-800 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleStep(step.step)}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-900/60 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="w-6 h-6 rounded-full bg-slate-800 border border-slate-700 text-xs font-bold text-white flex items-center justify-center shrink-0">
                          {step.step}
                        </span>
                        <PhaseBadge phase={step.phase} />
                        <span className="font-mono text-xs text-indigo-300">{step.toolName}</span>
                        {step.output?.fallbackTriggered && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                            Fallback
                          </span>
                        )}
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="px-3.5 pb-3 pt-2 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <div className="text-slate-400 font-semibold mb-1">Input JSON</div>
                          <pre className="p-2 rounded bg-slate-900 text-slate-300 overflow-x-auto max-h-56">
                            {JSON.stringify(step.input, null, 2)}
                          </pre>
                        </div>
                        <div>
                          <div className="text-slate-400 font-semibold mb-1">Output JSON</div>
                          <pre className="p-2 rounded bg-slate-900 text-slate-300 overflow-x-auto max-h-56">
                            {JSON.stringify(step.output, null, 2)}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {workflow.reviewNotes && (
            <div className="rounded-lg bg-slate-900 border border-slate-800 p-3 text-xs text-slate-300">
              <strong className="text-white">
                Human Review ({workflow.reviewedBy?.name || 'Manager'}):
              </strong>{' '}
              {workflow.reviewNotes}
            </div>
          )}
        </div>

        {/* Sticky Approval Footer or Employee Read-Only Banner */}
        {(workflow.status === 'PENDING_APPROVAL' || !canApprove) && (
          <div className="p-4 border-t border-slate-800 bg-slate-900/95 space-y-3">
            {canApprove ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Approved Credit Amount (INR)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={approvedAmount}
                      onChange={(e) => setApprovedAmount(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Override Reason (optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., Partial goodwill settlement"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Add review notes for this decision..."
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => onDecision(workflow._id, 'reject', reviewNotes, replyDraft)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600/20 hover:bg-rose-600/30 text-rose-200 border border-rose-500/40 transition disabled:opacity-50 cursor-pointer"
                  >
                    {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}
                    Reject Claim
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => {
                      const parsed = Number(approvedAmount);
                      const finalAmt =
                        Number.isFinite(parsed) && parsed >= 0
                          ? parsed
                          : workflow.aiAssessment?.calculatedCredit ?? 0;
                      onDecision(workflow._id, 'approve', reviewNotes, replyDraft, finalAmt, overrideReason);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition disabled:opacity-50 cursor-pointer"
                  >
                    {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    Approve & Execute Credit
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs text-slate-300 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2.5">
                <Lock className="w-4 h-4 text-sky-400 shrink-0" />
                <span>
                  Read-only trace view (<strong className="capitalize">{userRole}</strong>): claim approvals,
                  INR overrides, and email dispatches are restricted to <strong>Manager</strong> or{' '}
                  <strong>Admin</strong> roles.
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
