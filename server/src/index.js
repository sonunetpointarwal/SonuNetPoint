import { getConfig, validateProductionConfig } from './config.js';
import { createApp } from './app.js';
import { startCleanupScheduler } from './services/cleanup.js';

const config = getConfig();
validateProductionConfig(config);

const { app, db, fileStore } = createApp(config);
const stopCleanup = startCleanupScheduler(db, fileStore, config);

const server = app.listen(config.port, () => {
  console.log(`[Cyber Cafe Print] Server listening on ${config.publicUrl} (port ${config.port}, mode=${config.paymentMode})`);
});

function shutdown() {
  stopCleanup();
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
