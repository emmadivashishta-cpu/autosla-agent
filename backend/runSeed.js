import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { seedDatabase } from './seed.js';

async function main() {
  try {
    await connectDB();
    const result = await seedDatabase({ force: true });
    console.log('[AutoSLA] Seed complete:', result);
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('[AutoSLA] Seed failed:', err);
    process.exit(1);
  }
}

main();
