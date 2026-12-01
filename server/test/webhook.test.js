import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { signWebhookBody } from '../src/services/paymentGateway.js';

async function makePdfBuf() {
  const doc = await PDFDocument.create();
  doc.addPage([595.28, 841.89]);
  return Buffer.from(await doc.save());
}

function startFakeYoupiServer({ expectedMerchantId, expectedMerchantKey }) {
  const calls = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      if (req.method === 'POST' && req.url === '/api/v1/payments') {
        assert.equal(req.headers['x-merchant-id'], expectedMerchantId);
        assert.equal(req.headers['x-merchant-key'], expectedMerchantKey);
        assert.ok(req.headers['idempotency-key']);
        const parsed = JSON.parse(body);
        calls.push(parsed);

        const paymentId = 'youpi-pay-uuid-001';
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          paymentId,
          orderId: parsed.orderId,
          amount: parsed.amount,
          amountPaise: String(Math.round(Number(parsed.amount) * 100)),
          currency: 'INR',
          status: 'ACTIVE',
          queuePosition: 0,
          checkoutUrl: `http://127.0.0.1:${server.address().port}/checkout/${paymentId}`
        }));
        return;
      }

      if (req.method === 'GET' && req.url.startsWith('/api/v1/checkout/')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          paymentId: 'youpi-pay-uuid-001',
          status: 'ACTIVE',
          upiUri: 'upi://pay?pa=cafe@upi&pn=Sonu%20Net%20Point&am=10.00&tn=ORD-TEST'
        }));
        return;
      }

      res.writeHead(404);
      res.end();
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, calls, port: server.address().port }));
  });
}

test('YouPI-PG gateway order creation, HMAC verification, tamper/replay rejection, and webhook idempotency', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'youpi-webhook-test-'));
  const merchantId = '00000000-0000-0000-0000-000000000001';
  const merchantKey = 'mk_live_test_secret_key_0123456789';
  const webhookSecret = 'whsec_test_secret_0123456789abcdef';

  const fakeYoupi = await startFakeYoupiServer({
    expectedMerchantId: merchantId,
    expectedMerchantKey: merchantKey
  });

  const config = getConfig({
    NODE_ENV: 'test',
    PUBLIC_URL: 'https://print.example.com',
    DB_PATH: path.join(tmpRoot, 'test.sqlite'),
    UPLOAD_TMP_DIR: path.join(tmpRoot, 'uploads'),
    AGENT_SECRET: 'agent-secret-0123456789abcdef012345',
    PAYMENT_MODE: 'youpi',
    DEFAULT_BW_PRICE_INR: '5',
    YOUPI_API_URL: `http://127.0.0.1:${fakeYoupi.port}`,
    YOUPI_MERCHANT_ID: merchantId,
    YOUPI_MERCHANT_KEY: merchantKey,
    YOUPI_WEBHOOK_SECRET: webhookSecret,
    YOUPI_ACCEPT_OBSERVED_SUCCESS: 'false'
  });

  const { app, db } = createApp(config);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // 1. Create order (2 copies B/W = ₹10.00 = 1000 paise)
    const form = new FormData();
    form.append('file', new Blob([await makePdfBuf()], { type: 'application/pdf' }), 'doc.pdf');
    form.append('docType', 'aadhaar');
    form.append('copies', '2');
    form.append('colorMode', 'bw');

    const created = await (await fetch(`${baseUrl}/api/orders`, { method: 'POST', body: form })).json();
    assert.equal(created.amount, '10.00');
    assert.equal(created.amountPaise, 1000);

    // Mock-pay endpoint must be forbidden in real YouPI mode
    const mockTry = await fetch(`${baseUrl}/api/orders/${created.orderId}/mock-pay`, { method: 'POST' });
    assert.equal(mockTry.status, 403);

    // 2. Call /api/orders/:id/pay -> calls YouPI-PG /api/v1/payments
    const payRes = await fetch(`${baseUrl}/api/orders/${created.orderId}/pay`, { method: 'POST' });
    assert.equal(payRes.status, 200);
    const payData = await payRes.json();
    assert.equal(payData.mode, 'youpi');
    assert.equal(payData.paymentId, 'youpi-pay-uuid-001');
    assert.ok(payData.checkoutUrl.includes('/checkout/youpi-pay-uuid-001'));
    assert.ok(payData.upiUri.startsWith('upi://pay?'));
    assert.ok(payData.qrDataUrl.startsWith('data:image/png;base64,'));
    assert.equal(fakeYoupi.calls.length, 1);
    assert.equal(fakeYoupi.calls[0].amount, '10.00');
    assert.equal(fakeYoupi.calls[0].currency, 'INR');

    // 3. Tampered signature must be rejected (401)
    const now = Date.now();
    const badPayload = JSON.stringify({
      event: 'RECONCILED',
      settlementState: 'RECONCILED',
      method: 'UPI',
      orderId: created.orderId,
      paymentId: 'youpi-pay-uuid-001',
      amount: '10.00',
      amountPaise: 1000,
      currency: 'INR',
      utr: '123456789012',
      deliveryId: crypto.randomUUID(),
      timestamp: now
    });
    const badRes = await fetch(`${baseUrl}/api/webhook/payment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Gateway-Signature': 'sha256=' + '0'.repeat(64),
        'X-Gateway-Timestamp': String(now)
      },
      body: badPayload
    });
    assert.equal(badRes.status, 401);
    assert.equal(db.getOrder(created.orderId).status, 'unpaid');

    // 4. Stale timestamp (> 2 hours) must be rejected (401)
    const oldTs = now - 3 * 60 * 60 * 1000;
    const staleBody = JSON.stringify({
      event: 'RECONCILED',
      settlementState: 'RECONCILED',
      method: 'UPI',
      orderId: created.orderId,
      paymentId: 'youpi-pay-uuid-001',
      amount: '10.00',
      amountPaise: 1000,
      currency: 'INR',
      deliveryId: crypto.randomUUID(),
      timestamp: oldTs
    });
    const staleSig = signWebhookBody(staleBody, webhookSecret, oldTs);
    const staleRes = await fetch(`${baseUrl}/api/webhook/payment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Gateway-Signature': staleSig.signature,
        'X-Gateway-Signature-V2': staleSig.signatureV2,
        'X-Gateway-Timestamp': String(oldTs)
      },
      body: staleBody
    });
    assert.equal(staleRes.status, 401);

    // 5. OBSERVED_SUCCESS when YOUPI_ACCEPT_OBSERVED_SUCCESS=false must NOT mark paid
    const obsId = crypto.randomUUID();
    const obsBody = JSON.stringify({
      event: 'OBSERVED_SUCCESS',
      settlementState: 'NOT_RECONCILED',
      method: 'UPI',
      orderId: created.orderId,
      paymentId: 'youpi-pay-uuid-001',
      amount: '10.00',
      amountPaise: 1000,
      currency: 'INR',
      utr: '999888777666',
      deliveryId: obsId,
      timestamp: now
    });
    const obsSig = signWebhookBody(obsBody, webhookSecret, now);
    const obsRes = await fetch(`${baseUrl}/api/webhook/payment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Gateway-Event': 'OBSERVED_SUCCESS',
        'X-Gateway-Delivery-Id': obsId,
        'X-Gateway-Timestamp': String(now),
        'X-Gateway-Signature': obsSig.signature,
        'X-Gateway-Signature-V2': obsSig.signatureV2
      },
      body: obsBody
    });
    assert.equal(obsRes.status, 200);
    const obsJson = await obsRes.json();
    assert.equal(obsJson.paid, false);
    assert.equal(db.getOrder(created.orderId).status, 'unpaid');

    // 6. Wrong amount in webhook must fail (400)
    const wrongAmtId = crypto.randomUUID();
    const wrongAmtBody = JSON.stringify({
      event: 'RECONCILED',
      settlementState: 'RECONCILED',
      method: 'UPI',
      orderId: created.orderId,
      paymentId: 'youpi-pay-uuid-001',
      amount: '1.00',
      amountPaise: 100,
      currency: 'INR',
      deliveryId: wrongAmtId,
      timestamp: now
    });
    const wrongSig = signWebhookBody(wrongAmtBody, webhookSecret, now);
    const wrongRes = await fetch(`${baseUrl}/api/webhook/payment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Gateway-Signature': wrongSig.signature,
        'X-Gateway-Signature-V2': wrongSig.signatureV2,
        'X-Gateway-Timestamp': String(now),
        'X-Gateway-Delivery-Id': wrongAmtId
      },
      body: wrongAmtBody
    });
    assert.equal(wrongRes.status, 400);

    // 7. Valid RECONCILED webhook transitions order to paid
    const recDeliveryId = crypto.randomUUID();
    const recBody = JSON.stringify({
      event: 'RECONCILED',
      settlementState: 'RECONCILED',
      method: 'UPI',
      orderId: created.orderId,
      paymentId: 'youpi-pay-uuid-001',
      amount: '10.00',
      amountPaise: 1000,
      currency: 'INR',
      utr: '123456789012',
      deliveryId: recDeliveryId,
      timestamp: now
    });
    const recSig = signWebhookBody(recBody, webhookSecret, now);
    const recHeaders = {
      'Content-Type': 'application/json',
      'X-Gateway-Event': 'RECONCILED',
      'X-Gateway-Delivery-Id': recDeliveryId,
      'X-Gateway-Timestamp': String(now),
      'X-Gateway-Signature': recSig.signature,
      'X-Gateway-Signature-V2': recSig.signatureV2
    };

    const recRes1 = await fetch(`${baseUrl}/api/webhook/payment`, {
      method: 'POST',
      headers: recHeaders,
      body: recBody
    });
    assert.equal(recRes1.status, 200);
    const recJson1 = await recRes1.json();
    assert.equal(recJson1.paid, true);
    assert.equal(recJson1.duplicate, false);
    assert.equal(recJson1.orderStatus, 'paid');

    // 8. Exact retry (same deliveryId) is idempotent
    const recRes2 = await fetch(`${baseUrl}/api/webhook/payment`, {
      method: 'POST',
      headers: recHeaders,
      body: recBody
    });
    assert.equal(recRes2.status, 200);
    const recJson2 = await recRes2.json();
    assert.equal(recJson2.paid, false);
    assert.equal(recJson2.duplicate, true);

    // 9. Even a NEW deliveryId after printing/deletion NEVER re-triggers paid/printing!
    db.claimJobForFileDownload(created.orderId);
    db.markJobPrintedThenDeleted(created.orderId);
    const replayId = crypto.randomUUID();
    const replayBody = JSON.stringify({
      event: 'RECONCILED',
      settlementState: 'RECONCILED',
      method: 'UPI',
      orderId: created.orderId,
      paymentId: 'youpi-pay-uuid-001',
      amount: '10.00',
      amountPaise: 1000,
      currency: 'INR',
      utr: '123456789012',
      deliveryId: replayId,
      timestamp: now
    });
    const replaySig = signWebhookBody(replayBody, webhookSecret, now);
    const recRes3 = await fetch(`${baseUrl}/api/webhook/payment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Gateway-Event': 'RECONCILED',
        'X-Gateway-Delivery-Id': replayId,
        'X-Gateway-Timestamp': String(now),
        'X-Gateway-Signature': replaySig.signature,
        'X-Gateway-Signature-V2': replaySig.signatureV2
      },
      body: replayBody
    });
    assert.equal(recRes3.status, 200);
    const recJson3 = await recRes3.json();
    assert.equal(recJson3.paid, false);
    assert.equal(recJson3.duplicate, true);
    assert.equal(db.getOrder(created.orderId).status, 'deleted');
  } finally {
    server.close();
    fakeYoupi.server.close();
    db.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('YOUPI_ACCEPT_OBSERVED_SUCCESS=true permits instant print on OBSERVED_SUCCESS', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'youpi-obs-test-'));
  const webhookSecret = 'whsec_obs_secret_0123456789abcdef';
  const config = getConfig({
    NODE_ENV: 'test',
    DB_PATH: path.join(tmpRoot, 'test.sqlite'),
    UPLOAD_TMP_DIR: path.join(tmpRoot, 'uploads'),
    PAYMENT_MODE: 'youpi',
    DEFAULT_BW_PRICE_INR: '5',
    YOUPI_MERCHANT_ID: '00000000-0000-0000-0000-000000000001',
    YOUPI_MERCHANT_KEY: 'key',
    YOUPI_WEBHOOK_SECRET: webhookSecret,
    YOUPI_ACCEPT_OBSERVED_SUCCESS: 'true'
  });

  const { app, db } = createApp(config);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const form = new FormData();
    form.append('file', new Blob([await makePdfBuf()], { type: 'application/pdf' }), 'doc.pdf');
    form.append('docType', 'pan');
    form.append('copies', '1');
    form.append('colorMode', 'bw');

    const created = await (await fetch(`${baseUrl}/api/orders`, { method: 'POST', body: form })).json();
    const now = Date.now();
    const deliveryId = crypto.randomUUID();
    const body = JSON.stringify({
      event: 'OBSERVED_SUCCESS',
      settlementState: 'NOT_RECONCILED',
      method: 'UPI',
      orderId: created.orderId,
      amount: '5.00',
      amountPaise: 500,
      currency: 'INR',
      utr: '555666777888',
      deliveryId,
      timestamp: now
    });
    const sig = signWebhookBody(body, webhookSecret, now);
    const res = await fetch(`${baseUrl}/api/webhook/payment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Gateway-Event': 'OBSERVED_SUCCESS',
        'X-Gateway-Delivery-Id': deliveryId,
        'X-Gateway-Timestamp': String(now),
        'X-Gateway-Signature': sig.signature,
        'X-Gateway-Signature-V2': sig.signatureV2
      },
      body
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.paid, true);
    assert.equal(json.orderStatus, 'paid');
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
