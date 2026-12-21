import { config } from '../config/env.js';
import { createDatabase } from './database.js';
import { seedDatabase } from './seed.js';
import { logger } from '../utils/logger.js';

const force = process.argv.includes('--reset');
const db = createDatabase(config.dbPath, { seed: false });
seedDatabase(db, force);
db.close();

logger.info('Database seed complete', { dbPath: config.dbPath, reset: force });
