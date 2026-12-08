import { TicketWorkflow } from '../models/TicketWorkflow.js';
import { planTicketWithGemini, synthesizeReplyWithGemini } from './geminiService.js';
import {
  queryTelemetryAndAccount,
  calculateSlaCredit,
  evaluatePolicyGate,
  applyBillingCredit,
} from './tools.js';

async function generateTicketId() {
  const count = await TicketWorkflow.countDocuments();
  const suffix = 1001 + count + Math.floor(Math.random() * 90);
  return `TKT-${suffix}`;
}

export async function runWorkflowPipeline(
  { ticketId: explicitTicketId, submittedBy, accountId, claimText, requestedRefundType },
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

  // Step 2 — Tool 1: queryTelemetryAndAccount
  const telemetry = await queryTelemetryAndAccount(accountId, plan.extractedService);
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
      totalDowntimeMinutes: telemetry.totalDowntimeMinutes,
      verifiedOutage: telemetry.verifiedOutage,
      fallbackTriggered: telemetry.fallbackTriggered,
      ...(telemetry.reason ? { reason: telemetry.reason } : {}),
    },
    timestamp: new Date(),
  });

  // Step 3 — Tool 2: calculateSlaCredit
  const sla = calculateSlaCredit(
    telemetry.account.monthlyFee,
    telemetry.account.slaGuaranteePercent,
    telemetry.totalDowntimeMinutes
  );
  trace.push({
    step: 3,
    phase: 'TOOL_CALL',
    toolName: 'calculateSlaCredit',
    input: {
      monthlyFee: telemetry.account.monthlyFee,
      slaGuaranteePercent: telemetry.account.slaGuaranteePercent,
      downtimeMinutes: telemetry.totalDowntimeMinutes,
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
      verifiedDowntimeMinutes: telemetry.totalDowntimeMinutes,
      calculatedCredit: sla.calculatedCredit,
      slaBreached: sla.slaBreached,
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

  // Step 5 — Deterministic Policy & Risk Gate
  const policyGate = evaluatePolicyGate({
    account: telemetry.account,
    sla,
    plan,
    confidenceScore: synthesis.confidenceScore,
    requestedRefundType,
    claimText,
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
    },
    output: policyGate,
    timestamp: new Date(),
  });

  // Step 6 — Tool 3: applyBillingCredit OR pause at HUMAN_GATE
  let finalStatus = 'PENDING_APPROVAL';
  if (!policyGate.escalate) {
    const ledgerUpdate = await applyBillingCredit(accountId, ticketId, sla.calculatedCredit);
    finalStatus = 'AUTO_APPROVED';
    trace.push({
      step: 6,
      phase: 'TOOL_CALL',
      toolName: 'applyBillingCredit',
      input: { accountId, ticketId, creditAmount: sla.calculatedCredit },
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
    claimText,
    requestedRefundType,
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
    },
    status: finalStatus,
    agentTrace: trace,
  });

  return workflow.toObject();
}
