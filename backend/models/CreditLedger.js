import mongoose from 'mongoose';

const creditLedgerSchema = new mongoose.Schema({
  ledgerId: { type: String, required: true, unique: true, index: true },
  accountId: { type: String, required: true, index: true },
  ticketNumber: { type: String, required: true, unique: true, index: true },
  telemetryLogIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'TelemetryLog' }],
  amountInr: { type: Number, required: true, min: 0 },
  approvedBy: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

export const CreditLedger = mongoose.model('CreditLedger', creditLedgerSchema);
