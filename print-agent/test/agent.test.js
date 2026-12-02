import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PDFDocument } from '../../server/node_modules/pdf-lib/dist/pdf-lib.esm.min.js';
import { getConfig } from '../../server/src/config.js';
import { createApp } from '../../server/src/app.js';
import { buildSumatraArgs, printPdfWithSumatra } from '../src/printer.js';
import { pollOnce } from '../src/index.js';

async function makePdfBytes() {
  const doc = await PDFDocument.create();
  doc.addPage([595.28, 841.89]);
  return Buffer.from(await doc.save());
}

test('buildSumatraArgs formats default/named printer, copies, and color mode', () => {
  const bwDefault = buildSumatraArgs({
    pdfPath: 'C:\\tmp\\job1.pdf',
    printerName: 'default',
    copies: 3,
    colorMode: 'bw'
  });
  assert.deepEqual(bwDefault, [
    '-print-to-default',
    '-print-settings', '3x,monochrome,fit',
    '-silent',
    '-exit-when-done',
    'C:\\tmp\\job1.pdf'
  ]);

  const colorNamed = buildSumatraArgs({
    pdfPath: 'C:\\tmp\\job2.pdf',
    printerName: 'HP LaserJet Pro',
    copies: 12,
    colorMode: 'color'
  });
  assert.deepEqual(colorNamed, [
    '-print-to', 'HP LaserJet Pro',
    '-print-settings', '12x,color,fit',
    '-silent',
    '-exit-when-done',
    'C:\\tmp\\job2.pdf'
  ]);
});

test('Print agent polls paid job, retries transient error, prints via Sumatra, reports done, and deletes local + server files', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-e2e-'));
  const serverTmp = path.join(tmpRoot, 'server_uploads');
  const agentTmp = path.join(tmpRoot, 'agent_jobs');

  const serverConfig = getConfig({
    NODE_ENV: 'test',
    DB_PATH: path.join(tmpRoot, 'test.sqlite'),
    UPLOAD_TMP_DIR: serverTmp,
    AGENT_SECRET: 'super-secret-agent-token-1234567890',
    PAYMENT_MODE: 'mock',
    YOUPI_WEBHOOK_SECRET: 'webhook-secret-1234567890'
  });

  const { app, db, fileStore } = createApp(serverConfig);
  const httpServer = app.listen(0, '127.0.0.1');
  await new Promise((r) => httpServer.once('listening', r));
  const baseUrl = `http://127.0.0.1:${httpServer.address().port}`;

  try {
    const pdfBuf = await makePdfBytes();
    const form = new FormData();
    form.append('file', new Blob([pdfBuf], { type: 'application/pdf' }), 'doc.pdf');
    form.append('docType', 'aadhaar');
    form.append('copies', '2');
    form.append('colorMode', 'bw');

    const created = await (await fetch(`${baseUrl}/api/orders`, { method: 'POST', body: form })).json();
    await fetch(`${baseUrl}/api/orders/${created.orderId}/pay`, { method: 'POST' });
    await fetch(`${baseUrl}/api/orders/${created.orderId}/mock-pay`, { method: 'POST' });

    const serverFileBefore = db.getOrder(created.orderId).file_path;
    assert.ok(fileStore.exists(serverFileBefore));

    let attempts = 0;
    const capturedExecCalls = [];
    const agentConfig = {
      serverUrl: baseUrl,
      agentSecret: serverConfig.agentSecret,
      printerName: 'Canon LBP2900',
      sumatraPath: 'C:\\Fake\\SumatraPDF.exe',
      tempDir: agentTmp,
      maxPrintRetries: 2,
      mockPrint: false
    };

    const results = await pollOnce(agentConfig, {
      sleepImpl: async () => {},
      printImpl: async ({ pdfPath, config }) => {
        attempts++;
        if (attempts === 1) throw new Error('Spooler busy');
        assert.equal(fs.existsSync(pdfPath), true);
        capturedExecCalls.push(buildSumatraArgs({
          pdfPath,
          printerName: config.printerName,
          copies: config.copies,
          colorMode: config.colorMode
        }));
      }
    });

    assert.equal(results.length, 1);
    assert.equal(results[0].ok, true);
    assert.equal(attempts, 2, 'Should auto-retry after transient failure');
    assert.equal(capturedExecCalls[0][0], '-print-to');
    assert.equal(capturedExecCalls[0][1], 'Canon LBP2900');
    assert.equal(capturedExecCalls[0][3], '2x,monochrome,fit');

    // Local temp file must be deleted
    assert.equal(fs.existsSync(path.join(agentTmp, `${created.orderId}.pdf`)), false);

    // Server order must be deleted and server file wiped
    const finalOrder = db.getOrder(created.orderId);
    assert.equal(finalOrder.status, 'deleted');
    assert.ok(finalOrder.printed_at);
    assert.ok(finalOrder.deleted_at);
    assert.equal(fileStore.exists(serverFileBefore), false);
  } finally {
    httpServer.close();
    db.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Print agent reports fail when retries exhausted and keeps server file for admin retry', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-fail-'));
  const serverConfig = getConfig({
    NODE_ENV: 'test',
    DB_PATH: path.join(tmpRoot, 'test.sqlite'),
    UPLOAD_TMP_DIR: path.join(tmpRoot, 'uploads'),
    AGENT_SECRET: 'super-secret-agent-token-1234567890',
    PAYMENT_MODE: 'mock',
    YOUPI_WEBHOOK_SECRET: 'webhook-secret-1234567890'
  });

  const { app, db, fileStore } = createApp(serverConfig);
  const httpServer = app.listen(0, '127.0.0.1');
  await new Promise((r) => httpServer.once('listening', r));
  const baseUrl = `http://127.0.0.1:${httpServer.address().port}`;

  try {
    const pdfBuf = await makePdfBytes();
    const form = new FormData();
    form.append('file', new Blob([pdfBuf], { type: 'application/pdf' }), 'doc.pdf');
    form.append('docType', 'pan');
    form.append('copies', '1');
    form.append('colorMode', 'color');

    const created = await (await fetch(`${baseUrl}/api/orders`, { method: 'POST', body: form })).json();
    await fetch(`${baseUrl}/api/orders/${created.orderId}/pay`, { method: 'POST' });
    await fetch(`${baseUrl}/api/orders/${created.orderId}/mock-pay`, { method: 'POST' });

    const serverFileBefore = db.getOrder(created.orderId).file_path;
    const agentTmp = path.join(tmpRoot, 'agent_jobs');

    const results = await pollOnce({
      serverUrl: baseUrl,
      agentSecret: serverConfig.agentSecret,
      printerName: 'default',
      sumatraPath: 'C:\\Missing\\SumatraPDF.exe',
      tempDir: agentTmp,
      maxPrintRetries: 1,
      mockPrint: false
    }, {
      sleepImpl: async () => {},
      printImpl: ({ pdfPath, config }) => printPdfWithSumatra({ pdfPath, config })
    });

    assert.equal(results[0].ok, false);
    assert.equal(fs.existsSync(path.join(agentTmp, `${created.orderId}.pdf`)), false);

    const orderAfterFail = db.getOrder(created.orderId);
    assert.equal(orderAfterFail.status, 'failed');
    assert.match(orderAfterFail.failure_reason, /SumatraPDF\.exe not found/);
    assert.equal(fileStore.exists(serverFileBefore), true, 'Server must keep file on print failure until admin retries or refunds');
  } finally {
    httpServer.close();
    db.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
