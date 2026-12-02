import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { ORDER_STATES, canTransition, assertValidOrderTransition } from '../src/services/orderState.js';
import { calculateOrderAmountPaise } from '../src/services/pricing.js';
import { runCleanupPass } from '../src/services/cleanup.js';

async function makeSamplePdfBuffer(pages = 1) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([595.28, 841.89]);
  return Buffer.from(await doc.save());
}

function makeTestEnv() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cafe-print-test-'));
  const config = getConfig({
    NODE_ENV: 'test',
    DB_PATH: path.join(tmpRoot, 'test.sqlite'),
    UPLOAD_TMP_DIR: path.join(tmpRoot, 'uploads'),
    AGENT_SECRET: 'test-agent-secret-0123456789abcdef',
    ADMIN_PASSWORD: 'test-admin-password',
    ADMIN_SESSION_SECRET: 'test-admin-session-secret-0123456789',
    PAYMENT_MODE: 'mock',
    YOUPI_WEBHOOK_SECRET: 'test-webhook-secret-0123456789abcdef'
  });
  return { tmpRoot, config };
}

test('Order state machine enforces valid transitions and rejects invalid ones', () => {
  assert.equal(canTransition(ORDER_STATES.CREATED, ORDER_STATES.UNPAID), true);
  assert.equal(canTransition(ORDER_STATES.UNPAID, ORDER_STATES.PAID), true);
  assert.equal(canTransition(ORDER_STATES.PAID, ORDER_STATES.PRINTING), true);
  assert.equal(canTransition(ORDER_STATES.PRINTING, ORDER_STATES.PRINTED), true);
  assert.equal(canTransition(ORDER_STATES.PRINTED, ORDER_STATES.DELETED), true);

  // Disallow skipping payment or reverting deleted
  assert.equal(canTransition(ORDER_STATES.UNPAID, ORDER_STATES.PRINTING), false);
  assert.equal(canTransition(ORDER_STATES.UNPAID, ORDER_STATES.PRINTED), false);
  assert.equal(canTransition(ORDER_STATES.DELETED, ORDER_STATES.PAID), false);
  assert.throws(() => assertValidOrderTransition(ORDER_STATES.UNPAID, ORDER_STATES.PRINTED), /Invalid order state transition/);
});

test('Pricing calculator computes exact paise for copies, pages, and color modes', () => {
  assert.equal(calculateOrderAmountPaise({ copies: 2, pages: 1, colorMode: 'bw', bwPricePaise: 500, colorPricePaise: 1500 }), 1000);
  assert.equal(calculateOrderAmountPaise({ copies: 3, pages: 2, colorMode: 'color', bwPricePaise: 500, colorPricePaise: 1500 }), 9000);
  assert.equal(calculateOrderAmountPaise({ docType: 'photo', photoLayout: '4r_6', copies: 1, pages: 1, colorMode: 'color' }), 3000);
  assert.equal(calculateOrderAmountPaise({ docType: 'photo', photoLayout: '4r_12', copies: 1, pages: 1, colorMode: 'color' }), 5000);
  assert.equal(calculateOrderAmountPaise({ docType: 'photo', photoLayout: '4r_full', copies: 1, pages: 1, colorMode: 'color' }), 5000);
  assert.equal(calculateOrderAmountPaise({ docType: 'photo', photoLayout: 'full_a4', copies: 1, pages: 1, colorMode: 'color' }), 12000);
  assert.equal(calculateOrderAmountPaise({ copies: 8, pages: 1, colorMode: 'bw', bwPricePaise: 1000, colorPricePaise: 1500 }), 8000);
  assert.throws(() => calculateOrderAmountPaise({ copies: 51, pages: 1, colorMode: 'bw', bwPricePaise: 500, colorPricePaise: 1500 }));
});

test('Full mock order flow: upload -> pay -> mock-pay -> agent poll/download -> done deletes file immediately', async () => {
  const { tmpRoot, config } = makeTestEnv();
  const { app, db, fileStore } = createApp(config);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const pdfBuf = await makeSamplePdfBuffer(1);
    const form = new FormData();
    form.append('file', new Blob([pdfBuf], { type: 'application/pdf' }), 'aadhaar.pdf');
    form.append('docType', 'aadhaar');
    form.append('copies', '2');
    form.append('colorMode', 'color');
    form.append('sizeMode', 'actual');

    const createRes = await fetch(`${baseUrl}/api/orders`, { method: 'POST', body: form });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.status, 'unpaid');
    assert.equal(created.amountPaise, 3000); // 2 copies * ₹15

    // File must exist privately on disk and NOT be publicly downloadable
    const rowBefore = db.getOrder(created.orderId);
    assert.ok(rowBefore.file_path && fileStore.exists(rowBefore.file_path));

    // Unpaid job must NOT appear in agent jobs
    const unauthAgentRes = await fetch(`${baseUrl}/api/agent/jobs`);
    assert.equal(unauthAgentRes.status, 401);

    const jobsBeforePay = await (await fetch(`${baseUrl}/api/agent/jobs`, {
      headers: { 'X-Agent-Secret': config.agentSecret }
    })).json();
    assert.equal(jobsBeforePay.jobs.length, 0);

    // Initiate mock payment
    const payRes = await fetch(`${baseUrl}/api/orders/${created.orderId}/pay`, { method: 'POST' });
    assert.equal(payRes.status, 200);
    const payData = await payRes.json();
    assert.equal(payData.mode, 'mock');
    assert.ok(payData.upiUri.startsWith('upi://pay?'));
    assert.ok(payData.qrDataUrl.startsWith('data:image/png;base64,'));

    // Simulate payment via mock-pay (exercises real HMAC webhook verification)
    const mockPayRes = await fetch(`${baseUrl}/api/orders/${created.orderId}/mock-pay`, { method: 'POST' });
    assert.equal(mockPayRes.status, 200);
    const mockPayBody = await mockPayRes.json();
    assert.equal(mockPayBody.paid, true);
    assert.equal(mockPayBody.orderStatus, 'paid');

    // Agent polls paid jobs -> gets job
    const jobsAfterPay = await (await fetch(`${baseUrl}/api/agent/jobs`, {
      headers: { 'X-Agent-Secret': config.agentSecret }
    })).json();
    assert.equal(jobsAfterPay.jobs.length, 1);
    assert.equal(jobsAfterPay.jobs[0].orderId, created.orderId);
    assert.equal(jobsAfterPay.jobs[0].copies, 2);
    assert.equal(jobsAfterPay.jobs[0].colorMode, 'color');

    // Agent downloads PDF -> status transitions paid -> printing
    const fileRes = await fetch(`${baseUrl}/api/agent/jobs/${created.orderId}/file`, {
      headers: { 'X-Agent-Secret': config.agentSecret }
    });
    assert.equal(fileRes.status, 200);
    const downloadedBuf = Buffer.from(await fileRes.arrayBuffer());
    assert.equal(downloadedBuf.subarray(0, 5).toString('utf8'), '%PDF-');

    const statusPrinting = await (await fetch(`${baseUrl}/api/orders/${created.orderId}/status`)).json();
    assert.equal(statusPrinting.status, 'printing');

    // Agent reports done -> status printed -> deleted AND file removed immediately from disk
    const doneRes = await fetch(`${baseUrl}/api/agent/jobs/${created.orderId}/done`, {
      method: 'POST',
      headers: { 'X-Agent-Secret': config.agentSecret }
    });
    assert.equal(doneRes.status, 200);
    const doneBody = await doneRes.json();
    assert.equal(doneBody.status, 'deleted');
    assert.ok(doneBody.printedAt);
    assert.ok(doneBody.deletedAt);

    // Verify file is physically deleted from disk and cleared from DB
    const rowAfter = db.getOrder(created.orderId);
    assert.equal(rowAfter.file_path, null);
    assert.equal(fileStore.exists(rowBefore.file_path), false);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Rejects invalid/spoofed file uploads via magic-byte check', async () => {
  const { tmpRoot, config } = makeTestEnv();
  const { app, db } = createApp(config);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const form = new FormData();
    form.append('file', new Blob(['not a pdf at all'], { type: 'application/pdf' }), 'fake.pdf');
    form.append('docType', 'single_page');
    form.append('copies', '1');
    form.append('colorMode', 'bw');

    const res = await fetch(`${baseUrl}/api/orders`, { method: 'POST', body: form });
    assert.equal(res.status, 400);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Cleanup cron deletes unpaid >20m and failed >1h with admin alert', async () => {
  const { tmpRoot, config } = makeTestEnv();
  const { app, db, fileStore } = createApp(config);

  try {
    const pdfBuf = await makeSamplePdfBuffer(1);
    const pathUnpaid = await fileStore.savePdfBuffer(pdfBuf);
    const pathFailed = await fileStore.savePdfBuffer(pdfBuf);

    db.createOrder({
      id: 'ORD-OLD-UNPAID',
      amountPaise: 500,
      docType: 'aadhaar',
      copies: 1,
      colorMode: 'bw',
      sizeMode: 'actual',
      filePath: pathUnpaid
    });

    db.createOrder({
      id: 'ORD-OLD-FAILED',
      amountPaise: 1500,
      docType: 'pan',
      copies: 1,
      colorMode: 'color',
      sizeMode: 'actual',
      filePath: pathFailed
    });
    db.transitionOrder('ORD-OLD-FAILED', ORDER_STATES.PAID, { paidAt: new Date().toISOString() });
    db.transitionOrder('ORD-OLD-FAILED', ORDER_STATES.FAILED, { failureReason: 'Paper jam' });

    // Backdate timestamps past TTLs
    const oldUnpaidIso = new Date(Date.now() - 25 * 60 * 1000).toISOString();
    const oldFailedIso = new Date(Date.now() - 65 * 60 * 1000).toISOString();
    db.db.prepare('UPDATE orders SET created_at = ? WHERE id = ?').run(oldUnpaidIso, 'ORD-OLD-UNPAID');
    db.db.prepare('UPDATE orders SET updated_at = ? WHERE id = ?').run(oldFailedIso, 'ORD-OLD-FAILED');

    const summary = await runCleanupPass(db, fileStore, config);
    assert.equal(summary.expiredCleaned, 1);
    assert.equal(summary.failedCleaned, 1);

    assert.equal(fileStore.exists(pathUnpaid), false);
    assert.equal(fileStore.exists(pathFailed), false);
    assert.equal(db.getOrder('ORD-OLD-UNPAID').status, 'expired');
    assert.equal(db.getOrder('ORD-OLD-FAILED').status, 'deleted');
    assert.equal(db.getOrder('ORD-OLD-FAILED').admin_notified, 1);

    const alerts = db.listAdminAlerts(true);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].order_id, 'ORD-OLD-FAILED');
    assert.equal(alerts[0].type, 'FAILED_PRINT_TIMEOUT');
  } finally {
    db.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
