import { Router } from 'express';
import { z } from 'zod';
import { Account } from '../models/Account.js';
import { TelemetryLog } from '../models/TelemetryLog.js';
import { TicketWorkflow } from '../models/TicketWorkflow.js';
import { CreditLedger } from '../models/CreditLedger.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { seedDatabase } from '../seed.js';

const router = Router();

const createAccountSchema = z.object({
  accountId: z.string().trim().min(2).max(40),
  companyName: z.string().trim().min(2).max(120),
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
    const workflows = await TicketWorkflow.find(
      {},
      'status aiAssessment.calculatedCredit aiAssessment.confidenceScore aiAssessment.fallbackTriggered'
    ).lean();

    const totalProcessed = workflows.length;
    const autoApprovedCount = workflows.filter((w) => w.status === 'AUTO_APPROVED').length;
    const pendingApprovalCount = workflows.filter((w) => w.status === 'PENDING_APPROVAL').length;
    const approvedByHumanCount = workflows.filter((w) => w.status === 'APPROVED_BY_HUMAN').length;
    const rejectedCount = workflows.filter((w) => w.status === 'REJECTED').length;

    const totalCreditsIssued = Number(
      workflows
        .filter((w) => w.status === 'AUTO_APPROVED' || w.status === 'APPROVED_BY_HUMAN')
        .reduce((sum, w) => sum + (w.aiAssessment?.calculatedCredit || 0), 0)
        .toFixed(2)
    );

    const autoApprovedPercent = totalProcessed
      ? Math.round((autoApprovedCount / totalProcessed) * 100)
      : 0;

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

export default router;
