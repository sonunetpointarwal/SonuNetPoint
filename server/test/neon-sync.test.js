import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getConfig } from '../src/config.js';
import { CafeDatabase } from '../src/db.js';
import { createNeonSync } from '../src/services/neonSync.js';

test('createNeonSync persists SQLite posts and uploaded assets to Neon and restores them after disk wipe', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'neon-sync-test-'));
  const dbPath = path.join(tmpRoot, 'cafe.sqlite');
  let storedBlob = null;

  class MockPool {
    async query(sql, params = []) {
      if (/CREATE TABLE/i.test(sql)) return { rows: [] };
      if (/INSERT INTO sonunetpoint_state/i.test(sql)) {
        storedBlob = Buffer.from(params[1]);
        return { rows: [] };
      }
      if (/SELECT db_blob FROM sonunetpoint_state/i.test(sql)) {
        return { rows: storedBlob ? [{ db_blob: storedBlob }] : [] };
      }
      return { rows: [] };
    }
    async end() {}
  }

  try {
    const config = getConfig({
      NODE_ENV: 'test',
      DB_PATH: dbPath,
      DATABASE_URL: 'postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require'
    });

    const db1 = new CafeDatabase(config);
    const cats = db1.listCategories();
    const post = db1.createPost({
      title: 'Neon Persistent Test Post',
      categoryId: cats[0].id,
      status: 'published',
      lastDate: '2026-12-20'
    });
    const fakeImg = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    db1.saveUploadedAsset('thumb-123.png', 'image/png', fakeImg);

    const neon = createNeonSync(config, { PoolClass: MockPool });
    assert.equal(neon.enabled, true);
    assert.equal(await neon.syncNow(db1), true);
    assert.ok(Buffer.isBuffer(storedBlob) && storedBlob.length > 0);
    await neon.close(db1);
    db1.close();

    // Simulate Render Free Tier wiping local disk
    fs.rmSync(dbPath, { force: true });
    assert.equal(fs.existsSync(dbPath), false);

    // Restore from Neon before opening CafeDatabase again
    const neonRestore = createNeonSync(config, { PoolClass: MockPool });
    assert.equal(await neonRestore.restoreSnapshot(), true);
    assert.equal(fs.existsSync(dbPath), true);

    const db2 = new CafeDatabase(config);
    const restoredPost = db2.getPostById(post.id);
    assert.ok(restoredPost);
    assert.equal(restoredPost.title, 'Neon Persistent Test Post');
    const restoredAsset = db2.getUploadedAsset('thumb-123.png');
    assert.ok(restoredAsset);
    assert.equal(Buffer.compare(restoredAsset.data, fakeImg), 0);

    await neonRestore.close(db2);
    db2.close();
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
