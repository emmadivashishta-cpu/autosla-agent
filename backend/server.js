import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { seedDatabase } from './seed.js';
import { createApp } from './app.js';

async function startServer() {
  try {
    await connectDB();
    const seedResult = await seedDatabase({ force: false });
    if (seedResult.usersSynced) {
      console.log('[AutoSLA] Verified primary Admin account (emmadivashishta@gmail.com).');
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
