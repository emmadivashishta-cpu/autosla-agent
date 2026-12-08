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
