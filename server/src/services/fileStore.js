import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export class PrivateFileStore {
  constructor(baseDir) {
    this.baseDir = path.resolve(baseDir);
    fs.mkdirSync(this.baseDir, { recursive: true, mode: 0o700 });
  }

  resolveSafePath(filePath) {
    if (!filePath) return null;
    const resolved = path.resolve(filePath);
    const rel = path.relative(this.baseDir, resolved);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
      return null;
    }
    return resolved;
  }

  async savePdfBuffer(pdfBuffer) {
    const filename = `${crypto.randomUUID()}.pdf`;
    const target = path.join(this.baseDir, filename);
    await fs.promises.writeFile(target, pdfBuffer, { mode: 0o600 });
    return target;
  }

  async deleteFile(filePath) {
    const safe = this.resolveSafePath(filePath);
    if (!safe) return false;
    try {
      await fs.promises.unlink(safe);
      return true;
    } catch (err) {
      if (err.code === 'ENOENT') return false;
      throw err;
    }
  }

  exists(filePath) {
    const safe = this.resolveSafePath(filePath);
    if (!safe) return false;
    return fs.existsSync(safe);
  }
}
