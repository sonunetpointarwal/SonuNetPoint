import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { detectImageExtension } from '../middleware/upload.js';

export class PublicImageStore {
  constructor(baseDir) {
    this.baseDir = path.resolve(baseDir);
    fs.mkdirSync(this.baseDir, { recursive: true });
  }

  async saveImageBuffer(buffer) {
    const ext = detectImageExtension(buffer);
    if (!ext) {
      throw new Error('Invalid image binary content. Only JPG, PNG, and WebP are accepted.');
    }
    const name = `${crypto.randomUUID()}${ext}`;
    const fullPath = path.join(this.baseDir, name);
    await fs.promises.writeFile(fullPath, buffer, { mode: 0o644 });
    return `/uploads/${name}`;
  }

  async deleteByPublicUrl(publicUrl) {
    if (!publicUrl || !String(publicUrl).startsWith('/uploads/')) return false;
    const filename = path.basename(String(publicUrl));
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) return false;
    const target = path.resolve(this.baseDir, filename);
    if (!target.startsWith(this.baseDir + path.sep)) return false;
    try {
      await fs.promises.unlink(target);
      return true;
    } catch (err) {
      if (err && err.code === 'ENOENT') return false;
      throw err;
    }
  }
}
