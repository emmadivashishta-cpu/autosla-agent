import { GoogleGenAI, Type } from '@google/genai';
import { env } from '../config/env.js';

export const GEMINI_MODEL_CHAIN = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'];
const MODEL_CALL_TIMEOUT_MS = 8000;
const MODEL_COOLDOWN_MS = 30000;
const modelCooldownUntil = new Map();

function withTimeout(promise, ms, label) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`${label} timed out after ${ms}ms`);
      err.status = 504;
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

export function formatInrBackend(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));
}

const planResponseSchema = {
  type: Type.OBJECT,
  properties: {
    claimCategory: {
      type: Type.STRING,
      enum: ['SLA_OUTAGE', 'BILLING_DISPUTE', 'PERFORMANCE_DEGRADATION', 'GENERAL_REFUND'],
    },
    extractedService: { type: Type.STRING },
    sentiment: {
      type: Type.STRING,
      enum: ['CALM', 'FRUSTRATED', 'CHURN_LEGAL_THREAT'],
    },
    confidenceScore: { type: Type.NUMBER },
    executionPlan: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ['claimCategory', 'extractedService', 'sentiment', 'confidenceScore', 'executionPlan'],
};

const synthesisResponseSchema = {
  type: Type.OBJECT,
  properties: {
    reasoningSummary: { type: Type.STRING },
    confidenceScore: { type: Type.NUMBER },
    draftedCustomerReply: { type: String },
  },
  required: ['reasoningSummary', 'confidenceScore', 'draftedCustomerReply'],
};

function isRateLimitError(err) {
  const status = err?.status ?? err?.statusCode ?? err?.code;
  const msg = String(err?.message || '').toUpperCase();
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('QUOTA')
  );
}

export function deterministicPlan({ claimText }) {
  const lower = String(claimText || '').toLowerCase();

  let extractedService = 'UNKNOWN';
  if (lower.includes('api-gateway') || lower.includes('api gateway')) extractedService = 'API-Gateway';
  else if (lower.includes('settlement-engine') || lower.includes('settlement engine')) extractedService = 'Settlement-Engine';
  else if (lower.includes('dispatch-api') || lower.includes('dispatch api')) extractedService = 'Dispatch-API';
  else if (lower.includes('auth-service') || lower.includes('auth service')) extractedService = 'Auth-Service';
  else if (lower.includes('checkout')) extractedService = 'Checkout-Engine';
  else if (lower.includes('upi') || lower.includes('payment')) extractedService = 'Payment-Switch';
  else if (lower.includes('billing')) extractedService = 'Billing-Core';
  else {
    const hyphenated = String(claimText || '').match(/\b([A-Za-z]{2,20}-[A-Za-z]{2,20})\b/);
    if (hyphenated) extractedService = hyphenated[1];
  }

  let sentiment = 'CALM';
  if (
    lower.includes('lawyer') ||
    lower.includes('legal') ||
    lower.includes('lawsuit') ||
    lower.includes('cancel') ||
    lower.includes('churn') ||
    lower.includes('breach of contract') ||
    lower.includes('consumer forum')
  ) {
    sentiment = 'CHURN_LEGAL_THREAT';
  } else if (
    lower.includes('unacceptable') ||
    lower.includes('urgent') ||
    lower.includes('frustrated') ||
    lower.includes('demand') ||
    lower.includes('immediately')
  ) {
    sentiment = 'FRUSTRATED';
  }

  const isOutage =
    lower.includes('outage') ||
    lower.includes('downtime') ||
    lower.includes('sla') ||
    lower.includes('down') ||
    lower.includes('503') ||
    lower.includes('unavailable');

  const claimCategory = isOutage ? 'SLA_OUTAGE' : 'BILLING_DISPUTE';
  let confidenceScore = extractedService !== 'UNKNOWN' && isOutage ? 0.92 : 0.87;
  if (lower.length < 25 || lower.includes('not sure') || lower.includes('maybe')) {
    confidenceScore = 0.72;
  }

  return {
    claimCategory,
    extractedService,
    sentiment,
    confidenceScore,
    executionPlan: [
      '1. Query Account & TelemetryLog for service outage verification',
      '2. Compute deterministic 99.9% SLA credit entitlement (INR)',
      '3. Synthesize findings & draft customer reply',
      '4. Evaluate 7 deterministic escalation guardrails (cap: ₹10,000)',
      '5. Execute applyBillingCredit or pause at Human Approval Gate',
    ],
  };
}

export function deterministicSynthesis({ accountId, plan, telemetry, sla }) {
  const downtime = telemetry.totalDowntimeMinutes || 0;
  const creditFormatted = formatInrBackend(sla.calculatedCredit || 0);
  const breached = sla.slaBreached;

  const reasoningSummary = breached
    ? `Account ${accountId} (${telemetry.account.tier}) experienced ${downtime} minutes of verified downtime across [${telemetry.servicesChecked.join(', ')}], exceeding the ${sla.allowedDowntime}m (${sla.slaGuaranteePercent}% SLA) limit and entitling a ${sla.creditPercent}% credit (${creditFormatted}).`
    : `Telemetry check for ${accountId} across [${telemetry.servicesChecked.join(', ')}] recorded ${downtime} minutes of verified downtime (within ${sla.allowedDowntime}m allowance), yielding ₹0.00 deterministic SLA credit.`;

  const draftedCustomerReply = breached
    ? `Namaste ${telemetry.account.companyName} team, we verified ${downtime} minutes of service disruption on ${telemetry.servicesChecked.join(', ')}. Per your ${sla.slaGuaranteePercent}% SLA guarantee, your account qualifies for a ${creditFormatted} credit note (${sla.creditPercent}% of monthly fee). Our billing team is processing the adjustment now.`
    : `Namaste ${telemetry.account.companyName} team, we reviewed platform telemetry across ${telemetry.servicesChecked.join(', ')} and found ${downtime} minutes of verified downtime during the reported window, which remains within your ${sla.slaGuaranteePercent}% SLA threshold (${sla.allowedDowntime} min/month). A specialist is reviewing your request and will follow up shortly.`;

  return {
    reasoningSummary,
    confidenceScore: plan.confidenceScore,
    draftedCustomerReply,
  };
}

async function runWithModelFallback({ prompt, schema, fallbackFn, options = {} }) {
  const apiKey = options.apiKey ?? env.GEMINI_API_KEY;
  const client = options.client ?? (apiKey ? new GoogleGenAI({ apiKey }) : null);
  const models = options.models ?? GEMINI_MODEL_CHAIN;

  if (!client) {
    return {
      data: fallbackFn(),
      modelUsed: 'deterministic-fallback',
      fallbackTriggered: true,
      fallbackReason: 'GEMINI_API_KEY not configured in backend .env; using deterministic fallback.',
    };
  }

  let saw429 = false;
  let lastError = null;
  let usedFallback = false;
  const useCooldownCache = !options.client;
  const now = Date.now();

  for (let i = 0; i < models.length; i++) {
    const modelName = models[i];
    if (useCooldownCache && (modelCooldownUntil.get(modelName) || 0) > now) {
      usedFallback = true;
      lastError = new Error(`${modelName} temporarily bypassed after recent 429/503`);
      continue;
    }

    try {
      const response = await withTimeout(
        client.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            temperature: 0.1,
            responseMimeType: 'application/json',
            responseSchema: schema,
          },
        }),
        options.timeoutMs ?? MODEL_CALL_TIMEOUT_MS,
        modelName
      );
      const rawText = typeof response?.text === 'string' ? response.text : '';
      const parsed = JSON.parse(rawText);
      return {
        data: parsed,
        modelUsed: modelName,
        fallbackTriggered: usedFallback || i > 0,
        fallbackReason:
          usedFallback || i > 0
            ? `Primary model failed (${lastError?.message}); fell back to ${modelName}.`
            : '',
      };
    } catch (err) {
      lastError = err;
      usedFallback = true;
      if (isRateLimitError(err)) saw429 = true;
      const status = err?.status ?? err?.statusCode ?? err?.code;
      if (useCooldownCache && (isRateLimitError(err) || status === 503 || status === 504)) {
        modelCooldownUntil.set(modelName, Date.now() + MODEL_COOLDOWN_MS);
      }
    }
  }

  return {
    data: fallbackFn(),
    modelUsed: 'deterministic-fallback',
    fallbackTriggered: true,
    fallbackReason: saw429
      ? 'HTTP 429 quota/rate limit hit across Gemini models; executed deterministic fallback.'
      : `Gemini unavailable (${lastError?.message || 'error'}); executed deterministic fallback.`,
  };
}

export async function planTicketWithGemini(ticketInput, options = {}) {
  const prompt = [
    'You are AutoSLA Planning Agent for an Indian B2B SaaS platform (INR billing). Analyze the customer support refund/SLA claim and return JSON matching the schema.',
    'Rules:',
    '- extractedService: extract exact service name if mentioned (e.g. "API-Gateway", "Auth-Service"), otherwise return "UNKNOWN".',
    '- sentiment: "CHURN_LEGAL_THREAT" if threatening churn/cancellation/lawyers, "FRUSTRATED" if angry/urgent, else "CALM".',
    '- confidenceScore: 0.0 to 1.0.',
    '- executionPlan: ordered array of 4-5 concise steps.',
    '',
    `Account ID: ${ticketInput.accountId}`,
    `Requested Refund Type: ${ticketInput.requestedRefundType}`,
    `Claim Text: ${ticketInput.claimText}`,
  ].join('\n');

  const res = await runWithModelFallback({
    prompt,
    schema: planResponseSchema,
    fallbackFn: () => deterministicPlan(ticketInput),
    options,
  });

  return {
    claimCategory: res.data.claimCategory || 'SLA_OUTAGE',
    extractedService: String(res.data.extractedService || 'UNKNOWN').trim() || 'UNKNOWN',
    sentiment: ['CALM', 'FRUSTRATED', 'CHURN_LEGAL_THREAT'].includes(res.data.sentiment)
      ? res.data.sentiment
      : 'CALM',
    confidenceScore: Math.max(0, Math.min(1, Number(res.data.confidenceScore ?? 0.88))),
    executionPlan: Array.isArray(res.data.executionPlan) ? res.data.executionPlan : [],
    modelUsed: res.modelUsed,
    fallbackTriggered: res.fallbackTriggered,
    fallbackReason: res.fallbackReason,
  };
}

export async function synthesizeReplyWithGemini(context, options = {}) {
  const prompt = [
    'You are AutoSLA Synthesis Agent for an Indian B2B SaaS platform (all currency in INR / ₹). Given the verified telemetry observation and deterministic SLA calculation below, generate reasoningSummary, final confidenceScore (0.0-1.0), and a concise, polite draftedCustomerReply.',
    'Always format amounts in Indian Rupees (₹), e.g., ₹1,500.00. Do NOT alter the calculated rupee amounts.',
    '',
    `Account: ${context.accountId} (${context.telemetry.account.companyName}, Tier: ${context.telemetry.account.tier})`,
    `Claim Text: ${context.claimText}`,
    `Requested Refund Type: ${context.requestedRefundType}`,
    `Extracted Service: ${context.plan.extractedService}`,
    `Sentiment: ${context.plan.sentiment}`,
    `Verified Downtime Minutes: ${context.telemetry.totalDowntimeMinutes}`,
    `Allowed SLA Downtime Minutes: ${context.sla.allowedDowntime}`,
    `Calculated SLA Credit INR: ${formatInrBackend(context.sla.calculatedCredit)}`,
  ].join('\n');

  const res = await runWithModelFallback({
    prompt,
    schema: synthesisResponseSchema,
    fallbackFn: () => deterministicSynthesis(context),
    options,
  });

  const fallbackSync = deterministicSynthesis(context);
  return {
    reasoningSummary: String(res.data.reasoningSummary || '').trim() || fallbackSync.reasoningSummary,
    confidenceScore: Math.max(
      0,
      Math.min(1, Number(res.data.confidenceScore ?? context.plan.confidenceScore))
    ),
    draftedCustomerReply:
      String(res.data.draftedCustomerReply || '').trim() || fallbackSync.draftedCustomerReply,
    modelUsed: res.modelUsed,
    fallbackTriggered: res.fallbackTriggered,
    fallbackReason: res.fallbackReason,
  };
}
