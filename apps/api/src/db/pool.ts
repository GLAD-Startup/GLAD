import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { Pool } from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const DATABASE_URL =
  process.env.DATABASE_URL ??
  process.env.POSTGRES_URL ??
  'postgresql://postgres@localhost:5432/glad_app';

export const pool = new Pool({
  connectionString: DATABASE_URL,
  max: process.env.VERCEL ? 3 : 10,
  idleTimeoutMillis: process.env.VERCEL ? 5_000 : 20_000,
  connectionTimeoutMillis: 10_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
  allowExitOnIdle: Boolean(process.env.VERCEL),
});

// Prevent idle client disconnects (e.g. Neon auto-suspend or network blips) from crashing Node.
pool.on('error', (err) => {
  console.error('Postgres pool idle client error:', err.message);
});
