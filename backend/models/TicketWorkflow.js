import mongoose from 'mongoose';

const traceStepSchema = new mongoose.Schema(
  {
    step: { type: Number, required: true },
    phase: {
      type: String,
      enum: ['PLAN', 'TOOL_CALL', 'OBSERVATION', 'POLICY_CHECK', 'HUMAN_GATE'],
      required: true,
    },
    toolName: { type: String, required: true },
    input: { type: mongoose.Schema.Types.Mixed },
    output: { type: mongoose.Schema.Types.Mixed },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const ticketWorkflowSchema = new mongoose.Schema(
  {
    ticketId: { type: String, required: true, unique: true, index: true },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    accountId: { type: String, required: true, index: true },
    customerEmail: { type: String, trim: true, lowercase: true, default: '' },
    claimText: { type: String, required: true, trim: true },
    requestedRefundType: {
      type: String,
      enum: ['ACCOUNT_CREDIT', 'BANK_REFUND'],
      required: true,
      default: 'ACCOUNT_CREDIT',
    },
    emailDelivery: {
      status: { type: String, enum: ['PENDING', 'SENT', 'FAILED'], default: 'PENDING' },
      kind: { type: String, default: '' },
      recipient: { type: String, default: '' },
      subject: { type: String, default: '' },
      transport: { type: String, default: '' },
      messageId: { type: String, default: '' },
      previewUrl: { type: String, default: '' },
      sentAt: { type: Date, default: null },
      error: { type: String, default: '' },
    },
    aiAssessment: {
      claimCategory: { type: String, default: 'SLA_OUTAGE' },
      extractedService: { type: String, default: 'UNKNOWN' },
      sentiment: {
        type: String,
        enum: ['CALM', 'FRUSTRATED', 'CHURN_LEGAL_THREAT'],
        default: 'CALM',
      },
      confidenceScore: { type: Number, min: 0, max: 1, default: 0.85 },
      calculatedCredit: { type: Number, min: 0, default: 0 },
      decision: { type: String, default: 'PENDING_APPROVAL' },
      escalationReasons: [{ type: String }],
      reasoningSummary: { type: String, default: '' },
      draftedCustomerReply: { type: String, default: '' },
      modelUsed: { type: String, default: 'gemini-3.1-flash-lite' },
      fallbackTriggered: { type: Boolean, default: false },
      duplicateIncidentClaim: { type: Boolean, default: false },
    },
    status: {
      type: String,
      enum: [
        'PLANNING',
        'EXECUTING',
        'AUTO_APPROVED',
        'PENDING_APPROVAL',
        'APPROVED_BY_HUMAN',
        'REJECTED',
      ],
      default: 'PLANNING',
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewNotes: { type: String, default: '' },
    approvedCreditAmount: { type: Number, default: null },
    overrideReason: { type: String, default: '' },
    gstBreakdown: {
      sacCode: { type: String, default: '998314' },
      taxableBaseInr: { type: Number, default: 0 },
      cgst9PercentInr: { type: Number, default: 0 },
      sgst9PercentInr: { type: Number, default: 0 },
      totalGst18PercentInr: { type: Number, default: 0 },
      totalCreditInr: { type: Number, default: 0 },
    },
    ledgerId: { type: String, default: null },
    linkedIncidentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'TelemetryLog' }],
    duplicateIncidentRefs: { type: [String], default: [] },
    agentTrace: [traceStepSchema],
  },
  { timestamps: true }
);

export const TicketWorkflow = mongoose.model('TicketWorkflow', ticketWorkflowSchema);
