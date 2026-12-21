import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config/env.js';
import type { AppDatabase } from './db/database.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestContext } from './middleware/requestContext.js';
import { createApiRouter } from './routes/apiRouter.js';

export function createApp(db: AppDatabase, options?: { enableStatic?: boolean; enableRateLimit?: boolean }) {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );
  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((s) => s.trim()),
      credentials: false,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(requestContext);

  if (options?.enableRateLimit !== false) {
    app.use(
      '/api/',
      rateLimit({
        windowMs: config.rateLimitWindowMs,
        max: config.rateLimitMax,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many requests. Please wait a moment and try again.',
          },
        },
      })
    );
  }

  app.use('/api/v1', createApiRouter(db));

  app.use('/api/*', (_req, res) => {
    res.status(404).json({
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'Requested API endpoint does not exist.',
      },
    });
  });

  // In single-container production mode, serve the built frontend SPA
  if (options?.enableStatic !== false && fs.existsSync(config.staticDir)) {
    app.use(express.static(config.staticDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(config.staticDir, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
