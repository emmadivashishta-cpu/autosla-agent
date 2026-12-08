import { Router } from 'express';
import { Account } from '../models/Account.js';
import { TelemetryLog } from '../models/TelemetryLog.js';
import { TicketWorkflow } from '../models/TicketWorkflow.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { seedDatabase } from '../seed.js';

const router = Router();

router.use(requireAuth);

router.get('/accounts', async (req, res, next) => {
  try {
    const [accounts, telemetryLogs] = await Promise.all([
      Account.find({}).sort({ accountId: 1 }).lean(),
      TelemetryLog.find({}).sort({ incidentStart: -1 }).lean(),
    ]);
    res.json({ accounts, telemetryLogs });
  } catch (err) {
    next(err);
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

router.post('/seed', requireRole('admin'), async (req, res, next) => {
  try {
    const result = await seedDatabase({ force: true });
    res.json({ ok: true, result });
  } catch (err) {
    next(err);
  }
});

export default router;
