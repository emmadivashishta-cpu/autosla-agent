import mongoose from 'mongoose';

const telemetryLogSchema = new mongoose.Schema(
  {
    accountId: { type: String, required: true, index: true },
    service: { type: String, required: true, trim: true, index: true },
    incidentStart: { type: Date, required: true },
    incidentEnd: { type: Date, required: true },
    downtimeMinutes: { type: Number, required: true, min: 0 },
    verifiedOutage: { type: Boolean, required: true, default: false },
    rootCause: { type: String, required: true, trim: true },
    settled: { type: Boolean, default: false, index: true },
    settledTicketId: { type: String, default: null },
    settledLedgerId: { type: String, default: null },
    settledAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const TelemetryLog = mongoose.model('TelemetryLog', telemetryLogSchema);
