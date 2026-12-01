import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const AGENT_ROOT = path.resolve(__dirname, '..');

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const raw = fs.readFileSync(filePath, 'utf8');
  const out = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

export function getAgentConfig(overrides = {}) {
  const localEnv = parseEnvFile(path.join(AGENT_ROOT, '.env'));
  const rootEnv = parseEnvFile(path.resolve(AGENT_ROOT, '..', '.env'));
  const merged = {
    ...rootEnv,
    ...localEnv,
    ...process.env,
    ...overrides
  };

  const serverUrl = (merged.SERVER_URL || merged.PUBLIC_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const pollIntervalMs = Math.max(1000, Number.parseInt(merged.POLL_INTERVAL_MS || '3000', 10) || 3000);
  const maxPrintRetries = Math.max(0, Math.min(5, Number.parseInt(merged.MAX_PRINT_RETRIES || '2', 10) || 2));
  const tempDir = path.resolve(AGENT_ROOT, merged.TEMP_DIR || 'tmp_jobs');

  return {
    serverUrl,
    agentSecret: (merged.AGENT_SECRET || '').trim(),
    printerName: (merged.PRINTER_NAME || 'default').trim(),
    sumatraPath: (merged.SUMATRA_PATH || 'C:\\Program Files\\SumatraPDF\\SumatraPDF.exe').trim(),
    pollIntervalMs,
    maxPrintRetries,
    tempDir,
    mockPrint: String(merged.MOCK_PRINT || 'false').trim().toLowerCase() === 'true'
  };
}
