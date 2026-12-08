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
 * Separates matching telemetry logs into unsettled incidents (settled: false)
 * and already-settled incidents (settled: true). Only sums downtime from unsettled logs.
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
  const unsettledIncidents = verifiedLogs.filter((l) => !l.settled);
  const alreadySettledIncidents = verifiedLogs.filter((l) => Boolean(l.settled));

  const unsettledDowntimeMinutes = unsettledIncidents.reduce(
    (sum, l) => sum + (l.downtimeMinutes || 0),
    0
  );

  const duplicateIncidentRefs = Array.from(
    new Set(
      alreadySettledIncidents
        .map((l) => l.creditedWorkflowId)
        .filter(Boolean)
    )
  );

  const servicesChecked = logs.length
    ? Array.from(new Set(logs.map((l) => l.service)))
    : ['ALL_SERVICES'];

  return {
    account,
    logs,
    verifiedLogs,
    unsettledIncidents,
    alreadySettledIncidents,
    alreadySettledIds: alreadySettledIncidents.map((l) => String(l._id)),
    duplicateIncidentRefs,
    servicesChecked,
    unsettledDowntimeMinutes,
    totalDowntimeMinutes: unsettledDowntimeMinutes,
    verifiedOutage: unsettledDowntimeMinutes > 0,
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
 * Escalates to PENDING_APPROVAL if ANY of the 7 rules trigger (including DUPLICATE_INCIDENT_CLAIM).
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

  const alreadySettledCount = telemetry?.alreadySettledIncidents?.length || 0;
  const unsettledDowntime = telemetry?.unsettledDowntimeMinutes ?? sla.downtimeMinutes;
  const duplicateIncidentClaim = Boolean(
    customerClaimsOutage && alreadySettledCount > 0 && unsettledDowntime === 0
  );

  const noVerifiedBreachForClaim =
    !duplicateIncidentClaim && customerClaimsOutage && !sla.slaBreached;
  const highValueCredit = sla.calculatedCredit > AUTONOMOUS_CREDIT_CAP_INR;
  const bankRefundRequested = requestedRefundType === 'BANK_REFUND';
  const enterpriseOrChurnRisk =
    account.tier === 'ENTERPRISE' || plan.sentiment === 'CHURN_LEGAL_THREAT';
  const lowConfidence = Number(confidenceScore) < 0.85;
  const repeatClaimant = Number(account.recentClaimsCount90d || 0) >= 2;

  if (duplicateIncidentClaim) {
    const refs = telemetry?.duplicateIncidentRefs || [];
    const refLabel = refs.length > 0 ? refs.join(', ') : 'a prior ticket';
    escalationReasons.push(`DUPLICATE_INCIDENT_CLAIM: Incident already credited in ${refLabel}`);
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
      duplicateIncidentClaim,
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
 * Tool 3 (Irreversible Action): applyBillingCredit(accountId, ticketNumber, amountInr, options)
 * Atomically marks TelemetryLog documents settled, writes immutable CreditLedger (LDG-YYYY-XXXX),
 * and increments Account.accountCreditBalance + recentClaimsCount90d.
 * Rejects with 409 Conflict if underlying telemetry logs were already settled in the meantime.
 */
export async function applyBillingCredit(accountId, ticketNumber, amountInr, options = {}) {
  const existingLedger = await CreditLedger.findOne({ ticketNumber }).lean();
  if (existingLedger) {
    const account = await Account.findOne({ accountId }).lean();
    return {
      applied: true,
      idempotentHit: true,
      ledgerId: existingLedger.ledgerId,
      ticketNumber,
      accountId,
      amountInr: existingLedger.amountInr,
      settledIncidentCount: existingLedger.telemetryLogIds?.length || 0,
      newAccountCreditBalance: account?.accountCreditBalance ?? 0,
      newRecentClaimsCount90d: account?.recentClaimsCount90d ?? 0,
    };
  }

  const accountExists = await Account.exists({ accountId });
  if (!accountExists) {
    throw new Error(`Account '${accountId}' not found while applying billing credit.`);
  }

  const telemetryLogIds = Array.isArray(options.telemetryLogIds) ? options.telemetryLogIds : [];
  let telemetryMarked = false;

  if (telemetryLogIds.length > 0) {
    const alreadySettled = await TelemetryLog.find({
      _id: { $in: telemetryLogIds },
      settled: true,
    }).lean();

    if (alreadySettled.length > 0) {
      const priorRefs = Array.from(
        new Set(alreadySettled.map((l) => l.creditedWorkflowId).filter(Boolean))
      );
      const err = new Error(
        `Incident already settled in ${priorRefs.join(', ') || 'another ticket'}; duplicate credit blocked.`
      );
      err.statusCode = 409;
      throw err;
    }

    const claimRes = await TelemetryLog.updateMany(
      { _id: { $in: telemetryLogIds }, settled: { $ne: true } },
      {
        $set: {
          settled: true,
          settledAt: new Date(),
          creditedWorkflowId: ticketNumber,
        },
      }
    );

    if (claimRes.modifiedCount !== telemetryLogIds.length) {
      if (claimRes.modifiedCount > 0) {
        await TelemetryLog.updateMany(
          { _id: { $in: telemetryLogIds }, creditedWorkflowId: ticketNumber },
          { $set: { settled: false, settledAt: null, creditedWorkflowId: null } }
        );
      }
      const err = new Error(
        'One or more underlying telemetry incidents were settled concurrently by another workflow.'
      );
      err.statusCode = 409;
      throw err;
    }
    telemetryMarked = true;
  }

  const amount = Math.max(0, Number(Number(amountInr || 0).toFixed(2)));
  const suffix = `${String(Date.now()).slice(-2)}${Math.floor(10 + Math.random() * 90)}`;
  const ledgerId = `LDG-${new Date().getFullYear()}-${suffix}`;
  const approvedBy = options.approvedBy || 'AUTONOMOUS_AGENT';

  let updatedAccount;
  try {
    updatedAccount = await Account.findOneAndUpdate(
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
      accountId,
      ticketNumber,
      telemetryLogIds,
      amountInr: amount,
      approvedBy,
    });
  } catch (err) {
    if (telemetryMarked) {
      await TelemetryLog.updateMany(
        { _id: { $in: telemetryLogIds }, creditedWorkflowId: ticketNumber },
        { $set: { settled: false, settledAt: null, creditedWorkflowId: null } }
      ).catch(() => {});
    }
    if (updatedAccount) {
      await Account.findOneAndUpdate(
        { accountId },
        { $inc: { accountCreditBalance: -amount, recentClaimsCount90d: -1 } }
      ).catch(() => {});
    }
    throw err;
  }

  return {
    applied: true,
    idempotentHit: false,
    ledgerId,
    ticketNumber,
    accountId,
    amountInr: amount,
    settledIncidentCount: telemetryLogIds.length,
    approvedBy,
    newAccountCreditBalance: updatedAccount.accountCreditBalance,
    newRecentClaimsCount90d: updatedAccount.recentClaimsCount90d,
  };
}
