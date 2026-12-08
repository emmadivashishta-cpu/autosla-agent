import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateSlaCredit, evaluatePolicyGate } from '../agent/tools.js';
import { computeGstCreditBreakdown } from '../agent/gstHelper.js';
import { dispatchWorkflowEmail } from '../services/emailService.js';
import { planTicketWithGemini, synthesizeReplyWithGemini, deterministicPlan } from '../agent/geminiService.js';
import { signUserToken, requireAuth, requireRole } from '../middleware/auth.js';
import { STRICT_EMAIL_REGEX } from '../models/User.js';
import { loginSchema, registerSchema } from '../routes/authRoutes.js';

test('calculateSlaCredit: 99.9% SLA allows 43.2m; <= 43.2m returns ₹0', () => {
  const res = calculateSlaCredit(15000, 99.9, 43.2);
  assert.equal(res.currency, 'INR');
  assert.equal(res.allowedDowntime, 43.2);
  assert.equal(res.slaBreached, false);
  assert.equal(res.creditPercent, 0);
  assert.equal(res.calculatedCredit, 0);
});

test('calculateSlaCredit: ACC-101 65m (<120m) on ₹15,000 yields 10% (₹1,500)', () => {
  const res = calculateSlaCredit(15000, 99.9, 65);
  assert.equal(res.slaBreached, true);
  assert.equal(res.creditPercent, 10);
  assert.equal(res.calculatedCredit, 1500);
});

test('calculateSlaCredit: ACC-202 140m (>=120m) on ₹1,60,000 yields 25% (₹40,000)', () => {
  const res = calculateSlaCredit(160000, 99.9, 140);
  assert.equal(res.slaBreached, true);
  assert.equal(res.creditPercent, 25);
  assert.equal(res.calculatedCredit, 40000);
});

test('evaluatePolicyGate: ACC-101 clears all 6 rules (AUTO_APPROVED)', () => {
  const gate = evaluatePolicyGate({
    account: { tier: 'STANDARD', recentClaimsCount90d: 0 },
    sla: { slaBreached: true, downtimeMinutes: 65, allowedDowntime: 43.2, calculatedCredit: 1500 },
    plan: { claimCategory: 'SLA_OUTAGE', sentiment: 'CALM' },
    confidenceScore: 0.92,
    requestedRefundType: 'ACCOUNT_CREDIT',
    claimText: 'API-Gateway outage for 65 minutes',
  });
  assert.equal(gate.escalate, false);
  assert.equal(gate.escalationReasons.length, 0);
});

test('evaluatePolicyGate: triggers all 6 escalation rules cleanly (₹10,000 cap)', () => {
  const gate = evaluatePolicyGate({
    account: { tier: 'ENTERPRISE', recentClaimsCount90d: 2 },
    sla: { slaBreached: false, downtimeMinutes: 0, allowedDowntime: 43.2, calculatedCredit: 15000 },
    plan: { claimCategory: 'SLA_OUTAGE', sentiment: 'CHURN_LEGAL_THREAT' },
    confidenceScore: 0.72,
    requestedRefundType: 'BANK_REFUND',
    claimText: 'Outage yesterday, we demand a bank refund or legal action.',
  });
  assert.equal(gate.escalate, true);
  assert.equal(gate.checks.noVerifiedBreachForClaim, true);
  assert.equal(gate.checks.highValueCredit, true);
  assert.equal(gate.checks.bankRefundRequested, true);
  assert.equal(gate.checks.enterpriseOrChurnRisk, true);
  assert.equal(gate.checks.lowConfidence, true);
  assert.equal(gate.checks.repeatClaimant, true);
  assert.equal(gate.escalationReasons.length, 6);
});

test('planTicketWithGemini: falls back from gemini-3.1-flash-lite to gemini-3.5-flash-lite on HTTP 429', async () => {
  const mockClient = {
    models: {
      async generateContent({ model }) {
        if (model === 'gemini-3.1-flash-lite') {
          const err = new Error('429 RESOURCE_EXHAUSTED');
          err.status = 429;
          throw err;
        }
        return {
          text: JSON.stringify({
            claimCategory: 'SLA_OUTAGE',
            extractedService: 'API-Gateway',
            sentiment: 'CALM',
            confidenceScore: 0.93,
            executionPlan: ['Query telemetry', 'Calculate SLA'],
          }),
        };
      },
    },
  };

  const res = await planTicketWithGemini(
    {
      accountId: 'ACC-101',
      requestedRefundType: 'ACCOUNT_CREDIT',
      claimText: 'API-Gateway down 65 minutes.',
    },
    { apiKey: 'test-key', client: mockClient }
  );

  assert.equal(res.modelUsed, 'gemini-3.5-flash-lite');
  assert.equal(res.fallbackTriggered, true);
  assert.equal(res.extractedService, 'API-Gateway');
});

test('synthesizeReplyWithGemini: uses deterministic fallback when all Gemini models hit HTTP 429', async () => {
  const mockClient = {
    models: {
      async generateContent() {
        const err = new Error('429 Quota Exceeded');
        err.status = 429;
        throw err;
      },
    },
  };

  const res = await synthesizeReplyWithGemini(
    {
      accountId: 'ACC-101',
      claimText: 'API-Gateway down 65m',
      requestedRefundType: 'ACCOUNT_CREDIT',
      plan: { extractedService: 'API-Gateway', sentiment: 'CALM', confidenceScore: 0.92 },
      telemetry: {
        account: { companyName: 'BharatMart Retail Pvt. Ltd.', tier: 'STANDARD' },
        servicesChecked: ['API-Gateway'],
        totalDowntimeMinutes: 65,
      },
      sla: {
        slaBreached: true,
        allowedDowntime: 43.2,
        slaGuaranteePercent: 99.9,
        creditPercent: 10,
        calculatedCredit: 1500,
      },
    },
    { apiKey: 'test-key', client: mockClient }
  );

  assert.equal(res.modelUsed, 'deterministic-fallback');
  assert.equal(res.fallbackTriggered, true);
  assert.match(res.fallbackReason, /429/);
  assert.match(res.draftedCustomerReply, /₹1,500\.00/);
});

test('JWT RBAC middleware blocks unauthenticated and employee decision requests', () => {
  const employeeToken = signUserToken({
    _id: 'u1',
    email: 'employee@autosla.dev',
    name: 'Ananya Sharma',
    role: 'employee',
  });
  const managerToken = signUserToken({
    _id: 'u2',
    email: 'manager@autosla.dev',
    name: 'Rohan Deshmukh',
    role: 'manager',
  });

  function mockRes() {
    return {
      statusCode: 200,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };
  }

  const resUnauth = mockRes();
  requireAuth({ headers: {} }, resUnauth, () => {
    throw new Error('Should not pass');
  });
  assert.equal(resUnauth.statusCode, 401);

  const reqEmp = { headers: { authorization: `Bearer ${employeeToken}` } };
  requireAuth(reqEmp, mockRes(), () => {});
  const resForbidden = mockRes();
  requireRole('manager', 'admin')(reqEmp, resForbidden, () => {
    throw new Error('Employee must not pass manager/admin role gate');
  });
  assert.equal(resForbidden.statusCode, 403);

  const reqMgr = { headers: { authorization: `Bearer ${managerToken}` } };
  requireAuth(reqMgr, mockRes(), () => {});
  let passed = false;
  requireRole('manager', 'admin')(reqMgr, mockRes(), () => {
    passed = true;
  });
  assert.equal(passed, true);
});

test('Auth validation enforces strict email format and password rules', () => {
  assert.equal(STRICT_EMAIL_REGEX.test('emmadivashishta@gmail.com'), true);
  assert.equal(STRICT_EMAIL_REGEX.test('invalid-email'), false);
  assert.equal(STRICT_EMAIL_REGEX.test('user@domain'), false);

  assert.equal(
    loginSchema.safeParse({ email: 'emmadivashishta@gmail.com', password: 'Vashi@AutoSLA2026' }).success,
    true
  );
  assert.equal(
    loginSchema.safeParse({ email: 'not-an-email', password: 'Vashi@AutoSLA2026' }).success,
    false
  );
  assert.equal(
    loginSchema.safeParse({ email: 'emmadivashishta@gmail.com', password: '' }).success,
    false
  );

  assert.equal(
    registerSchema.safeParse({
      name: 'New User',
      email: 'newuser@autosla.dev',
      password: 'Password@123',
    }).success,
    true
  );
  assert.equal(
    registerSchema.safeParse({
      name: 'New User',
      email: 'newuser@autosla.dev',
      password: 'short',
    }).success,
    false
  );
});

test('evaluatePolicyGate: blocks duplicate incident claims (DUPLICATE_INCIDENT_CLAIM)', () => {
  const gate = evaluatePolicyGate({
    account: { tier: 'STANDARD', recentClaimsCount90d: 1 },
    sla: { slaBreached: false, downtimeMinutes: 0, allowedDowntime: 43.2, calculatedCredit: 0 },
    plan: { claimCategory: 'SLA_OUTAGE', sentiment: 'CALM' },
    confidenceScore: 0.92,
    requestedRefundType: 'ACCOUNT_CREDIT',
    claimText: 'Our API-Gateway was down earlier, requesting credit again.',
    telemetry: {
      unsettledDowntimeMinutes: 0,
      alreadySettledIncidents: [
        {
          _id: 'inc1',
          service: 'API-Gateway',
          downtimeMinutes: 65,
          settled: true,
          creditedWorkflowId: 'TKT-1001',
        },
      ],
      duplicateIncidentRefs: ['TKT-1001'],
    },
  });

  assert.equal(gate.escalate, true);
  assert.equal(gate.checks.duplicateIncidentClaim, true);
  assert.equal(gate.checks.noVerifiedBreachForClaim, false);
  assert.ok(
    gate.escalationReasons.some(
      (r) => r.includes('DUPLICATE_INCIDENT_CLAIM') && r.includes('TKT-1001')
    )
  );
});

test('computeGstCreditBreakdown: computes inclusive 18% GST with exact paisa split & handles zero', () => {
  const zero = computeGstCreditBreakdown(0);
  assert.equal(zero.sacCode, '998314');
  assert.equal(zero.taxableBaseInr, 0);
  assert.equal(zero.cgst9PercentInr, 0);
  assert.equal(zero.sgst9PercentInr, 0);
  assert.equal(zero.totalGst18PercentInr, 0);
  assert.equal(zero.totalCreditInr, 0);

  const exact = computeGstCreditBreakdown(1180);
  assert.equal(exact.sacCode, '998314');
  assert.equal(exact.taxableBaseInr, 1000);
  assert.equal(exact.cgst9PercentInr, 90);
  assert.equal(exact.sgst9PercentInr, 90);
  assert.equal(exact.totalGst18PercentInr, 180);
  assert.equal(exact.totalCreditInr, 1180);

  const odd = computeGstCreditBreakdown(10000);
  assert.equal(odd.sacCode, '998314');
  assert.equal(
    Number((odd.taxableBaseInr + odd.cgst9PercentInr + odd.sgst9PercentInr).toFixed(2)),
    10000
  );
  assert.equal(
    Number((odd.cgst9PercentInr + odd.sgst9PercentInr).toFixed(2)),
    odd.totalGst18PercentInr
  );
});

test('requireRole(admin): allows admin and blocks manager/employee with 403', () => {
  const adminOnly = requireRole('admin');
  const makeRes = () => ({
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  });

  let nextCalled = false;
  adminOnly({ user: { role: 'admin' } }, makeRes(), () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);

  for (const role of ['manager', 'employee']) {
    let blockedNext = false;
    const res = makeRes();
    adminOnly({ user: { role } }, res, () => {
      blockedNext = true;
    });
    assert.equal(blockedNext, false);
    assert.equal(res.statusCode, 403);
  }
});

test('deterministicPlan: extracts Settlement-Engine, Dispatch-API, and hyphenated services accurately', () => {
  assert.equal(
    deterministicPlan({ claimText: 'Our Settlement-Engine stalled for 140 minutes.' }).extractedService,
    'Settlement-Engine'
  );
  assert.equal(
    deterministicPlan({ claimText: 'Dispatch-API had zero downtime reports.' }).extractedService,
    'Dispatch-API'
  );
  assert.equal(
    deterministicPlan({ claimText: 'Custom Ledger-Worker experienced elevated latency.' }).extractedService,
    'Ledger-Worker'
  );
});

test('requireRole(manager, admin): allows manager/admin and rejects employee with 403 for /decision', () => {
  const decisionGate = requireRole('manager', 'admin');
  const makeRes = () => ({
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  });

  let empPassed = false;
  const empRes = makeRes();
  decisionGate({ user: { role: 'employee' } }, empRes, () => {
    empPassed = true;
  });
  assert.equal(empPassed, false);
  assert.equal(empRes.statusCode, 403);

  for (const role of ['manager', 'admin']) {
    let passed = false;
    decisionGate({ user: { role } }, makeRes(), () => {
      passed = true;
    });
    assert.equal(passed, true);
  }
});

test('dispatchWorkflowEmail: real nodemailer Ethereal dispatch returns SENT with valid messageId', async () => {
  const escalationResult = await dispatchWorkflowEmail({
    workflow: {
      ticketId: 'TKT-TEST-901',
      accountId: 'ACC-202',
      status: 'PENDING_APPROVAL',
      claimText: 'Settlement-Engine had 140 minutes of outage.',
      aiAssessment: {
        extractedService: 'Settlement-Engine',
        calculatedCredit: 50000,
        escalationReasons: ['ENTERPRISE tier account', 'Calculated credit exceeds ₹10,000 cap'],
      },
    },
    account: {
      accountId: 'ACC-202',
      companyName: 'FinVault Payments India Ltd.',
      tier: 'ENTERPRISE',
    },
  });

  assert.equal(escalationResult.status, 'SENT', escalationResult.error);
  assert.equal(escalationResult.kind, 'MANAGER_ESCALATION_ALERT');
  assert.equal(escalationResult.recipient, 'emmadivashishta@gmail.com');
  assert.ok(escalationResult.messageId && escalationResult.messageId.length > 0);
  assert.ok(escalationResult.previewUrl.startsWith('https://'));

  const customerResult = await dispatchWorkflowEmail({
    workflow: {
      ticketId: 'TKT-TEST-902',
      accountId: 'ACC-101',
      customerEmail: 'ops@bharatmart.in',
      status: 'AUTO_APPROVED',
      ledgerId: 'LDG-2026-10199',
      approvedCreditAmount: 1500,
      gstBreakdown: computeGstCreditBreakdown(1500),
      aiAssessment: {
        extractedService: 'API-Gateway',
        calculatedCredit: 1500,
        draftedCustomerReply: 'Namaste BharatMart team, your ₹1,500.00 SLA credit is approved.',
      },
    },
    account: {
      accountId: 'ACC-101',
      companyName: 'BharatMart Retail Pvt. Ltd.',
      contactEmail: 'ops@bharatmart.in',
      tier: 'STANDARD',
    },
  });

  assert.equal(customerResult.status, 'SENT', customerResult.error);
  assert.equal(customerResult.kind, 'CUSTOMER_RESOLUTION');
  assert.equal(customerResult.recipient, 'ops@bharatmart.in');
  assert.ok(customerResult.messageId && customerResult.messageId.length > 0);
});
