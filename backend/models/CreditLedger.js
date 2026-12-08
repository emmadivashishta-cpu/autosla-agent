import mongoose from 'mongoose';

const creditLedgerSchema = new mongoose.Schema(
  {
    ledgerId: { type: String, required: true, unique: true, index: true },
    ticketId: { type: String, required: true, unique: true, index: true },
    workflowRef: { type: mongoose.Schema.Types.ObjectId, ref: 'TicketWorkflow', default: null },
    accountId: { type: String, required: true, index: true },
    incidentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'TelemetryLog' }],
    creditAmount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    refundType: {
      type: String,
      enum: ['ACCOUNT_CREDIT', 'BANK_REFUND'],
      default: 'ACCOUNT_CREDIT',
    },
    approvalMode: {
      type: String,
      enum: ['AUTO_APPROVED', 'APPROVED_BY_HUMAN'],
      required: true,
    },
    approvedBy: { type: String, required: true },
  },
  { timestamps: true }
);

export const CreditLedger = mongoose.model('CreditLedger', creditLedgerSchema);
