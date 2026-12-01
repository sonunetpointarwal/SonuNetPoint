import crypto from 'node:crypto';
import express from 'express';
import {
  VALID_DOC_TYPES,
  VALID_COLOR_MODES,
  VALID_SIZE_MODES,
  calculateOrderAmountPaise,
  paiseToRupeesString
} from '../services/pricing.js';
import { normalizeUploadToPdf } from '../services/pdfService.js';
import { createPaymentSession, signWebhookBody } from '../services/paymentGateway.js';

export function createOrderRoutes({ db, fileStore, config, uploadMiddleware, processWebhookEvent }) {
  const router = express.Router();

  router.get('/config', (req, res) => {
    const settings = db.getSettings();
    res.json({
      bwPriceInr: settings.bwPricePaise / 100,
      colorPriceInr: settings.colorPricePaise / 100,
      bwPricePaise: settings.bwPricePaise,
      colorPricePaise: settings.colorPricePaise,
      cafeName: settings.cafeName,
      paymentMode: config.paymentMode
    });
  });

  router.post('/orders', uploadMiddleware, async (req, res) => {
    try {
      if (!req.file || !req.file.buffer) {
        return res.status(400).json({ error: 'Document file is required.' });
      }

      const docType = String(req.body.docType || 'aadhaar').trim();
      const copies = Number.parseInt(req.body.copies || '1', 10);
      const colorMode = String(req.body.colorMode || 'bw').trim();
      const sizeMode = String(req.body.sizeMode || 'actual').trim();

      if (!VALID_DOC_TYPES.has(docType)) {
        return res.status(400).json({ error: 'Invalid document type.' });
      }
      if (!VALID_COLOR_MODES.has(colorMode)) {
        return res.status(400).json({ error: 'Invalid color mode.' });
      }
      if (!VALID_SIZE_MODES.has(sizeMode)) {
        return res.status(400).json({ error: 'Invalid size mode.' });
      }

      const { pdfBuffer, pageCount } = await normalizeUploadToPdf(req.file.buffer);
      const settings = db.getSettings();
      const amountPaise = calculateOrderAmountPaise({
        copies,
        pages: pageCount,
        colorMode,
        bwPricePaise: settings.bwPricePaise,
        colorPricePaise: settings.colorPricePaise
      });

      const filePath = await fileStore.savePdfBuffer(pdfBuffer);
      const orderId = `ORD-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      let order;
      try {
        order = db.createOrder({
          id: orderId,
          amountPaise,
          docType,
          copies,
          colorMode,
          sizeMode,
          filePath
        });
      } catch (dbErr) {
        await fileStore.deleteFile(filePath);
        throw dbErr;
      }

      return res.status(201).json({
        orderId: order.id,
        status: order.status,
        amount: paiseToRupeesString(order.amount_paise),
        amountPaise: order.amount_paise,
        currency: order.currency,
        pages: pageCount,
        copies: order.copies,
        colorMode: order.color_mode
      });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Failed to create order.' });
    }
  });

  router.post('/create-payment', async (req, res) => {
    try {
      const orderId = String(req.body?.orderId || '').trim();
      if (!orderId) return res.status(400).json({ error: 'orderId is required.' });
      const order = db.getOrder(orderId);
      if (!order) return res.status(404).json({ error: 'Order not found.' });
      if (order.status !== 'unpaid') {
        return res.status(409).json({ error: `Order cannot be paid in status '${order.status}'.`, status: order.status });
      }
      const session = await createPaymentSession(order, config);
      db.setOrderPaymentInfo(order.id, {
        paymentId: session.paymentId,
        paymentStatus: session.status
      });
      return res.json(session);
    } catch (err) {
      return res.status(502).json({ error: err.message || 'Unable to initiate payment.' });
    }
  });

  router.post('/orders/:id/pay', async (req, res) => {
    try {
      const order = db.getOrder(req.params.id);
      if (!order) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      if (order.status !== 'unpaid') {
        return res.status(409).json({
          error: `Order cannot be paid in status '${order.status}'.`,
          status: order.status
        });
      }

      const session = await createPaymentSession(order, config);
      db.setOrderPaymentInfo(order.id, {
        paymentId: session.paymentId,
        paymentStatus: session.status
      });

      return res.json(session);
    } catch (err) {
      return res.status(502).json({ error: err.message || 'Unable to initiate payment.' });
    }
  });

  // Mock payment test trigger — strictly disabled when PAYMENT_MODE !== 'mock'
  router.post('/orders/:id/mock-pay', async (req, res) => {
    if (config.paymentMode !== 'mock') {
      return res.status(403).json({ error: 'Mock payment endpoint is disabled in live gateway mode.' });
    }
    const order = db.getOrder(req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const secret = config.youpiWebhookSecret || config.adminSessionSecret;
    const timestamp = Date.now();
    const deliveryId = crypto.randomUUID();
    const payload = {
      event: 'RECONCILED',
      settlementState: 'RECONCILED',
      method: 'UPI',
      orderId: order.id,
      paymentId: order.payment_id || `mock_pay_${order.id}`,
      amount: paiseToRupeesString(order.amount_paise),
      amountPaise: order.amount_paise,
      currency: 'INR',
      utr: `MOCK${Date.now().toString().slice(-8)}`,
      deliveryId,
      timestamp
    };

    const rawString = JSON.stringify(payload);
    const { signature, signatureV2 } = signWebhookBody(rawString, secret, timestamp);

    const result = processWebhookEvent({
      rawBuffer: Buffer.from(rawString, 'utf8'),
      headers: {
        'x-gateway-signature': signature,
        'x-gateway-signature-v2': signatureV2,
        'x-gateway-timestamp': String(timestamp),
        'x-gateway-delivery-id': deliveryId,
        'x-gateway-event': 'RECONCILED'
      }
    });

    return res.status(result.statusCode).json(result.body);
  });

  router.get('/orders/:id/status', (req, res) => {
    const order = db.getOrder(req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    // Never expose file_path or any personal document content
    return res.json({
      orderId: order.id,
      status: order.status,
      amount: paiseToRupeesString(order.amount_paise),
      amountPaise: order.amount_paise,
      docType: order.doc_type,
      copies: order.copies,
      colorMode: order.color_mode,
      paymentStatus: order.payment_status,
      createdAt: order.created_at,
      paidAt: order.paid_at,
      printedAt: order.printed_at,
      deletedAt: order.deleted_at,
      refundedAt: order.refunded_at,
      failureReason: order.failure_reason
    });
  });

  return router;
}
