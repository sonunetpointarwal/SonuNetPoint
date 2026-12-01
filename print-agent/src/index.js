import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAgentConfig } from './config.js';
import { printPdfWithSumatra } from './printer.js';

function log(msg) {
  console.log(`[${new Date().toISOString()}] [PrintAgent] ${msg}`);
}

function logError(msg) {
  console.error(`[${new Date().toISOString()}] [PrintAgent] ERROR: ${msg}`);
}

export async function processSingleJob(job, config, deps = {}) {
  const fetchImpl = deps.fetchImpl || fetch;
  const printImpl = deps.printImpl || printPdfWithSumatra;
  const sleepImpl = deps.sleepImpl || ((ms) => new Promise((r) => setTimeout(r, ms)));

  fs.mkdirSync(config.tempDir, { recursive: true });
  const localPdfPath = path.join(config.tempDir, `${job.orderId}.pdf`);
  const headers = { 'X-Agent-Secret': config.agentSecret };

  try {
    log(`Downloading job ${job.orderId} (${job.copies}x, ${job.colorMode})...`);
    const fileRes = await fetchImpl(`${config.serverUrl}/api/agent/jobs/${encodeURIComponent(job.orderId)}/file`, {
      headers,
      signal: AbortSignal.timeout(20000)
    });

    if (!fileRes.ok) {
      throw new Error(`Download failed [HTTP ${fileRes.status}]`);
    }

    const pdfBytes = Buffer.from(await fileRes.arrayBuffer());
    if (pdfBytes.length < 5 || pdfBytes.subarray(0, 5).toString('utf8') !== '%PDF-') {
      throw new Error('Downloaded file is not a valid PDF');
    }

    await fs.promises.writeFile(localPdfPath, pdfBytes);

    let lastErr = null;
    const totalAttempts = 1 + (config.maxPrintRetries || 0);
    for (let attempt = 1; attempt <= totalAttempts; attempt++) {
      try {
        await printImpl({
          pdfPath: localPdfPath,
          config: {
            ...config,
            copies: job.copies,
            colorMode: job.colorMode
          }
        });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        logError(`Attempt ${attempt}/${totalAttempts} failed for ${job.orderId}: ${err.message}`);
        if (attempt < totalAttempts) {
          await sleepImpl(1500);
        }
      }
    }

    if (lastErr) {
      await fetchImpl(`${config.serverUrl}/api/agent/jobs/${encodeURIComponent(job.orderId)}/fail`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: lastErr.message }),
        signal: AbortSignal.timeout(10000)
      });
      logError(`Reported failure for ${job.orderId}`);
      return { ok: false, orderId: job.orderId, error: lastErr.message };
    }

    const doneRes = await fetchImpl(`${config.serverUrl}/api/agent/jobs/${encodeURIComponent(job.orderId)}/done`, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(10000)
    });
    if (!doneRes.ok) {
      throw new Error(`Failed to report /done [HTTP ${doneRes.status}]`);
    }

    log(`Printed & reported done for ${job.orderId}.`);
    return { ok: true, orderId: job.orderId };
  } finally {
    // Always delete local temp PDF immediately
    try {
      await fs.promises.unlink(localPdfPath);
      log(`Deleted local temp file for ${job.orderId}`);
    } catch (err) {
      if (err.code !== 'ENOENT') {
        logError(`Could not remove temp file ${localPdfPath}: ${err.message}`);
      }
    }
  }
}

export async function pollOnce(config, deps = {}) {
  const fetchImpl = deps.fetchImpl || fetch;
  const res = await fetchImpl(`${config.serverUrl}/api/agent/jobs`, {
    headers: { 'X-Agent-Secret': config.agentSecret },
    signal: AbortSignal.timeout(10000)
  });

  if (!res.ok) {
    throw new Error(`Poll failed [HTTP ${res.status}]`);
  }

  const data = await res.json();
  const jobs = Array.isArray(data.jobs) ? data.jobs : [];
  const results = [];
  for (const job of jobs) {
    results.push(await processSingleJob(job, config, deps));
  }
  return results;
}

export function startAgentLoop(config = getAgentConfig()) {
  if (!config.agentSecret) {
    throw new Error('AGENT_SECRET is missing in print-agent/.env');
  }
  fs.mkdirSync(config.tempDir, { recursive: true });
  log(`Started polling ${config.serverUrl} every ${config.pollIntervalMs}ms (printer=${config.printerName}, mockPrint=${config.mockPrint})`);

  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await pollOnce(config);
    } catch (err) {
      logError(err.message);
    } finally {
      busy = false;
    }
  };

  tick();
  const timer = setInterval(tick, config.pollIntervalMs);
  return () => clearInterval(timer);
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  const stop = startAgentLoop();
  process.on('SIGINT', () => {
    log('Shutting down...');
    stop();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    stop();
    process.exit(0);
  });
}
