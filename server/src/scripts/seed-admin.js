import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { getConfig } from '../config.js';
import { CafeDatabase } from '../db.js';

/**
 * Hashes password with bcrypt and upserts the admin user cleanly from config/.env.
 */
export async function seedAdminFromConfig(db, config) {
  const username = String(config.adminUsername || '').trim();
  const password = String(config.adminPassword || '');

  if (!username || username.length < 3) {
    throw new Error('ADMIN_USERNAME must be at least 3 characters.');
  }
  if (!password || password.length < 4) {
    throw new Error('ADMIN_PASSWORD must be at least 4 characters.');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = db.upsertAdminUser({ username, passwordHash });
  return user;
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isCli) {
  const config = getConfig();
  const db = new CafeDatabase(config);
  try {
    const user = await seedAdminFromConfig(db, config);
    console.log(`[SeedAdmin] Admin user '${user.username}' seeded/updated in ${config.dbPath}`);
    console.log(`[SeedAdmin] Secret admin path: ${config.adminPath}`);
  } catch (err) {
    console.error('[SeedAdmin] Failed:', err.message);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}
