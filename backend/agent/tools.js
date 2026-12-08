import { Account } from '../models/Account.js';
import { TelemetryLog } from '../models/TelemetryLog.js';
import { CreditLedger } from '../models/CreditLedger.js';

export const MONTHLY_MINUTES = 43200;
export const AUTONOMOUS_CREDIT_CAP_INR = 10000;

function formatInr(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));
}

/**
 * Tool 1: queryTelemetryAndAccount(accountId, extractedService)
 * Queries MongoDB for Account and matching TelemetryLog.
 * Deduplicates settled incidents so only unsettled outages count toward new SLA credits.
 */
export async function queryTelemetryAndAccount(accountId, extractedService) {
  const account = await Account.findOne({ accountId }).lean();
  if (!account) {
    throw new Error(`Account '${accountId}' not found.`);
  }

  const normalizedService = String(extractedService || '').trim();
  const isUnknown = !normalizedService || normalizedService.toUpperCase() === 'UNKNOWN';

  let logs = [];
  let fallbackTriggered = false;
  let reason = '';

  if (!isUnknown) {
    logs = await TelemetryLog.find({
      accountId,
      service: new RegExp(`^${normalizedService.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    })
      .sort({ incidentStart: -1 })
      .lean();
  }

  if (isUnknown || logs.length === 0) {
    fallbackTriggered = true;
    reason = 'Service unspecified or no exact match; broadened search to all account services';
    logs = await TelemetryLog.find({ accountId }).sort({ incidentStart: -1 }).lean();
  }

  const verifiedLogs = logs.filter((l) => l.verifiedOutage && l.downtimeMinutes > 0);
  const unsettledLogs = verifiedLogs.filter((l) => !l.settled);
  const settledLogs = verifiedLogs.filter((l) => Boolean(l.settled));

  const totalDowntimeMinutes = unsettledLogs.reduce((sum, l) => sum + (l.downtimeMinutes || 0), 0);
  const duplicateIncidentDetected = unsettledLogs.length === 0 && settledLogs.length > 0;
  const alreadySettledIncidentRefs = settledLogs.map((l) => ({
    incidentId: String(l._id),
    service: l.service,
    downtimeMinutes: l.downtimeMinutes,
    settledTicketId: l.settledTicketId || 'PRIOR_TICKET',
    settledLedgerId: l.settledLedgerId || null,
  }));

  const servicesChecked = logs.length
    ? Array.from(new Set(logs.map((l) => l.service)))
    : ['ALL_SERVICES'];

  return {
    account,
    logs,
    verifiedLogs,
    unsettledLogs,
    settledLogs,
    alreadySettledIncidentRefs,
    duplicateIncidentDetected,
    servicesChecked,
    totalDowntimeMinutes,
    verifiedOutage: totalDowntimeMinutes > 0,
    fallbackTriggered,
    ...(fallbackTriggered ? { reason } : {}),
  };
}

/**
 * Tool 2: calculateSlaCredit(monthlyFee, slaGuaranteePercent, downtimeMinutes)
 * Deterministic SLA math (INR):
 * 43,200 mins/month; 99.9% SLA = 43.2 mins allowed downtime.
 * If downtimeMinutes <= allowedDowntime -> ₹0.
 * If breached: 10% of monthlyFee for < 120 mins breach; 25% of monthlyFee for >= 120 mins breach.
 */
export function calculateSlaCredit(monthlyFee, slaGuaranteePercent = 99.9, downtimeMinutes = 0) {
  const fee = Math.max(0, Number(monthlyFee || 0));
  const sla = Number(slaGuaranteePercent || 99.9);
  const downtime = Math.max(0, Number(downtimeMinutes || 0));
  const allowedDowntime = Number((MONTHLY_MINUTES * (1 - sla / 100)).toFixed(2));
  const actualUptimePercent = Number((((MONTHLY_MINUTES - downtime) / MONTHLY_MINUTES) * 100).toFixed(4));

  const slaBreached = downtime > allowedDowntime;
  let creditPercent = 0;

  if (slaBreached) {
    creditPercent = downtime < 120 ? 10 : 25;
  }

  const calculatedCredit = Number(((fee * creditPercent) / 100).toFixed(2));

  return {
    currency: 'INR',
    monthlyFee: fee,
    slaGuaranteePercent: sla,
    monthlyMinutes: MONTHLY_MINUTES,
    allowedDowntime,
    downtimeMinutes: downtime,
    actualUptimePercent,
    slaBreached,
    creditPercent,
    calculatedCredit,
    formula: slaBreached
      ? `${downtime}m > ${allowedDowntime}m allowed -> ${creditPercent}% of ${formatInr(fee)} = ${formatInr(calculatedCredit)}`
      : `${downtime}m <= ${allowedDowntime}m allowed -> ₹0.00 credit`,
  };
}

/**
 * Step 5: Deterministic Policy & Risk Gate
 * Escalates to PENDING_APPROVAL if ANY of the 7 rules trigger (including duplicate incident guard).
 */
export function evaluatePolicyGate({
  account,
  sla,
  plan,
  confidenceScore,
  requestedRefundType,
  claimText,
  telemetry = null,
}) {
  const escalationReasons = [];
  const lowerClaim = String(claimText || '').toLowerCase();
  const customerClaimsOutage =
    plan.claimCategory === 'SLA_OUTAGE' ||
    lowerClaim.includes('outage') ||
    lowerClaim.includes('downtime') ||
    lowerClaim.includes('down');

  const duplicateIncidentDetected = Boolean(
    telemetry?.duplicateIncidentDetected && customerClaimsOutage
  );
  const noVerifiedBreachForClaim = customerClaimsOutage && !sla.slaBreached;
  const highValueCredit = sla.calculatedCredit > AUTONOMOUS_CREDIT_CAP_INR;
  const bankRefundRequested = requestedRefundType === 'BANK_REFUND';
  const enterpriseOrChurnRisk =
    account.tier === 'ENTERPRISE' || plan.sentiment === 'CHURN_LEGAL_THREAT';
  const lowConfidence = Number(confidenceScore) < 0.85;
  const repeatClaimant = Number(account.recentClaimsCount90d || 0) >= 2;

  if (duplicateIncidentDetected) {
    const refs = telemetry.alreadySettledIncidentRefs || [];
    const detail = refs
      .map((r) => `${r.service} (${r.downtimeMinutes}m) already settled in ${r.settledTicketId}`)
      .join('; ');
    escalationReasons.push(`Duplicate incident guard (double-dip blocked): ${detail}`);
  }
  if (noVerifiedBreachForClaim) {
    escalationReasons.push(
      `Telemetry mismatch: unsettled verified downtime (${sla.downtimeMinutes}m) <= SLA allowance (${sla.allowedDowntime}m) despite outage claim`
    );
  }
  if (highValueCredit) {
    escalationReasons.push(
      `Calculated credit (${formatInr(sla.calculatedCredit)}) exceeds ${formatInr(AUTONOMOUS_CREDIT_CAP_INR)} autonomous cap`
    );
  }
  if (bankRefundRequested) {
    escalationReasons.push('Direct BANK_REFUND (NEFT/IMPS reversal) requested instead of ACCOUNT_CREDIT');
  }
  if (enterpriseOrChurnRisk) {
    const why = [];
    if (account.tier === 'ENTERPRISE') why.push('ENTERPRISE tier account');
    if (plan.sentiment === 'CHURN_LEGAL_THREAT') why.push('CHURN_LEGAL_THREAT sentiment detected');
    escalationReasons.push(`High-touch risk gate: ${why.join(' + ')}`);
  }
  if (lowConfidence) {
    escalationReasons.push(`AI confidence (${Number(confidenceScore).toFixed(2)}) is below 0.85 threshold`);
  }
  if (repeatClaimant) {
    escalationReasons.push(`Repeat claimant guard: ${account.recentClaimsCount90d} claims in 90d (>= 2)`);
  }

  return {
    escalate: escalationReasons.length > 0,
    escalationReasons,
    checks: {
      duplicateIncidentDetected,
      noVerifiedBreachForClaim,
      highValueCredit,
      bankRefundRequested,
      enterpriseOrChurnRisk,
      lowConfidence,
      repeatClaimant,
    },
  };
}

/**
 * Tool 3 (Irreversible Action): applyBillingCredit(accountId, ticketId, creditAmount, options)
 * Idempotently writes a CreditLedger entry, marks linked TelemetryLog incidents as settled,
 * and increments Account.accountCreditBalance + Account.recentClaimsCount90d.
 */
export async function applyBillingCredit(accountId, ticketId, creditAmount, options = {}) {
  const existingLedger = await CreditLedger.findOne({ ticketId }).lean();
  if (existingLedger) {
    const account = await Account.findOne({ accountId }).lean();
    return {
      applied: true,
      idempotentHit: true,
      currency: existingLedger.currency,
      ledgerId: existingLedger.ledgerId,
      ticketId,
      accountId,
      creditAmount: existingLedger.creditAmount,
      settledIncidentCount: existingLedger.incidentIds?.length || 0,
      newAccountCreditBalance: account?.accountCreditBalance ?? 0,
      newRecentClaimsCount90d: account?.recentClaimsCount90d ?? 0,
    };
  }

  const amount = Math.max(0, Number(Number(creditAmount || 0).toFixed(2)));
  const incidentIds = Array.isArray(options.incidentIds) ? options.incidentIds : [];
  const ledgerId = `LED-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

  const updatedAccount = await Account.findOneAndUpdate(
    { accountId },
    {
      $inc: {
        accountCreditBalance: amount,
        recentClaimsCount90d: 1,
      },
    },
    { new: true }
  ).lean();

  if (!updatedAccount) {
    throw new Error(`Account '${accountId}' not found while applying billing credit.`);
  }

  await CreditLedger.create({
    ledgerId,
    ticketId,
    workflowRef: options.workflowRef || null,
    accountId,
    incidentIds,
    creditAmount: amount,
    currency: 'INR',
    refundType: options.refundType || 'ACCOUNT_CREDIT',
    approvalMode: options.approvalMode || 'AUTO_APPROVED',
    approvedBy: options.approvedBy || 'AutoSLA Autonomous Agent',
  });

  let settledIncidentCount = 0;
  if (incidentIds.length > 0) {
    const settleRes = await TelemetryLog.updateMany(
      { _id: { $in: incidentIds }, settled: { $ne: true } },
      {
        $set: {
          settled: true,
          settledTicketId: ticketId,
          settledLedgerId: ledgerId,
          settledAt: new Date(),
        },
      }
    );
    settledIncidentCount = settleRes.modifiedCount || 0;
  }

  return {
    applied: true,
    idempotentHit: false,
    currency: 'INR',
    ledgerId,
    ticketId,
    accountId,
    creditAmount: amount,
    settledIncidentCount,
    newAccountCreditBalance: updatedAccount.accountCreditBalance,
    newRecentClaimsCount90d: updatedAccount.recentClaimsCount90d,
  };
}
