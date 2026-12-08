import bcrypt from 'bcryptjs';
import { User } from './models/User.js';
import { Account } from './models/Account.js';
import { TelemetryLog } from './models/TelemetryLog.js';
import { TicketWorkflow } from './models/TicketWorkflow.js';
import { runWorkflowPipeline } from './agent/orchestrator.js';

export const SEED_CREDENTIALS = {
  admin: {
    name: 'Emmadi Vashishta',
    email: 'emmadivashishta@gmail.com',
    password: 'Vashi@AutoSLA2026',
    role: 'admin',
  },
  manager: {
    name: 'Rohan Deshmukh',
    email: 'manager@autosla.dev',
    password: 'Demo@AutoSLA2026',
    role: 'manager',
  },
  employee: {
    name: 'Ananya Sharma',
    email: 'employee@autosla.dev',
    password: 'Demo@AutoSLA2026',
    role: 'employee',
  },
};

/**
 * Ensures the primary Admin account (emmadivashishta@gmail.com) and demo accounts
 * exist with up-to-date bcryptjs password hashes even when old seed data exists.
 */
export async function ensureAuthSeedUsers() {
  await User.deleteMany({ email: 'admin@autosla.dev' });

  const entries = Object.values(SEED_CREDENTIALS);
  const upsertedUsers = {};

  for (const entry of entries) {
    const passwordHash = await bcrypt.hash(entry.password, 10);
    const doc = await User.findOneAndUpdate(
      { email: entry.email },
      {
        $set: {
          name: entry.name,
          email: entry.email,
          passwordHash,
          role: entry.role,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    upsertedUsers[entry.role] = doc;
  }

  return upsertedUsers;
}

export async function seedDatabase({ force = false } = {}) {
  const usersByRole = await ensureAuthSeedUsers();
  const existingAccounts = await Account.countDocuments();

  if (!force && existingAccounts > 0) {
    return {
      seeded: false,
      usersSynced: true,
      reason: 'Accounts already populated; auth seed users verified/updated',
    };
  }

  if (force) {
    await Promise.all([
      TicketWorkflow.deleteMany({}),
      TelemetryLog.deleteMany({}),
      Account.deleteMany({}),
    ]);
  }

  const employeeUser = usersByRole.employee;
  const managerUser = usersByRole.manager;

  await Account.insertMany([
    {
      accountId: 'ACC-101',
      companyName: 'BharatMart Retail Pvt. Ltd.',
      tier: 'STANDARD',
      currency: 'INR',
      monthlyFee: 15000,
      slaGuaranteePercent: 99.9,
      recentClaimsCount90d: 0,
      accountCreditBalance: 0,
    },
    {
      accountId: 'ACC-202',
      companyName: 'FinSetu Capital Technologies',
      tier: 'ENTERPRISE',
      currency: 'INR',
      monthlyFee: 160000,
      slaGuaranteePercent: 99.9,
      recentClaimsCount90d: 0,
      accountCreditBalance: 0,
    },
    {
      accountId: 'ACC-303',
      companyName: 'Vayu Commerce Solutions',
      tier: 'PRO',
      currency: 'INR',
      monthlyFee: 45000,
      slaGuaranteePercent: 99.9,
      recentClaimsCount90d: 2,
      accountCreditBalance: 0,
    },
  ]);

  const now = Date.now();
  await TelemetryLog.insertMany([
    {
      accountId: 'ACC-101',
      service: 'API-Gateway',
      incidentStart: new Date(now - 1000 * 60 * 60 * 14),
      incidentEnd: new Date(now - 1000 * 60 * 60 * 12.9),
      downtimeMinutes: 65,
      verifiedOutage: true,
      rootCause: 'API-Gateway edge TLS handshake timeout in ap-south-1 (Mumbai) — 65 min outage.',
    },
    {
      accountId: 'ACC-202',
      service: 'Auth-Service',
      incidentStart: new Date(now - 1000 * 60 * 60 * 8),
      incidentEnd: new Date(now - 1000 * 60 * 60 * 5.6),
      downtimeMinutes: 140,
      verifiedOutage: true,
      rootCause: 'Auth-Service Redis session cluster failover latency spike in ap-south-1 (Mumbai) — 140 min outage.',
    },
    {
      accountId: 'ACC-303',
      service: 'API-Gateway',
      incidentStart: new Date(now - 1000 * 60 * 60 * 4),
      incidentEnd: new Date(now - 1000 * 60 * 60 * 4),
      downtimeMinutes: 0,
      verifiedOutage: false,
      rootCause: 'All health checks green in ap-south-2 (Hyderabad) — 100% uptime; client-side DNS misconfiguration.',
    },
  ]);

  // Deterministic options during seed so boot is instant and preserves Gemini free-tier quota
  const seedOptions = { geminiOptions: { apiKey: '' } };

  // Completed sample workflow #1: AUTO_APPROVED (ACC-101 -> ₹1,500 credit)
  await runWorkflowPipeline(
    {
      ticketId: 'TKT-1001',
      submittedBy: employeeUser._id,
      accountId: 'ACC-101',
      claimText:
        'Our API-Gateway integration in Mumbai region was unreachable for roughly 65 minutes yesterday. Requesting an automated SLA credit note per our 99.9% guarantee.',
      requestedRefundType: 'ACCOUNT_CREDIT',
    },
    seedOptions
  );

  // Completed sample workflow #2: REJECTED by Manager (ACC-303 disputed claim)
  const disputedWf = await runWorkflowPipeline(
    {
      ticketId: 'TKT-1002',
      submittedBy: employeeUser._id,
      accountId: 'ACC-303',
      claimText:
        'We experienced an outage yesterday and demand a credit immediately for downtime.',
      requestedRefundType: 'ACCOUNT_CREDIT',
    },
    seedOptions
  );

  await TicketWorkflow.updateOne(
    { _id: disputedWf._id },
    {
      $set: {
        status: 'REJECTED',
        reviewedBy: managerUser._id,
        reviewNotes: 'Telemetry confirmed 0m downtime (100% uptime in ap-south-2); client DNS issue.',
      },
      $push: {
        agentTrace: {
          step: 7,
          phase: 'HUMAN_GATE',
          toolName: 'humanApprovalDecision',
          input: { decision: 'reject', reviewer: managerUser.email },
          output: {
            status: 'REJECTED',
            creditApplied: 0,
            reviewNotes: 'Telemetry confirmed 0m downtime (100% uptime in ap-south-2); client DNS issue.',
          },
          timestamp: new Date(),
        },
      },
    }
  );

  // Sample workflow #3: PENDING_APPROVAL (ACC-202 Enterprise ₹40,000 outage ready for Manager review)
  await runWorkflowPipeline(
    {
      ticketId: 'TKT-1003',
      submittedBy: employeeUser._id,
      accountId: 'ACC-202',
      claimText:
        'Our Auth-Service experienced a 140-minute outage in production today. Please issue our 25% Enterprise SLA credit.',
      requestedRefundType: 'ACCOUNT_CREDIT',
    },
    seedOptions
  );

  // Keep ACC-101 recentClaimsCount90d at 0 so live preset ACC-101 demonstrates AUTO_APPROVED cleanly
  await Account.updateOne({ accountId: 'ACC-101' }, { $set: { recentClaimsCount90d: 0 } });

  return { seeded: true, usersSynced: true };
}
