import { buildApp } from './app.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';

const PORT = Number(process.env.PORT ?? 4002);
const HOST = process.env.HOST ?? '0.0.0.0';

async function start() {
  await runMigrations();
  await seedDatabase();
  const app = buildApp();
  await app.listen({ port: PORT, host: HOST });
  console.log(`GLAD Studio API running at http://${HOST}:${PORT}`);
}

start().catch((err) => {
  console.error('Failed to start GLAD Studio API:', err);
  process.exit(1);
});
