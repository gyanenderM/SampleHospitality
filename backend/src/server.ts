import { createApp } from './app.js';
import { config } from './config/env.js';
import { createDatabase } from './db/database.js';
import { logger } from './utils/logger.js';

const db = createDatabase(config.dbPath, { seed: true });
const app = createApp(db, {
  enableStatic: config.isProduction,
  enableRateLimit: config.nodeEnv !== 'test',
});

const server = app.listen(config.port, config.host, () => {
  logger.info('HavenStay API server listening', {
    url: `http://${config.host}:${config.port}`,
    env: config.nodeEnv,
    dbPath: config.dbPath,
  });
});

function shutdown(signal: string): void {
  logger.info('Shutdown signal received', { signal });
  server.close(() => {
    try {
      db.close();
      logger.info('Database closed cleanly');
    } catch (err) {
      logger.error('Error closing database', { error: err instanceof Error ? err.message : String(err) });
    }
    process.exit(0);
  });

  setTimeout(() => {
    logger.warn('Forced shutdown timeout reached');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
