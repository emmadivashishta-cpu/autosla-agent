import bcrypt from 'bcryptjs';
import { User } from './models/User.js';
import { Account } from './models/Account.js';
import { TelemetryLog } from './models/TelemetryLog.js';
import { TicketWorkflow } from './models/TicketWorkflow.js';
import { CreditLedger } from './models/CreditLedger.js';

export const ADMIN_ACCOUNT = {
  name: 'Emmadi Vashishta',
  email: 'emmadivashishta@gmail.com',
  password: 'Vashi@AutoSLA2026',
  role: 'admin',
};

/**
 * Ensures the primary Admin account (emmadivashishta@gmail.com) exists with a
 * valid bcryptjs password hash and removes legacy fake demo user personas.
 */
export async function ensureAuthSeedUsers() {
  await User.deleteMany({
    email: { $in: ['admin@autosla.dev', 'manager@autosla.dev', 'employee@autosla.dev'] },
  });

  const passwordHash = await bcrypt.hash(ADMIN_ACCOUNT.password, 10);
  const adminUser = await User.findOneAndUpdate(
    { email: ADMIN_ACCOUNT.email },
    {
      $set: {
        name: ADMIN_ACCOUNT.name,
        email: ADMIN_ACCOUNT.email,
        passwordHash,
        role: ADMIN_ACCOUNT.role,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  return { admin: adminUser };
}

export async function seedDatabase({ force = false } = {}) {
  await ensureAuthSeedUsers();
  // Drop legacy ticketId_1 index if present from earlier CreditLedger schema
  await CreditLedger.collection.dropIndex('ticketId_1').catch(() => {});

  if (force) {
    await Promise.all([
      CreditLedger.deleteMany({}),
      TicketWorkflow.deleteMany({}),
      TelemetryLog.updateMany(
        {},
        { $set: { settled: false, settledAt: null, creditedWorkflowId: null } }
      ),
      TelemetryLog.deleteMany({}),
      Account.deleteMany({}),
    ]);
    return { seeded: true, usersSynced: true, cleaned: true };
  }

  return {
    seeded: false,
    usersSynced: true,
    reason: 'Admin account verified; workspace uses real user-created data',
  };
}

/**
 * Upserts 3 realistic Indian B2B SaaS accounts and telemetry logs idempotently
 * for end-to-end Admin verification of all AutoSLA workflows.
 */
export async function seedSampleWorkspaceData() {
  const sampleAccounts = [
    {
      accountId: 'ACC-101',
      companyName: 'BharatMart Retail Pvt. Ltd.',
      contactEmail: 'ops@bharatmart.in',
      tier: 'STANDARD',
      currency: 'INR',
      monthlyFee: 15000,
      slaGuaranteePercent: 99.9,
      recentClaimsCount90d: 0,
      accountCreditBalance: 0,
    },
    {
      accountId: 'ACC-202',
      companyName: 'FinVault Payments India Ltd.',
      contactEmail: 'settlements@finvault.in',
      tier: 'ENTERPRISE',
      currency: 'INR',
      monthlyFee: 200000,
      slaGuaranteePercent: 99.95,
      recentClaimsCount90d: 1,
      accountCreditBalance: 0,
    },
    {
      accountId: 'ACC-303',
      companyName: 'Veloce Logistics Tech',
      contactEmail: 'support@velocelogistics.in',
      tier: 'PRO',
      currency: 'INR',
      monthlyFee: 45000,
      slaGuaranteePercent: 99.9,
      recentClaimsCount90d: 2,
      accountCreditBalance: 0,
    },
  ];

  for (const acc of sampleAccounts) {
    await Account.findOneAndUpdate(
      { accountId: acc.accountId },
      { $set: acc },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  const now = Date.now();
  const sampleTelemetry = [
    {
      accountId: 'ACC-101',
      service: 'API-Gateway',
      downtimeMinutes: 65,
      verifiedOutage: true,
      rootCause: 'ap-south-1 ingress gateway timeout spike (502/504)',
    },
    {
      accountId: 'ACC-202',
      service: 'Settlement-Engine',
      downtimeMinutes: 140,
      verifiedOutage: true,
      rootCause: 'ap-south-1 settlement queue stall during peak window',
    },
    {
      accountId: 'ACC-303',
      service: 'Dispatch-API',
      downtimeMinutes: 0,
      verifiedOutage: false,
      rootCause: 'ap-south-1 synthetic monitors nominal (0m logged downtime)',
    },
  ];

  for (const log of sampleTelemetry) {
    const durationMs = log.downtimeMinutes * 60 * 1000;
    await TelemetryLog.findOneAndUpdate(
      { accountId: log.accountId, service: log.service },
      {
        $set: {
          downtimeMinutes: log.downtimeMinutes,
          verifiedOutage: log.verifiedOutage,
          rootCause: log.rootCause,
        },
        $setOnInsert: {
          incidentStart: new Date(now - durationMs - 30 * 60 * 1000),
          incidentEnd: new Date(now - 30 * 60 * 1000),
          settled: false,
          settledAt: null,
          creditedWorkflowId: null,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  return {
    accountsUpserted: sampleAccounts.length,
    telemetryLogsUpserted: sampleTelemetry.length,
  };
}

/**
 * Wipes workflows and CreditLedger records while resetting settled flags on telemetry logs.
 */
export async function resetWorkspaceActivity() {
  await Promise.all([
    CreditLedger.deleteMany({}),
    TicketWorkflow.deleteMany({}),
    TelemetryLog.updateMany(
      {},
      { $set: { settled: false, settledAt: null, creditedWorkflowId: null } }
    ),
    Account.updateMany({}, { $set: { accountCreditBalance: 0 } }),
  ]);

  return { reset: true };
}
