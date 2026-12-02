import crypto from 'node:crypto';
import express from 'express';
import {
  VALID_DOC_TYPES,
  VALID_COLOR_MODES,
  VALID_SIZE_MODES,
  VALID_PHOTO_LAYOUTS,
  calculateOrderAmountPaise,
  paiseToRupeesString
} from '../services/pricing.js';
import { normalizeUploadToPdf } from '../services/pdfService.js';
import { createPaymentSession, signWebhookBody } from '../services/paymentGateway.js';
import {
  createRazorpayOrder,
  resolveRazorpayCredentials,
  verifyRazorpaySignature
} from '../services/razorpayGateway.js';

export function createOrderRoutes({
  db,
  fileStore,
  config,
  uploadMiddleware,
  processWebhookEvent,
  razorpayClientFactory = null
}) {
  const router = express.Router();

  router.get('/config', (req, res) => {
    const siteSettings = db.getSiteSettings();
    res.json({
      bwPriceInr: siteSettings.bwPricePaise / 100,
      colorPriceInr: siteSettings.colorPricePaise / 100,
      photoPricesInr: {
        '4r_6': siteSettings.photo4r6PricePaise / 100,
        '4r_12': siteSettings.photo4r12PricePaise / 100,
        '4r_full': siteSettings.photo4rFullPricePaise / 100,
        'full_a4': siteSettings.photoA4FullPricePaise / 100
      },
      bwPricePaise: siteSettings.bwPricePaise,
      colorPricePaise: siteSettings.colorPricePaise,
      photoPricesPaise: {
        '4r_6': siteSettings.photo4r6PricePaise,
        '4r_12': siteSettings.photo4r12PricePaise,
        '4r_full': siteSettings.photo4rFullPricePaise,
        'full_a4': siteSettings.photoA4FullPricePaise
      },
      cafeName: siteSettings.cafeName,
      contactAddress: siteSettings.contactAddress,
      contactPhone: siteSettings.contactPhone,
      contactEmail: siteSettings.contactEmail,
      paymentMode: config.paymentMode,
      razorpayEnabled: Boolean(
        (config.razorpayKeyId || process.env.RAZORPAY_KEY_ID)
        && (config.razorpayKeySecret || process.env.RAZORPAY_KEY_SECRET)
      )
    });
  });

  router.post('/orders', uploadMiddleware, async (req, res) => {
    try {
      if (!req.file || !req.file.buffer) {
        return res.status(400).json({ error: 'Document file is required.' });
      }

      const docType = String(req.body.docType || 'aadhaar').trim();
      const copies = Number.parseInt(req.body.copies || '1', 10);
      const rawColorMode = String(req.body.colorMode || 'bw').trim();
      const sizeMode = String(req.body.sizeMode || 'actual').trim();
      const photoLayout = String(req.body.photoLayout || '4r_6').trim();

      if (!VALID_DOC_TYPES.has(docType)) {
        return res.status(400).json({ error: 'Invalid document type.' });
      }
      if (!VALID_COLOR_MODES.has(rawColorMode)) {
        return res.status(400).json({ error: 'Invalid color mode.' });
      }
      if (!VALID_SIZE_MODES.has(sizeMode)) {
        return res.status(400).json({ error: 'Invalid size mode.' });
      }
      if (docType === 'photo' && !VALID_PHOTO_LAYOUTS.has(photoLayout)) {
        return res.status(400).json({ error: 'Invalid photo layout.' });
      }

      // Photo Print ALWAYS prints in full Colour
      const colorMode = docType === 'photo' ? 'color' : rawColorMode;

      const { pdfBuffer, pageCount } = await normalizeUploadToPdf(req.file.buffer);
      const settings = db.getSettings();
      const amountPaise = calculateOrderAmountPaise({
        docType,
        photoLayout,
        copies,
        pages: pageCount,
        colorMode,
        bwPricePaise: settings.bwPricePaise,
        colorPricePaise: settings.colorPricePaise,
        photoPricesPaise: {
          '4r_6': settings.photo4r6PricePaise,
          '4r_12': settings.photo4r12PricePaise,
          '4r_full': settings.photo4rFullPricePaise,
          'full_a4': settings.photoA4FullPricePaise
        }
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
        colorMode: order.color_mode,
        photoLayout: docType === 'photo' ? photoLayout : null
      });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Failed to create order.' });
    }
  });

  router.post('/create-order', async (req, res) => {
    try {
      const localOrderId = String(req.body?.orderId || req.body?.localOrderId || '').trim();
      let order = null;
      let amountPaise;

      if (localOrderId) {
        order = db.getOrder(localOrderId);
        if (!order) {
          return res.status(404).json({ error: 'Order not found.' });
        }
        if (order.status !== 'unpaid') {
          return res.status(409).json({
            error: `Order cannot be paid in status '${order.status}'.`,
            status: order.status
          });
        }
        amountPaise = order.amount_paise;
      } else {
        const rawAmount = Number(req.body?.amount);
        if (!Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > 100000) {
          return res.status(400).json({ error: 'Valid positive amount (INR) is required.' });
        }
        amountPaise = Math.round(rawAmount * 100);
      }

      const receipt = order
        ? order.id
        : `RCPT-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const { keyId, order: rzpOrder } = await createRazorpayOrder({
        amountPaise,
        receipt,
        notes: order
          ? {
              localOrderId: order.id,
              docType: order.doc_type,
              copies: String(order.copies),
              colorMode: order.color_mode
            }
          : {},
        config,
        razorpayClientFactory
      });

      if (order) {
        db.setOrderPaymentInfo(order.id, {
          gatewayOrderId: rzpOrder.id,
          paymentId: rzpOrder.id,
          paymentStatus: 'RAZORPAY_CREATED'
        });
      }

      return res.json({
        order_id: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency || 'INR',
        key_id: keyId,
        localOrderId: order ? order.id : null
      });
    } catch (err) {
      const msg = err?.error?.description || err?.message || 'Unable to create Razorpay order.';
      const statusCode = /not configured/i.test(msg) ? 500 : 502;
      return res.status(statusCode).json({ error: msg });
    }
  });

  router.post('/verify-payment', (req, res) => {
    try {
      const razorpayOrderId = String(req.body?.razorpay_order_id || '').trim();
      const razorpayPaymentId = String(req.body?.razorpay_payment_id || '').trim();
      const razorpaySignature = String(req.body?.razorpay_signature || '').trim();
      const requestedLocalId = String(req.body?.orderId || req.body?.localOrderId || '').trim();

      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        return res.status(400).json({
          verified: false,
          error: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.'
        });
      }

      const { keySecret } = resolveRazorpayCredentials(config);
      const signatureValid = verifyRazorpaySignature({
        orderId: razorpayOrderId,
        paymentId: razorpayPaymentId,
        signature: razorpaySignature,
        keySecret
      });

      if (!signatureValid) {
        return res.status(400).json({
          verified: false,
          error: 'Invalid payment signature.'
        });
      }

      let order = requestedLocalId ? db.getOrder(requestedLocalId) : null;
      if (requestedLocalId && !order) {
        return res.status(404).json({ verified: false, error: 'Order not found.' });
      }
      if (!order) {
        order = db.getOrderByGatewayOrderId(razorpayOrderId);
      }

      if (order && order.gateway_order_id && order.gateway_order_id !== razorpayOrderId) {
        return res.status(400).json({
          verified: false,
          error: 'Razorpay order ID does not match local order.'
        });
      }

      if (order) {
        const payloadHash = crypto
          .createHash('sha256')
          .update(`${razorpayOrderId}|${razorpayPaymentId}`)
          .digest('hex');

        const outcome = db.markOrderPaidIdempotent({
          orderId: order.id,
          deliveryId: `rzp_${razorpayPaymentId}`,
          event: 'RAZORPAY_VERIFIED',
          payloadHash,
          paymentId: razorpayPaymentId,
          paymentUtr: razorpayOrderId,
          paymentStatus: 'PAID_VIA_UPI'
        });

        const updated = outcome.order || order;
        return res.json({
          verified: true,
          paid: ['paid', 'printing', 'printed', 'deleted'].includes(updated.status),
          duplicate: Boolean(outcome.duplicate),
          orderId: updated.id,
          razorpayOrderId,
          razorpayPaymentId,
          amountPaise: updated.amount_paise,
          amount: paiseToRupeesString(updated.amount_paise),
          status: updated.status,
          paidAt: updated.paid_at || new Date().toISOString()
        });
      }

      return res.json({
        verified: true,
        paid: true,
        duplicate: false,
        orderId: razorpayOrderId,
        razorpayOrderId,
        razorpayPaymentId,
        paidAt: new Date().toISOString()
      });
    } catch (err) {
      const msg = err?.message || 'Unable to verify payment.';
      return res.status(500).json({ verified: false, error: msg });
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

  router.post('/orders/:id/retry', (req, res) => {
    const order = db.getOrder(req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (order.status !== 'failed' || !order.paid_at) {
      return res.status(409).json({
        error: `Order cannot be retried in status '${order.status}'.`,
        status: order.status
      });
    }
    const safePath = fileStore.resolveSafePath(order.file_path);
    if (!safePath || !fileStore.exists(safePath)) {
      return res.status(410).json({ error: 'Document file is no longer available on server.' });
    }

    try {
      const updated = db.transitionOrder(order.id, 'paid', { failureReason: null });
      return res.json({
        orderId: updated.id,
        status: updated.status
      });
    } catch (err) {
      return res.status(409).json({ error: err.message || 'Unable to retry print.' });
    }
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
      paymentId: order.payment_id || null,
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
