import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const { Pool } = pg;

export function createNeonSync(config, { PoolClass = Pool } = {}) {
  const connectionString = String(config?.databaseUrl || '').trim();
  if (!connectionString || config?.dbPath === ':memory:') {
    return {
      enabled: false,
      restoreSnapshot: async () => false,
      syncNow: async () => false,
      scheduleSync: () => {},
      close: async () => {}
    };
  }

  const pool = new PoolClass({
    connectionString,
    ssl: connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
      ? false
      : { rejectUnauthorized: false },
    max: 3
  });

  let timer = null;
  let inFlight = Promise.resolve();

  async function ensureSchema() {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS sonunetpoint_state (
        id TEXT PRIMARY KEY,
        db_blob BYTEA NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  }

  async function restoreSnapshot() {
    try {
      await ensureSchema();
      const res = await pool.query(
        'SELECT db_blob FROM sonunetpoint_state WHERE id = $1 LIMIT 1',
        ['main']
      );
      const row = res.rows?.[0];
      if (!row || !row.db_blob) {
        console.log('[NeonSync] No existing snapshot in Neon; starting fresh local SQLite.');
        return false;
      }
      fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
      fs.writeFileSync(config.dbPath, row.db_blob);
      // Remove stale WAL/SHM files if any so SQLite opens the restored snapshot cleanly
      for (const suffix of ['-wal', '-shm']) {
        const sidecar = `${config.dbPath}${suffix}`;
        if (fs.existsSync(sidecar)) fs.unlinkSync(sidecar);
      }
      console.log(`[NeonSync] Restored SQLite snapshot from Neon (${row.db_blob.length} bytes).`);
      return true;
    } catch (err) {
      console.error('[NeonSync] Failed to restore snapshot from Neon:', err.message);
      return false;
    }
  }

  async function syncNow(db) {
    if (!db || !db.db) return false;
    inFlight = inFlight.then(async () => {
      try {
        await ensureSchema();
        const blob = db.db.serialize();
        await pool.query(
          `INSERT INTO sonunetpoint_state (id, db_blob, updated_at)
           VALUES ($1, $2, NOW())
           ON CONFLICT (id) DO UPDATE SET db_blob = EXCLUDED.db_blob, updated_at = NOW()`,
          ['main', blob]
        );
        return true;
      } catch (err) {
        console.error('[NeonSync] Failed to sync snapshot to Neon:', err.message);
        return false;
      }
    });
    return inFlight;
  }

  function scheduleSync(db) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      syncNow(db);
    }, 400);
    if (typeof timer.unref === 'function') timer.unref();
  }

  async function close(db) {
    if (timer) {
      clearTimeout(timer);
      timer = null;
      if (db) await syncNow(db);
    }
    await inFlight.catch(() => {});
    await pool.end().catch(() => {});
  }

  return {
    enabled: true,
    restoreSnapshot,
    syncNow,
    scheduleSync,
    close
  };
}
