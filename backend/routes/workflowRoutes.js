import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { TicketWorkflow } from '../models/TicketWorkflow.js';
import { Account } from '../models/Account.js';
import { TelemetryLog } from '../models/TelemetryLog.js';
import { CreditLedger } from '../models/CreditLedger.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { runWorkflowPipeline } from '../agent/orchestrator.js';
import { applyBillingCredit } from '../agent/tools.js';
import { computeGstCreditBreakdown } from '../agent/gstHelper.js';
import { dispatchWorkflowEmail } from '../services/emailService.js';

const router = Router();

const createWorkflowSchema = z.object({
  accountId: z.string().trim().min(2),
  customerEmail: z.string().trim().email('Invalid customer email address.').optional().or(z.literal('')).default(''),
  claimText: z.string().trim().min(10).max(4000),
  requestedRefundType: z.enum(['ACCOUNT_CREDIT', 'BANK_REFUND']).default('ACCOUNT_CREDIT'),
});

const resendEmailSchema = z.object({
  recipient: z.string().trim().email('Please enter a valid recipient email.').optional().or(z.literal('')).default(''),
});

const decisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reviewNotes: z.string().trim().max(1000).optional().default(''),
  editedCustomerReply: z.string().trim().max(4000).optional(),
  approvedCreditAmount: z.coerce.number().min(0).max(10000000).optional(),
  overrideReason: z.string().trim().max(500).optional().default(''),
});

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const { status, search } = req.query;
    const query = {};

    if (status && status !== 'ALL') {
      if (status === 'REJECTED_ALL') {
        query.status = 'REJECTED';
      } else if (status === 'APPROVED_ALL') {
        query.status = { $in: ['AUTO_APPROVED', 'APPROVED_BY_HUMAN'] };
      } else {
        query.status = String(status);
      }
    }

    if (search && String(search).trim()) {
      const pattern = new RegExp(escapeRegex(String(search).trim()), 'i');
      query.$or = [
        { ticketId: pattern },
        { accountId: pattern },
        { claimText: pattern },
        { 'aiAssessment.extractedService': pattern },
      ];
    }

    const workflows = await TicketWorkflow.find(query)
      .populate('submittedBy', 'name email role')
      .populate('reviewedBy', 'name email role')
      .sort({ createdAt: -1 })
      .lean();

    const accountIds = Array.from(new Set(workflows.map((w) => w.accountId)));
    const accounts = await Account.find({ accountId: { $in: accountIds } }).lean();
    const accountMap = Object.fromEntries(accounts.map((a) => [a.accountId, a]));

    const enriched = workflows.map((w) => ({
      ...w,
      account: accountMap[w.accountId] || null,
    }));

    res.json({ workflows: enriched });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid workflow ID format.' });
    }
    const workflow = await TicketWorkflow.findById(req.params.id)
      .populate('submittedBy', 'name email role')
      .populate('reviewedBy', 'name email role')
      .lean();

    if (!workflow) {
      return res.status(404).json({ error: 'Ticket workflow not found.' });
    }

    const [account, telemetryLogs, ledgerEntry] = await Promise.all([
      Account.findOne({ accountId: workflow.accountId }).lean(),
      TelemetryLog.find({ accountId: workflow.accountId }).sort({ incidentStart: -1 }).lean(),
      CreditLedger.findOne({ ticketNumber: workflow.ticketId }).lean(),
    ]);

    return res.json({ workflow, account, telemetryLogs, ledgerEntry });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = createWorkflowSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid workflow payload.', details: parsed.error.flatten() });
    }

    const account = await Account.findOne({ accountId: parsed.data.accountId }).lean();
    if (!account) {
      return res.status(404).json({ error: `Account '${parsed.data.accountId}' not found.` });
    }

    const workflow = await runWorkflowPipeline({
      submittedBy: req.user.id,
      accountId: parsed.data.accountId,
      customerEmail: parsed.data.customerEmail || account.contactEmail || '',
      claimText: parsed.data.claimText,
      requestedRefundType: parsed.data.requestedRefundType,
    });

    const populated = await TicketWorkflow.findById(workflow._id)
      .populate('submittedBy', 'name email role')
      .lean();

    return res.status(201).json({
      workflow: {
        ...populated,
        account,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/decision', requireRole('manager', 'admin'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid workflow ID format.' });
    }
    const parsed = decisionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid decision payload.', details: parsed.error.flatten() });
    }

    const workflow = await TicketWorkflow.findById(req.params.id);
    if (!workflow) {
      return res.status(404).json({ error: 'Ticket workflow not found.' });
    }

    if (workflow.status !== 'PENDING_APPROVAL') {
      return res.status(409).json({
        error: `Workflow '${workflow.ticketId}' is '${workflow.status}' and not pending human approval.`,
      });
    }

    const {
      decision,
      reviewNotes,
      editedCustomerReply,
      approvedCreditAmount,
      overrideReason,
    } = parsed.data;
    if (typeof editedCustomerReply === 'string' && editedCustomerReply.trim().length > 0) {
      workflow.aiAssessment.draftedCustomerReply = editedCustomerReply.trim();
    }

    if (decision === 'approve') {
      const calculatedDefault = Number(workflow.aiAssessment?.calculatedCredit || 0);
      const finalCreditAmount =
        typeof approvedCreditAmount === 'number' && !Number.isNaN(approvedCreditAmount)
          ? Number(approvedCreditAmount.toFixed(2))
          : calculatedDefault;
      const isOverride = finalCreditAmount !== calculatedDefault;

      const ledgerResult = await applyBillingCredit(
        workflow.accountId,
        workflow.ticketId,
        finalCreditAmount,
        {
          telemetryLogIds: workflow.linkedIncidentIds || [],
          approvedBy: req.user.email,
        }
      );

      workflow.status = 'APPROVED_BY_HUMAN';
      workflow.ledgerId = ledgerResult.ledgerId;
      workflow.approvedCreditAmount = finalCreditAmount;
      workflow.overrideReason = isOverride
        ? overrideReason || `Manager adjusted payout from ₹${calculatedDefault} to ₹${finalCreditAmount}.`
        : '';
      workflow.gstBreakdown = computeGstCreditBreakdown(finalCreditAmount);
      workflow.aiAssessment.decision = 'APPROVED_BY_HUMAN';
      workflow.reviewedBy = req.user.id;
      workflow.reviewNotes = reviewNotes || 'Approved by manager after human gate review.';
      workflow.agentTrace.push({
        step: workflow.agentTrace.length + 1,
        phase: 'HUMAN_GATE',
        toolName: 'applyBillingCredit',
        input: {
          decision: 'approve',
          reviewer: req.user.email,
          role: req.user.role,
          calculatedCredit: calculatedDefault,
          approvedCreditAmount: finalCreditAmount,
          overrideApplied: isOverride,
          overrideReason: workflow.overrideReason,
          reviewNotes: workflow.reviewNotes,
        },
        output: {
          status: 'APPROVED_BY_HUMAN',
          gstBreakdown: workflow.gstBreakdown,
          ...ledgerResult,
        },
        timestamp: new Date(),
      });
    } else {
      workflow.status = 'REJECTED';
      workflow.aiAssessment.decision = 'REJECTED';
      workflow.reviewedBy = req.user.id;
      workflow.reviewNotes = reviewNotes || 'Rejected by manager: claim does not qualify under SLA policy.';
      workflow.agentTrace.push({
        step: workflow.agentTrace.length + 1,
        phase: 'HUMAN_GATE',
        toolName: 'humanApprovalDecision',
        input: {
          decision: 'reject',
          reviewer: req.user.email,
          role: req.user.role,
          reviewNotes: workflow.reviewNotes,
        },
        output: {
          status: 'REJECTED',
          creditApplied: 0,
        },
        timestamp: new Date(),
      });
    }

    const accountDoc = await Account.findOne({ accountId: workflow.accountId }).lean();
    workflow.emailDelivery = await dispatchWorkflowEmail({
      workflow: workflow.toObject(),
      account: accountDoc,
    });

    await workflow.save();

    const updated = await TicketWorkflow.findById(workflow._id)
      .populate('submittedBy', 'name email role')
      .populate('reviewedBy', 'name email role')
      .lean();

    return res.json({ workflow: { ...updated, account: accountDoc } });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/resend-email', requireRole('manager', 'admin'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid workflow ID format.' });
    }
    const parsed = resendEmailSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid recipient email.' });
    }

    const workflow = await TicketWorkflow.findById(req.params.id);
    if (!workflow) {
      return res.status(404).json({ error: 'Ticket workflow not found.' });
    }

    const accountDoc = await Account.findOne({ accountId: workflow.accountId }).lean();
    workflow.emailDelivery = await dispatchWorkflowEmail({
      workflow: workflow.toObject(),
      account: accountDoc,
      recipientOverride: parsed.data.recipient,
    });
    await workflow.save();

    const updated = await TicketWorkflow.findById(workflow._id)
      .populate('submittedBy', 'name email role')
      .populate('reviewedBy', 'name email role')
      .lean();

    return res.json({ workflow: { ...updated, account: accountDoc } });
  } catch (err) {
    return next(err);
  }
});

export default router;
