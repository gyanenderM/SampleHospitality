import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config();

const parseIntEnv = (value: string | undefined, fallback: number): number => {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export const config = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: parseIntEnv(process.env.PORT, 3001),
  host: process.env.HOST ?? '0.0.0.0',
  dbPath: process.env.DB_PATH ?? path.resolve(process.cwd(), 'data', 'havenstay.sqlite'),
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  rateLimitWindowMs: parseIntEnv(process.env.RATE_LIMIT_WINDOW_MS, 60_000),
  rateLimitMax: parseIntEnv(process.env.RATE_LIMIT_MAX, 300),
  holdTtlMinutes: parseIntEnv(process.env.HOLD_TTL_MINUTES, 15),
  staticDir: process.env.STATIC_DIR ?? path.resolve(process.cwd(), '..', 'frontend', 'dist'),
  defaultTaxRate: 0.12,
  cityFeePerRoomNightCents: 450,
} as const;
