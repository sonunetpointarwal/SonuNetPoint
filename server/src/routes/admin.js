import express from 'express';
import bcrypt from 'bcryptjs';
import { ORDER_STATES } from '../services/orderState.js';
import { runCleanupPass } from '../services/cleanup.js';

export function createAdminRoutes({
  db,
  fileStore,
  config,
  requireAdminAuth,
  requireAdminCsrf,
  authenticateAdminRequest,
  issueAdminSession,
  revokeCurrentSession
}) {
  const router = express.Router();
  const protectWrite = [requireAdminAuth, requireAdminCsrf];

  router.post('/login', async (req, res) => {
    try {
      const totalAdmins = db.countAdminUsers();
      if (totalAdmins === 0) {
        return res.status(503).json({
          error: 'Admin user not initialized. Run npm run seed-admin first.'
        });
      }

      const username = String(req.body?.username || config.adminUsername || 'admin').trim();
      const password = req.body?.password;
      if (!username || typeof password !== 'string' || !password) {
        return res.status(401).json({ error: 'Invalid username or password.' });
      }

      const user = db.getAdminByUsername(username);
      if (!user) {
        // Perform dummy hash verify to reduce username enumeration timing delta
        await bcrypt.compare(password, '$2b$12$invalidhashpaddingstring000000000000000000000000000000');
        return res.status(401).json({ error: 'Invalid username or password.' });
      }

      const valid = await bcrypt.compare(password, user.password_hash);
      if (!valid) {
        return res.status(401).json({ error: 'Invalid username or password.' });
      }

      const session = issueAdminSession(res, { userId: user.id, req });
      return res.json({
        authenticated: true,
        username: user.username,
        csrfToken: session.csrfToken,
        expiresAt: session.expiresAt
      });
    } catch {
      return res.status(500).json({ error: 'Unable to sign in right now.' });
    }
  });

  router.post('/logout', (req, res) => {
    const admin = authenticateAdminRequest(req);
    if (admin) {
      const origin = req.headers.origin;
      const reqOrigin = `${req.protocol}://${req.get('host')}`;
      if (origin && origin !== reqOrigin && !config.allowedOrigins.includes(origin)) {
        return res.status(403).json({ error: 'Cross-site origin denied' });
      }
      const csrf = req.headers['x-csrf-token'];
      if (csrf && csrf !== admin.csrfToken) {
        return res.status(403).json({ error: 'Invalid CSRF token' });
      }
    }
    revokeCurrentSession(req, res);
    return res.json({ authenticated: false });
  });

  router.get('/session', (req, res) => {
    const admin = authenticateAdminRequest(req);
    if (!admin) {
      return res.json({ authenticated: false });
    }
    return res.json({
      authenticated: true,
      username: admin.username,
      csrfToken: admin.csrfToken
    });
  });

  // Never returns file_path or any document content
  router.get('/orders', requireAdminAuth, (req, res) => {
    const statusFilter = req.query.status ? String(req.query.status) : null;
    const orders = db.listOrdersForAdmin({ limit: 150, status: statusFilter }).map((o) => ({
      orderId: o.id,
      status: o.status,
      amountInr: (o.amount_paise / 100).toFixed(2),
      amountPaise: o.amount_paise,
      docType: o.doc_type,
      copies: o.copies,
      colorMode: o.color_mode,
      paymentStatus: o.payment_status,
      paymentUtr: o.payment_utr,
      createdAt: o.created_at,
      paidAt: o.paid_at,
      printedAt: o.printed_at,
      deletedAt: o.deleted_at,
      refundedAt: o.refunded_at,
      failureReason: o.failure_reason,
      adminNotified: Boolean(o.admin_notified)
    }));

    const alerts = db.listAdminAlerts(true);
    res.json({ orders, alerts });
  });

  router.get('/earnings', requireAdminAuth, (req, res) => {
    const summary = db.getTodaySummary();
    const daily = db.getDailyEarnings(14).map((d) => ({
      day: d.day,
      orderCount: d.order_count,
      totalPaise: d.total_paise,
      totalInr: (d.total_paise / 100).toFixed(2)
    }));
    const settings = db.getSettings();
    res.json({
      summary: {
        ...summary,
        todayEarningsInr: (summary.todayEarningsPaise / 100).toFixed(2)
      },
      daily,
      prices: {
        bwPriceInr: settings.bwPricePaise / 100,
        colorPriceInr: settings.colorPricePaise / 100,
        cafeName: settings.cafeName
      }
    });
  });

  router.put('/prices', ...protectWrite, (req, res) => {
    const bwInr = Number(req.body?.bwPriceInr);
    const colorInr = Number(req.body?.colorPriceInr);
    const cafeName = req.body?.cafeName !== undefined ? String(req.body.cafeName).trim().slice(0, 60) : undefined;

    if (!Number.isFinite(bwInr) || bwInr < 1 || bwInr > 500) {
      return res.status(400).json({ error: 'B/W price must be between ₹1 and ₹500.' });
    }
    if (!Number.isFinite(colorInr) || colorInr < 1 || colorInr > 1000) {
      return res.status(400).json({ error: 'Colour price must be between ₹1 and ₹1000.' });
    }

    const updated = db.updatePrices({
      bwPricePaise: Math.round(bwInr * 100),
      colorPricePaise: Math.round(colorInr * 100),
      cafeName: cafeName || undefined
    });

    return res.json({
      bwPriceInr: updated.bwPricePaise / 100,
      colorPriceInr: updated.colorPricePaise / 100,
      cafeName: updated.cafeName
    });
  });

  router.post('/orders/:id/retry', ...protectWrite, (req, res) => {
    const order = db.getOrder(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found.' });

    if (order.status !== ORDER_STATES.FAILED && order.status !== ORDER_STATES.PRINTING) {
      return res.status(409).json({ error: `Cannot retry order in status '${order.status}'.` });
    }
    if (!order.file_path || !fileStore.exists(order.file_path)) {
      return res.status(410).json({ error: 'Document file is no longer available on disk.' });
    }

    const updated = db.transitionOrder(order.id, ORDER_STATES.PAID, {
      failureReason: null
    });
    return res.json({ orderId: updated.id, status: updated.status });
  });

  router.post('/orders/:id/refund', ...protectWrite, async (req, res) => {
    const order = db.getOrder(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found.' });

    if (order.status === ORDER_STATES.DELETED) {
      return res.status(409).json({ error: 'Order already deleted.' });
    }

    if (order.file_path) {
      await fileStore.deleteFile(order.file_path);
    }

    const now = new Date().toISOString();
    const updated = db.transitionOrder(order.id, ORDER_STATES.DELETED, {
      filePath: null,
      deletedAt: now,
      refundedAt: now,
      failureReason: order.failure_reason || 'Refunded / cancelled by admin'
    });
    return res.json({ orderId: updated.id, status: updated.status, refundedAt: updated.refunded_at });
  });

  router.post('/alerts/:id/resolve', ...protectWrite, (req, res) => {
    db.resolveAdminAlert(Number(req.params.id));
    res.json({ resolved: true });
  });

  router.post('/cleanup', ...protectWrite, async (req, res) => {
    const result = await runCleanupPass(db, fileStore, config);
    res.json(result);
  });

  return router;
}
