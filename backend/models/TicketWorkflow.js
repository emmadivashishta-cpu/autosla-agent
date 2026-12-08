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
    claimText: { type: String, required: true, trim: true },
    requestedRefundType: {
      type: String,
      enum: ['ACCOUNT_CREDIT', 'BANK_REFUND'],
      required: true,
      default: 'ACCOUNT_CREDIT',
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
      duplicateIncidentDetected: { type: Boolean, default: false },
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
    ledgerId: { type: String, default: null },
    linkedIncidentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'TelemetryLog' }],
    alreadySettledIncidentRefs: [
      {
        incidentId: { type: String },
        service: { type: String },
        downtimeMinutes: { type: Number },
        settledTicketId: { type: String },
        settledLedgerId: { type: String },
        _id: false,
      },
    ],
    agentTrace: [traceStepSchema],
  },
  { timestamps: true }
);

export const TicketWorkflow = mongoose.model('TicketWorkflow', ticketWorkflowSchema);
