import { Router } from 'express';
import { z } from 'zod';
import { Account } from '../models/Account.js';
import { TelemetryLog } from '../models/TelemetryLog.js';
import { TicketWorkflow } from '../models/TicketWorkflow.js';
import { CreditLedger } from '../models/CreditLedger.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  seedDatabase,
  seedSampleWorkspaceData,
  resetWorkspaceActivity,
} from '../seed.js';

const router = Router();

const createAccountSchema = z.object({
  accountId: z.string().trim().min(2).max(40),
  companyName: z.string().trim().min(2).max(120),
  contactEmail: z.string().trim().email().optional().or(z.literal('')).default(''),
  tier: z.enum(['STANDARD', 'PRO', 'ENTERPRISE']).default('STANDARD'),
  monthlyFee: z.coerce.number().min(0).max(100000000),
  slaGuaranteePercent: z.coerce.number().min(90).max(99.99).default(99.9),
});

const createTelemetrySchema = z.object({
  accountId: z.string().trim().min(2),
  service: z.string().trim().min(2).max(80),
  downtimeMinutes: z.coerce.number().min(0).max(43200),
  verifiedOutage: z.boolean().default(true),
  rootCause: z.string().trim().min(3).max(500),
});

router.use(requireAuth);

router.get('/accounts', async (req, res, next) => {
  try {
    const [accounts, telemetryLogs] = await Promise.all([
      Account.find({}).sort({ createdAt: -1, accountId: 1 }).lean(),
      TelemetryLog.find({}).sort({ incidentStart: -1 }).lean(),
    ]);
    res.json({ accounts, telemetryLogs });
  } catch (err) {
    next(err);
  }
});

router.post('/accounts', async (req, res, next) => {
  try {
    const parsed = createAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid account details.',
      });
    }

    const existing = await Account.findOne({ accountId: parsed.data.accountId }).lean();
    if (existing) {
      return res.status(409).json({ error: `Account ID '${parsed.data.accountId}' already exists.` });
    }

    const account = await Account.create({
      ...parsed.data,
      currency: 'INR',
      recentClaimsCount90d: 0,
      accountCreditBalance: 0,
    });

    return res.status(201).json({ account: account.toObject() });
  } catch (err) {
    return next(err);
  }
});

router.post('/telemetry', async (req, res, next) => {
  try {
    const parsed = createTelemetrySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid telemetry incident details.',
      });
    }

    const accountExists = await Account.exists({ accountId: parsed.data.accountId });
    if (!accountExists) {
      return res.status(404).json({ error: `Account '${parsed.data.accountId}' not found.` });
    }

    const now = Date.now();
    const durationMs = parsed.data.downtimeMinutes * 60 * 1000;
    const log = await TelemetryLog.create({
      accountId: parsed.data.accountId,
      service: parsed.data.service,
      incidentStart: new Date(now - durationMs),
      incidentEnd: new Date(now),
      downtimeMinutes: parsed.data.downtimeMinutes,
      verifiedOutage: parsed.data.verifiedOutage && parsed.data.downtimeMinutes > 0,
      rootCause: parsed.data.rootCause,
    });

    return res.status(201).json({ telemetryLog: log.toObject() });
  } catch (err) {
    return next(err);
  }
});

router.get('/metrics', async (req, res, next) => {
  try {
    const [workflows, accounts, telemetryLogs] = await Promise.all([
      TicketWorkflow.find(
        {},
        'accountId status approvedCreditAmount aiAssessment agentTrace'
      ).lean(),
      Account.find({}, 'accountId tier').lean(),
      TelemetryLog.find({}, 'service downtimeMinutes verifiedOutage settled').lean(),
    ]);

    const tierMap = Object.fromEntries(accounts.map((a) => [a.accountId, a.tier]));

    const totalProcessed = workflows.length;
    const autoApprovedCount = workflows.filter((w) => w.status === 'AUTO_APPROVED').length;
    const pendingApprovalCount = workflows.filter((w) => w.status === 'PENDING_APPROVAL').length;
    const approvedByHumanCount = workflows.filter((w) => w.status === 'APPROVED_BY_HUMAN').length;
    const rejectedCount = workflows.filter((w) => w.status === 'REJECTED').length;

    const totalCreditsIssued = Number(
      workflows
        .filter((w) => w.status === 'AUTO_APPROVED' || w.status === 'APPROVED_BY_HUMAN')
        .reduce(
          (sum, w) => sum + (w.approvedCreditAmount ?? w.aiAssessment?.calculatedCredit ?? 0),
          0
        )
        .toFixed(2)
    );

    const autoApprovedPercent = totalProcessed
      ? Math.round((autoApprovedCount / totalProcessed) * 100)
      : 0;

    // Escalation guardrail trigger breakdown
    const guardrailTriggers = {
      duplicateIncidentClaim: 0,
      noVerifiedBreachForClaim: 0,
      highValueCredit: 0,
      bankRefundRequested: 0,
      enterpriseOrChurnRisk: 0,
      lowConfidence: 0,
      repeatClaimant: 0,
    };

    const byTier = {
      STANDARD: { count: 0, creditsInr: 0 },
      PRO: { count: 0, creditsInr: 0 },
      ENTERPRISE: { count: 0, creditsInr: 0 },
    };

    for (const wf of workflows) {
      const policyStep = (wf.agentTrace || []).find((s) => s.toolName === 'evaluatePolicyGate');
      const checks = policyStep?.output?.checks || {};
      for (const key of Object.keys(guardrailTriggers)) {
        if (checks[key]) guardrailTriggers[key] += 1;
      }

      const tier = tierMap[wf.accountId] || 'STANDARD';
      if (byTier[tier]) {
        byTier[tier].count += 1;
        if (wf.status === 'AUTO_APPROVED' || wf.status === 'APPROVED_BY_HUMAN') {
          byTier[tier].creditsInr = Number(
            (
              byTier[tier].creditsInr +
              (wf.approvedCreditAmount ?? wf.aiAssessment?.calculatedCredit ?? 0)
            ).toFixed(2)
          );
        }
      }
    }

    const serviceStatsMap = {};
    for (const log of telemetryLogs) {
      const svc = log.service || 'Unknown';
      if (!serviceStatsMap[svc]) {
        serviceStatsMap[svc] = { service: svc, incidents: 0, downtimeMinutes: 0, settledCount: 0 };
      }
      serviceStatsMap[svc].incidents += 1;
      serviceStatsMap[svc].downtimeMinutes += log.downtimeMinutes || 0;
      if (log.settled) serviceStatsMap[svc].settledCount += 1;
    }

    res.json({
      metrics: {
        totalProcessed,
        autoApprovedCount,
        autoApprovedPercent,
        pendingApprovalCount,
        approvedByHumanCount,
        rejectedCount,
        totalCreditsIssued,
      },
      analytics: {
        guardrailTriggers,
        byTier,
        byService: Object.values(serviceStatsMap).sort((a, b) => b.downtimeMinutes - a.downtimeMinutes),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/ledger', async (req, res, next) => {
  try {
    const ledgerEntries = await CreditLedger.find({}).sort({ createdAt: -1 }).lean();
    res.json({ ledgerEntries });
  } catch (err) {
    next(err);
  }
});

router.post('/seed', requireRole('admin'), async (req, res, next) => {
  try {
    const result = await seedDatabase({ force: true });
    res.json({ ok: true, result });
  } catch (err) {
    next(err);
  }
});

router.post('/seed/sample-data', requireRole('admin'), async (req, res, next) => {
  try {
    const result = await seedSampleWorkspaceData();
    res.json({ ok: true, result });
  } catch (err) {
    next(err);
  }
});

router.post('/seed/reset', requireRole('admin'), async (req, res, next) => {
  try {
    const result = await resetWorkspaceActivity();
    res.json({ ok: true, result });
  } catch (err) {
    next(err);
  }
});

export default router;
