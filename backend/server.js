import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { seedDatabase } from './seed.js';
import { createApp } from './app.js';

async function startServer() {
  try {
    await connectDB();
    const seedResult = await seedDatabase({ force: false });
    if (seedResult.seeded) {
      console.log('[AutoSLA] Auto-seeded demo accounts (ACC-101, ACC-202, ACC-303) & auth users.');
    } else if (seedResult.usersSynced) {
      console.log('[AutoSLA] Verified/synced auth seed users (emmadivashishta@gmail.com, manager, employee).');
    }

    const app = createApp();
    app.listen(env.PORT, () => {
      console.log(`[AutoSLA] Backend API listening on http://localhost:${env.PORT}`);
    });
  } catch (err) {
    console.error('[AutoSLA] Failed to start server:', err.message);
    process.exit(1);
  }
}

startServer();
