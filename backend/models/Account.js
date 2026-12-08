import mongoose from 'mongoose';

const accountSchema = new mongoose.Schema(
  {
    accountId: { type: String, required: true, unique: true, trim: true, index: true },
    companyName: { type: String, required: true, trim: true },
    contactEmail: { type: String, trim: true, lowercase: true, default: '' },
    tier: {
      type: String,
      enum: ['STANDARD', 'PRO', 'ENTERPRISE'],
      required: true,
      default: 'STANDARD',
    },
    currency: { type: String, default: 'INR' },
    monthlyFee: { type: Number, required: true, min: 0 },
    slaGuaranteePercent: { type: Number, required: true, default: 99.9 },
    recentClaimsCount90d: { type: Number, required: true, default: 0, min: 0 },
    accountCreditBalance: { type: Number, required: true, default: 0, min: 0 },
  },
  { timestamps: true }
);

export const Account = mongoose.model('Account', accountSchema);
