import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getConfig, validateProductionConfig } from '../src/config.js';
import { createApp } from '../src/app.js';

async function makePdfBuf() {
  const doc = await PDFDocument.create();
  doc.addPage([595.28, 841.89]);
  return Buffer.from(await doc.save());
}

test('Razorpay /api/create-order, HMAC /api/verify-payment, idempotency, and /print checkout HTML', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'razorpay-test-'));
  const keyId = 'rzp_test_sonunet12345';
  const keySecret = 'rzp_secret_sonunet_9876543210';
  const createdRzpOrders = [];
  let seq = 1;

  const razorpayClientFactory = ({ key_id, key_secret }) => {
    assert.equal(key_id, keyId);
    assert.equal(key_secret, keySecret);
    return {
      orders: {
        create: async (payload) => {
          createdRzpOrders.push(payload);
          return {
            id: `order_RzpTest00${seq++}`,
            entity: 'order',
            amount: payload.amount,
            currency: payload.currency,
            receipt: payload.receipt,
            status: 'created'
          };
        }
      }
    };
  };

  const config = getConfig({
    NODE_ENV: 'production',
    PUBLIC_URL: 'https://sonu-net-point.onrender.com',
    TRUST_PROXY: 'true',
    DB_PATH: path.join(tmpRoot, 'test.sqlite'),
    UPLOAD_TMP_DIR: path.join(tmpRoot, 'uploads'),
    PUBLIC_UPLOADS_DIR: path.join(tmpRoot, 'pub_uploads'),
    AGENT_SECRET: 'prod-agent-secret-0123456789abcdef',
    ADMIN_PATH: '/sn-panel-x7k2',
    ADMIN_USERNAME: 'owner',
    ADMIN_PASSWORD: 'StrongPassword99',
    ADMIN_SESSION_SECRET: 'prod-session-secret-0123456789abcdef',
    PAYMENT_MODE: 'razorpay',
    DEFAULT_BW_PRICE_INR: '10',
    DEFAULT_COLOR_PRICE_INR: '15',
    RAZORPAY_KEY_ID: keyId,
    RAZORPAY_KEY_SECRET: keySecret
  });

  validateProductionConfig(config);

  const { app, db } = createApp(config, { razorpayClientFactory });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const httpsHeaders = { 'X-Forwarded-Proto': 'https' };

  try {
    // 1. /api/config exposes razorpay paymentMode cleanly without keySecret
    const cfgRes = await fetch(`${baseUrl}/api/config`, { headers: httpsHeaders });
    assert.equal(cfgRes.status, 200);
    const cfgJson = await cfgRes.json();
    assert.equal(cfgJson.paymentMode, 'razorpay');
    assert.equal(cfgJson.razorpayEnabled, true);
    assert.equal(cfgJson.bwPriceInr, 10);
    assert.equal(cfgJson.colorPriceInr, 15);
    assert.deepEqual(cfgJson.photoPricesInr, { '4r_6': 30, '4r_12': 50, '4r_full': 50, 'full_a4': 120 });
    assert.equal(cfgJson.razorpayKeySecret, undefined);

    // 2. /print page loads checkout.razorpay.com + includes original printable document container + sets CSP
    const printRes = await fetch(`${baseUrl}/print`, { headers: httpsHeaders });
    assert.equal(printRes.status, 200);
    const cspHeader = printRes.headers.get('content-security-policy') || '';
    assert.match(cspHeader, /checkout\.razorpay\.com/);
    assert.match(cspHeader, /frame-src[^;]*blob:/);
    const printHtml = await printRes.text();
    assert.match(printHtml, /<script src="https:\/\/checkout\.razorpay\.com\/v1\/checkout\.js"><\/script>/);
    assert.match(printHtml, /Payment Successful/);
    assert.match(printHtml, /Printing\.\.\./);
    assert.match(printHtml, /Print Successful/);
    assert.match(printHtml, /Data Deleted/);
    assert.match(printHtml, /id="btn-retry-print"/);
    assert.match(printHtml, /id="btn-new-print"/);
    assert.match(printHtml, /Print Another Document \/ Back to Start/);
    assert.match(printHtml, /PDF &amp; Single Image Page/);
    const idxAadhaar = printHtml.indexOf('value="aadhaar"');
    const idxSingle = printHtml.indexOf('value="single_page"');
    const idxPan = printHtml.indexOf('value="pan"');
    assert.ok(idxAadhaar > 0 && idxSingle > idxAadhaar && idxPan > idxSingle, 'Doc card order: Aadhaar -> PDF & Single Image -> PAN');
    for (const preset of ['4r_6', '4r_12', '4r_full', 'full_a4']) {
      assert.ok(printHtml.includes(`value="${preset}"`), `Missing photo layout preset ${preset}`);
    }
    assert.doesNotMatch(printHtml, /passport_1|passport_30|postcard_1/);
    assert.match(printHtml, /id="photo-color-lock-note"/);
    assert.match(printHtml, /id="btn-copy-plus"/);
    assert.match(printHtml, /id="btn-copy-minus"/);
    assert.match(printHtml, /id="copy-custom-val"/);
    assert.doesNotMatch(
      printHtml,
      /id="printable-doc-panel"|id="btn-print-document"|Print Document Again|id="payment-receipt"|PAID VIA UPI|id="mock-pay-panel"|id="btn-youpi-checkout"|id="btn-upi-intent"|id="upi-qr-box"/
    );

    // 2b. Photo Print orders ALWAYS enforce Colour mode and exact 4R / A4 preset pricing even if 'bw' sent
    const photoExpectations = [
      { layout: '4r_6', paise: 3000, inr: '30.00' },
      { layout: '4r_12', paise: 5000, inr: '50.00' },
      { layout: '4r_full', paise: 5000, inr: '50.00' },
      { layout: 'full_a4', paise: 12000, inr: '120.00' }
    ];
    for (const exp of photoExpectations) {
      const photoForm = new FormData();
      photoForm.append('file', new Blob([await makePdfBuf()], { type: 'application/pdf' }), 'photo.pdf');
      photoForm.append('docType', 'photo');
      photoForm.append('photoLayout', exp.layout);
      photoForm.append('copies', '1');
      photoForm.append('colorMode', 'bw');
      const photoOrderRes = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: httpsHeaders,
        body: photoForm
      });
      assert.equal(photoOrderRes.status, 201);
      const photoOrder = await photoOrderRes.json();
      assert.equal(photoOrder.amountPaise, exp.paise);
      assert.equal(photoOrder.amount, exp.inr);
      assert.equal(photoOrder.colorMode, 'color');
      assert.equal(photoOrder.photoLayout, exp.layout);
    }

    // 3. Create print order with 7 copies (7 * ₹10.00 B/W = ₹70.00 = 7000 paise)
    const multiCopyForm = new FormData();
    multiCopyForm.append('file', new Blob([await makePdfBuf()], { type: 'application/pdf' }), 'multi.pdf');
    multiCopyForm.append('docType', 'aadhaar');
    multiCopyForm.append('copies', '7');
    multiCopyForm.append('colorMode', 'bw');
    const multiRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: httpsHeaders,
      body: multiCopyForm
    });
    assert.equal(multiRes.status, 201);
    const multiOrder = await multiRes.json();
    assert.equal(multiOrder.copies, 7);
    assert.equal(multiOrder.amountPaise, 7000);

    // 4. Create print order (1 copy B/W = ₹10.00 = 1000 paise)
    const form = new FormData();
    form.append('file', new Blob([await makePdfBuf()], { type: 'application/pdf' }), 'card.pdf');
    form.append('docType', 'aadhaar');
    form.append('copies', '1');
    form.append('colorMode', 'bw');

    const orderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: httpsHeaders,
      body: form
    });
    assert.equal(orderRes.status, 201);
    const localOrder = await orderRes.json();
    assert.equal(localOrder.amountPaise, 1000);

    // 4. POST /api/create-order uses authoritative DB amount and ignores spoofed client amount
    const rzpOrderRes = await fetch(`${baseUrl}/api/create-order`, {
      method: 'POST',
      headers: { ...httpsHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: localOrder.orderId, amount: 1 })
    });
    assert.equal(rzpOrderRes.status, 200);
    const rzpOrderData = await rzpOrderRes.json();
    assert.equal(rzpOrderData.order_id, 'order_RzpTest001');
    assert.equal(rzpOrderData.amount, 1000);
    assert.equal(rzpOrderData.key_id, keyId);
    assert.equal(rzpOrderData.localOrderId, localOrder.orderId);
    assert.equal(createdRzpOrders[0].amount, 1000);
    assert.equal(createdRzpOrders[0].currency, 'INR');

    // 5. Direct amount create-order creates amount * 100 paise
    const directRes = await fetch(`${baseUrl}/api/create-order`, {
      method: 'POST',
      headers: { ...httpsHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 15 })
    });
    assert.equal(directRes.status, 200);
    const directData = await directRes.json();
    assert.equal(directData.order_id, 'order_RzpTest002');
    assert.equal(directData.amount, 1500);
    assert.equal(directData.key_id, keyId);

    // 6. Tampered HMAC-SHA256 signature must be rejected and leave order unpaid
    const paymentId = 'pay_RzpUpiTest999';
    const badVerify = await fetch(`${baseUrl}/api/verify-payment`, {
      method: 'POST',
      headers: { ...httpsHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        razorpay_order_id: rzpOrderData.order_id,
        razorpay_payment_id: paymentId,
        razorpay_signature: '0'.repeat(64)
      })
    });
    assert.equal(badVerify.status, 400);
    const badJson = await badVerify.json();
    assert.equal(badJson.verified, false);
    assert.equal(db.getOrder(localOrder.orderId).status, 'unpaid');

    // 7. Valid HMAC-SHA256 verifies and marks local order paid (even looked up only by razorpay_order_id)
    const validSig = crypto
      .createHmac('sha256', keySecret)
      .update(`${rzpOrderData.order_id}|${paymentId}`)
      .digest('hex');

    const okVerify1 = await fetch(`${baseUrl}/api/verify-payment`, {
      method: 'POST',
      headers: { ...httpsHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        razorpay_order_id: rzpOrderData.order_id,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig
      })
    });
    assert.equal(okVerify1.status, 200);
    const okJson1 = await okVerify1.json();
    assert.equal(okJson1.verified, true);
    assert.equal(okJson1.paid, true);
    assert.equal(okJson1.duplicate, false);
    assert.equal(okJson1.orderId, localOrder.orderId);
    assert.equal(okJson1.razorpayPaymentId, paymentId);
    assert.equal(okJson1.status, 'paid');

    const dbOrder = db.getOrder(localOrder.orderId);
    assert.equal(dbOrder.status, 'paid');
    assert.equal(dbOrder.payment_id, paymentId);
    assert.equal(dbOrder.payment_status, 'PAID_VIA_UPI');

    // 8. Re-submitting verify-payment is idempotent
    const okVerify2 = await fetch(`${baseUrl}/api/verify-payment`, {
      method: 'POST',
      headers: { ...httpsHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        razorpay_order_id: rzpOrderData.order_id,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig,
        orderId: localOrder.orderId
      })
    });
    assert.equal(okVerify2.status, 200);
    const okJson2 = await okVerify2.json();
    assert.equal(okJson2.verified, true);
    assert.equal(okJson2.paid, true);
    assert.equal(okJson2.duplicate, true);

    // 9. Retry endpoint rejects non-failed orders (409), allows failed -> paid only, and blocks retry after printed/deleted
    const retryPaidTry = await fetch(`${baseUrl}/api/orders/${localOrder.orderId}/retry`, {
      method: 'POST',
      headers: httpsHeaders
    });
    assert.equal(retryPaidTry.status, 409);

    const agentHeaders = { ...httpsHeaders, 'X-Agent-Secret': config.agentSecret };
    const claimRes = await fetch(`${baseUrl}/api/agent/jobs/${localOrder.orderId}/file`, { headers: agentHeaders });
    assert.equal(claimRes.status, 200);
    const failRes = await fetch(`${baseUrl}/api/agent/jobs/${localOrder.orderId}/fail`, {
      method: 'POST',
      headers: { ...agentHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Printer offline' })
    });
    assert.equal(failRes.status, 200);
    assert.equal(db.getOrder(localOrder.orderId).status, 'failed');

    const retryOk = await fetch(`${baseUrl}/api/orders/${localOrder.orderId}/retry`, {
      method: 'POST',
      headers: httpsHeaders
    });
    assert.equal(retryOk.status, 200);
    const retryJson = await retryOk.json();
    assert.equal(retryJson.status, 'paid');

    const claimAgain = await fetch(`${baseUrl}/api/agent/jobs/${localOrder.orderId}/file`, { headers: agentHeaders });
    assert.equal(claimAgain.status, 200);
    const doneRes = await fetch(`${baseUrl}/api/agent/jobs/${localOrder.orderId}/done`, {
      method: 'POST',
      headers: agentHeaders
    });
    assert.equal(doneRes.status, 200);
    assert.equal(db.getOrder(localOrder.orderId).status, 'deleted');

    const retryDeletedTry = await fetch(`${baseUrl}/api/orders/${localOrder.orderId}/retry`, {
      method: 'POST',
      headers: httpsHeaders
    });
    assert.equal(retryDeletedTry.status, 409);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
