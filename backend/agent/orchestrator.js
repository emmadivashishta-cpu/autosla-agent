import { TicketWorkflow } from '../models/TicketWorkflow.js';
import { planTicketWithGemini, synthesizeReplyWithGemini } from './geminiService.js';
import { computeGstCreditBreakdown } from './gstHelper.js';
import { dispatchWorkflowEmail } from '../services/emailService.js';
import {
  queryTelemetryAndAccount,
  calculateSlaCredit,
  evaluatePolicyGate,
  applyBillingCredit,
} from './tools.js';

async function generateTicketId() {
  const count = await TicketWorkflow.countDocuments();
  const seq = 1001 + count;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const rand = Math.floor(100 + Math.random() * 900);
    const candidate = `TKT-${seq + attempt}-${rand}`;
    const exists = await TicketWorkflow.exists({ ticketId: candidate });
    if (!exists) return candidate;
  }
  return `TKT-${seq}-${String(Date.now()).slice(-4)}`;
}

export async function runWorkflowPipeline(
  {
    ticketId: explicitTicketId,
    submittedBy,
    accountId,
    customerEmail = '',
    claimText,
    requestedRefundType,
  },
  options = {}
) {
  const ticketId = explicitTicketId || (await generateTicketId());
  const trace = [];

  // Step 1 — Agent Planning (Gemini Structured JSON)
  const plan = await planTicketWithGemini(
    { accountId, claimText, requestedRefundType },
    options.geminiOptions
  );
  trace.push({
    step: 1,
    phase: 'PLAN',
    toolName: 'geminiPlanClassifier',
    input: { accountId, requestedRefundType, claimText },
    output: {
      claimCategory: plan.claimCategory,
      extractedService: plan.extractedService,
      sentiment: plan.sentiment,
      confidenceScore: plan.confidenceScore,
      executionPlan: plan.executionPlan,
      modelUsed: plan.modelUsed,
      fallbackTriggered: plan.fallbackTriggered,
      ...(plan.fallbackReason ? { fallbackReason: plan.fallbackReason } : {}),
    },
    timestamp: new Date(),
  });

  // Step 2 — Tool 1: queryTelemetryAndAccount (separates unsettled vs settled incidents)
  const telemetry = await queryTelemetryAndAccount(accountId, plan.extractedService);
  const linkedIncidentIds = telemetry.unsettledIncidents.map((l) => l._id);

  trace.push({
    step: 2,
    phase: 'TOOL_CALL',
    toolName: 'queryTelemetryAndAccount',
    input: { accountId, extractedService: plan.extractedService },
    output: {
      companyName: telemetry.account.companyName,
      tier: telemetry.account.tier,
      monthlyFee: telemetry.account.monthlyFee,
      slaGuaranteePercent: telemetry.account.slaGuaranteePercent,
      recentClaimsCount90d: telemetry.account.recentClaimsCount90d,
      servicesChecked: telemetry.servicesChecked,
      unsettledIncidentCount: telemetry.unsettledIncidents.length,
      alreadySettledCount: telemetry.alreadySettledIncidents.length,
      alreadySettledIds: telemetry.alreadySettledIds,
      duplicateIncidentRefs: telemetry.duplicateIncidentRefs,
      unsettledDowntimeMinutes: telemetry.unsettledDowntimeMinutes,
      verifiedOutage: telemetry.verifiedOutage,
      fallbackTriggered: telemetry.fallbackTriggered,
      ...(telemetry.reason ? { reason: telemetry.reason } : {}),
    },
    timestamp: new Date(),
  });

  // Step 3 — Tool 2: calculateSlaCredit (strictly from unsettled downtime minutes)
  const sla = calculateSlaCredit(
    telemetry.account.monthlyFee,
    telemetry.account.slaGuaranteePercent,
    telemetry.unsettledDowntimeMinutes
  );
  trace.push({
    step: 3,
    phase: 'TOOL_CALL',
    toolName: 'calculateSlaCredit',
    input: {
      monthlyFee: telemetry.account.monthlyFee,
      slaGuaranteePercent: telemetry.account.slaGuaranteePercent,
      downtimeMinutes: telemetry.unsettledDowntimeMinutes,
    },
    output: sla,
    timestamp: new Date(),
  });

  // Step 4 — Synthesis & Customer Reply (Gemini Structured JSON)
  const synthesis = await synthesizeReplyWithGemini(
    { accountId, claimText, requestedRefundType, plan, telemetry, sla },
    options.geminiOptions
  );
  trace.push({
    step: 4,
    phase: 'OBSERVATION',
    toolName: 'geminiSynthesizeReply',
    input: {
      verifiedDowntimeMinutes: telemetry.unsettledDowntimeMinutes,
      calculatedCredit: sla.calculatedCredit,
      slaBreached: sla.slaBreached,
      duplicateIncidentRefs: telemetry.duplicateIncidentRefs,
    },
    output: {
      reasoningSummary: synthesis.reasoningSummary,
      confidenceScore: synthesis.confidenceScore,
      draftedCustomerReply: synthesis.draftedCustomerReply,
      modelUsed: synthesis.modelUsed,
      fallbackTriggered: synthesis.fallbackTriggered,
      ...(synthesis.fallbackReason ? { fallbackReason: synthesis.fallbackReason } : {}),
    },
    timestamp: new Date(),
  });

  // Step 5 — Deterministic Policy & Risk Gate (7 rules including DUPLICATE_INCIDENT_CLAIM)
  const policyGate = evaluatePolicyGate({
    account: telemetry.account,
    sla,
    plan,
    confidenceScore: synthesis.confidenceScore,
    requestedRefundType,
    claimText,
    telemetry,
  });
  trace.push({
    step: 5,
    phase: 'POLICY_CHECK',
    toolName: 'evaluatePolicyGate',
    input: {
      tier: telemetry.account.tier,
      calculatedCredit: sla.calculatedCredit,
      requestedRefundType,
      sentiment: plan.sentiment,
      confidenceScore: synthesis.confidenceScore,
      recentClaimsCount90d: telemetry.account.recentClaimsCount90d,
      slaBreached: sla.slaBreached,
      duplicateIncidentRefs: telemetry.duplicateIncidentRefs,
    },
    output: policyGate,
    timestamp: new Date(),
  });

  // Step 6 — Tool 3: applyBillingCredit OR pause at HUMAN_GATE
  let finalStatus = 'PENDING_APPROVAL';
  let ledgerId = null;
  let approvedCreditAmount = null;
  let gstBreakdown = computeGstCreditBreakdown(0);

  if (!policyGate.escalate) {
    const ledgerUpdate = await applyBillingCredit(accountId, ticketId, sla.calculatedCredit, {
      telemetryLogIds: linkedIncidentIds,
      approvedBy: 'AUTONOMOUS_AGENT',
    });
    finalStatus = 'AUTO_APPROVED';
    ledgerId = ledgerUpdate.ledgerId;
    approvedCreditAmount = sla.calculatedCredit;
    gstBreakdown = computeGstCreditBreakdown(sla.calculatedCredit);
    trace.push({
      step: 6,
      phase: 'TOOL_CALL',
      toolName: 'applyBillingCredit',
      input: {
        accountId,
        ticketNumber: ticketId,
        amountInr: sla.calculatedCredit,
        telemetryLogIds: linkedIncidentIds.map(String),
      },
      output: ledgerUpdate,
      timestamp: new Date(),
    });
  } else {
    trace.push({
      step: 6,
      phase: 'HUMAN_GATE',
      toolName: 'humanApprovalQueue',
      input: { escalationReasons: policyGate.escalationReasons },
      output: {
        status: 'PENDING_APPROVAL',
        accountCreditBalanceModified: false,
        awaitingRole: 'manager | admin',
      },
      timestamp: new Date(),
    });
  }

  const workflow = await TicketWorkflow.create({
    ticketId,
    submittedBy,
    accountId,
    customerEmail: String(customerEmail || telemetry.account.contactEmail || '').trim().toLowerCase(),
    claimText,
    requestedRefundType,
    approvedCreditAmount,
    gstBreakdown,
    ledgerId,
    linkedIncidentIds,
    duplicateIncidentRefs: telemetry.duplicateIncidentRefs,
    aiAssessment: {
      claimCategory: plan.claimCategory,
      extractedService: plan.extractedService,
      sentiment: plan.sentiment,
      confidenceScore: synthesis.confidenceScore,
      calculatedCredit: sla.calculatedCredit,
      decision: finalStatus,
      escalationReasons: policyGate.escalationReasons,
      reasoningSummary: synthesis.reasoningSummary,
      draftedCustomerReply: synthesis.draftedCustomerReply,
      modelUsed: synthesis.modelUsed || plan.modelUsed,
      fallbackTriggered: Boolean(plan.fallbackTriggered || synthesis.fallbackTriggered),
      duplicateIncidentClaim: Boolean(policyGate.checks.duplicateIncidentClaim),
    },
    status: finalStatus,
    agentTrace: trace,
  });

  if (!options.skipEmail) {
    const emailDelivery = await dispatchWorkflowEmail({
      workflow: workflow.toObject(),
      account: telemetry.account,
    });
    workflow.emailDelivery = emailDelivery;
    await workflow.save();
  }

  return workflow.toObject();
}
