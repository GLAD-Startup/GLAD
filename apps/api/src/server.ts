import { buildApp } from './app.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';

const PORT = Number(process.env.PORT ?? 4002);
const HOST = process.env.HOST ?? '0.0.0.0';

const app = buildApp();

async function start() {
  if (!process.env.VERCEL) {
    await runMigrations();
    await seedDatabase();
  }
  app.server.keepAliveTimeout = 65_000;
  app.server.headersTimeout = 66_000;
  await app.listen({ port: PORT, host: HOST });
  if (!process.env.VERCEL) {
    console.log(`GLAD Studio API running at http://${HOST}:${PORT}`);
  }
}

start().catch((err) => {
  console.error('Failed to start GLAD Studio API:', err);
  process.exit(1);
});
