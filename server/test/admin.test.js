import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { seedAdminFromConfig } from '../src/scripts/seed-admin.js';
import { ORDER_STATES } from '../src/services/orderState.js';

async function makePdf() {
  const doc = await PDFDocument.create();
  doc.addPage([595.28, 841.89]);
  return Buffer.from(await doc.save());
}

test('Hidden admin stealth 404s, robots/noindex, bcrypt+CSRF auth, price update, earnings, retry, refund/delete, and privacy', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-test-'));
  const config = getConfig({
    NODE_ENV: 'test',
    DB_PATH: path.join(tmpRoot, 'test.sqlite'),
    UPLOAD_TMP_DIR: path.join(tmpRoot, 'uploads'),
    PUBLIC_UPLOADS_DIR: path.join(tmpRoot, 'public_uploads'),
    AGENT_SECRET: 'agent-secret-0123456789abcdef012345',
    ADMIN_PATH: '/sn-hidden-test-99',
    ADMIN_USERNAME: 'owner',
    ADMIN_PASSWORD: 'MyStrongCafePassword!99',
    ADMIN_SESSION_SECRET: 'admin-session-secret-0123456789abcdef',
    PAYMENT_MODE: 'mock',
    YOUPI_WEBHOOK_SECRET: 'whsec-test-0123456789'
  });

  const { app, db, fileStore } = createApp(config);
  await seedAdminFromConfig(db, config);

  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const adminApi = `${baseUrl}${config.adminApiPath}`;

  try {
    // 0. Guessed admin URLs MUST return normal 404, robots.txt must Disallow secret path, secret page must be noindex
    for (const guessed of ['/admin', '/admin/', '/api/admin/orders', '/api/admin/login', '/wp-admin']) {
      const r = await fetch(`${baseUrl}${guessed}`);
      assert.equal(r.status, 404, `Guessed admin route ${guessed} should return 404`);
    }

    const robotsRes = await fetch(`${baseUrl}/robots.txt`);
    const robotsTxt = await robotsRes.text();
    assert.ok(robotsTxt.includes(`Disallow: ${config.adminPath}`));

    const secretPageRes = await fetch(`${baseUrl}${config.adminPath}`);
    assert.equal(secretPageRes.status, 200);
    assert.match(secretPageRes.headers.get('x-robots-tag') || '', /noindex/i);
    const secretHtml = await secretPageRes.text();
    assert.ok(secretHtml.includes('noindex, nofollow'));

    // 1. Unauthenticated admin requests are rejected
    const unauth = await fetch(`${adminApi}/orders`);
    assert.equal(unauth.status, 401);

    const wrongLogin = await fetch(`${adminApi}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: config.adminUsername, password: 'wrong' })
    });
    assert.equal(wrongLogin.status, 401);

    // 2. Valid bcrypt login returns HttpOnly session cookie + CSRF token
    const loginRes = await fetch(`${adminApi}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: config.adminUsername, password: config.adminPassword })
    });
    assert.equal(loginRes.status, 200);
    const loginData = await loginRes.json();
    assert.equal(loginData.authenticated, true);
    assert.ok(loginData.csrfToken);

    const rawCookie = loginRes.headers.get('set-cookie');
    assert.ok(rawCookie && rawCookie.includes('sn_admin_session='));
    assert.ok(rawCookie.includes('HttpOnly'));
    assert.ok(rawCookie.includes('SameSite=Strict'));
    const cookieHeader = rawCookie.split(';')[0];

    // 2b. Missing CSRF token on mutating request MUST fail with 403
    const noCsrfRes = await fetch(`${adminApi}/prices`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ bwPriceInr: 10, colorPriceInr: 25 })
    });
    assert.equal(noCsrfRes.status, 403);

    // 3. Update prices via admin with valid CSRF token
    const priceRes = await fetch(`${adminApi}/prices`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader,
        'X-CSRF-Token': loginData.csrfToken
      },
      body: JSON.stringify({ bwPriceInr: 10, colorPriceInr: 25, cafeName: 'Sonu Cyber Cafe' })
    });
    assert.equal(priceRes.status, 200);

    const pubCfg = await (await fetch(`${baseUrl}/api/config`)).json();
    assert.equal(pubCfg.bwPriceInr, 10);
    assert.equal(pubCfg.colorPriceInr, 25);
    assert.equal(pubCfg.cafeName, 'Sonu Cyber Cafe');

    // 4. New order uses updated prices
    const form = new FormData();
    form.append('file', new Blob([await makePdf()], { type: 'application/pdf' }), 'aadhaar.pdf');
    form.append('docType', 'aadhaar');
    form.append('copies', '2');
    form.append('colorMode', 'bw');

    const created = await (await fetch(`${baseUrl}/api/orders`, { method: 'POST', body: form })).json();
    assert.equal(created.amountPaise, 2000); // 2 * ₹10

    await fetch(`${baseUrl}/api/orders/${created.orderId}/pay`, { method: 'POST' });
    await fetch(`${baseUrl}/api/orders/${created.orderId}/mock-pay`, { method: 'POST' });

    // Check earnings reflects paid order
    const earnData = await (await fetch(`${adminApi}/earnings`, {
      headers: { Cookie: cookieHeader }
    })).json();
    assert.equal(earnData.summary.todayOrders, 1);
    assert.equal(earnData.summary.todayEarningsPaise, 2000);

    // Simulate failed print via agent
    await fetch(`${baseUrl}/api/agent/jobs/${created.orderId}/file`, {
      headers: { 'X-Agent-Secret': config.agentSecret }
    });
    await fetch(`${baseUrl}/api/agent/jobs/${created.orderId}/fail`, {
      method: 'POST',
      headers: { 'X-Agent-Secret': config.agentSecret, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Out of paper' })
    });

    // Orders list must NOT expose file_path or document contents
    const ordersList = await (await fetch(`${adminApi}/orders`, {
      headers: { Cookie: cookieHeader }
    })).json();
    assert.equal(ordersList.orders.length, 1);
    assert.equal(ordersList.orders[0].status, ORDER_STATES.FAILED);
    assert.equal('file_path' in ordersList.orders[0], false);
    assert.equal('filePath' in ordersList.orders[0], false);
    assert.ok(ordersList.alerts.length >= 1);

    // Retry puts job back to paid so agent picks it up again
    const retryRes = await fetch(`${adminApi}/orders/${created.orderId}/retry`, {
      method: 'POST',
      headers: { Cookie: cookieHeader, 'X-CSRF-Token': loginData.csrfToken }
    });
    assert.equal(retryRes.status, 200);
    assert.equal((await retryRes.json()).status, ORDER_STATES.PAID);

    // Fail again then test Refund & Delete
    await fetch(`${baseUrl}/api/agent/jobs/${created.orderId}/fail`, {
      method: 'POST',
      headers: { 'X-Agent-Secret': config.agentSecret, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Hardware down' })
    });
    const fileBeforeRefund = db.getOrder(created.orderId).file_path;
    assert.ok(fileStore.exists(fileBeforeRefund));

    const refundRes = await fetch(`${adminApi}/orders/${created.orderId}/refund`, {
      method: 'POST',
      headers: { Cookie: cookieHeader, 'X-CSRF-Token': loginData.csrfToken }
    });
    assert.equal(refundRes.status, 200);
    const refundedOrder = db.getOrder(created.orderId);
    assert.equal(refundedOrder.status, ORDER_STATES.DELETED);
    assert.ok(refundedOrder.refunded_at);
    assert.equal(fileStore.exists(fileBeforeRefund), false);

    // Refunded order is excluded from earnings
    const earnAfterRefund = await (await fetch(`${adminApi}/earnings`, {
      headers: { Cookie: cookieHeader }
    })).json();
    assert.equal(earnAfterRefund.summary.todayEarningsPaise, 0);

    // 5. Logout revokes session so old cookie no longer works
    const logoutRes = await fetch(`${adminApi}/logout`, {
      method: 'POST',
      headers: { Cookie: cookieHeader, 'X-CSRF-Token': loginData.csrfToken }
    });
    assert.equal(logoutRes.status, 200);
    const afterLogout = await fetch(`${adminApi}/orders`, {
      headers: { Cookie: cookieHeader }
    });
    assert.equal(afterLogout.status, 401);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
