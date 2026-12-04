import { getConfig, validateProductionConfig } from './config.js';
import { createApp } from './app.js';
import { startCleanupScheduler } from './services/cleanup.js';
import { seedAdminFromConfig } from './scripts/seed-admin.js';
import { createNeonSync } from './services/neonSync.js';

const config = getConfig();
validateProductionConfig(config);

const neonSync = createNeonSync(config);
await neonSync.restoreSnapshot();

const { app, db, fileStore } = createApp(config, {
  onDbMutate: () => neonSync.scheduleSync(db)
});

try {
  const adminUser = await seedAdminFromConfig(db, config);
  await neonSync.syncNow(db);
  console.log(`[SeedAdmin] Admin user '${adminUser.username}' synced (path=${config.adminPath})`);
} catch (err) {
  db.close();
  console.error('[SeedAdmin] Failed on startup:', err.message);
  process.exit(1);
}

const stopCleanup = startCleanupScheduler(db, fileStore, config);

const server = app.listen(config.port, () => {
  console.log(`[Cyber Cafe Print] Server listening on ${config.publicUrl} (port ${config.port}, mode=${config.paymentMode})`);
});

async function shutdown() {
  stopCleanup();
  await neonSync.syncNow(db);
  await neonSync.close(db);
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
