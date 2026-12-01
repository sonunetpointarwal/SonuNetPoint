import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { paiseToRupeesString } from './pricing.js';

const WEBHOOK_TOLERANCE_MS = 2 * 60 * 60 * 1000; // 2 hours (covers YouPI-PG 1h retry schedule)

export function signWebhookBody(rawBody, secret, timestamp = null) {
  const hmac = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  if (timestamp !== null && timestamp !== undefined) {
    const v2 = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
    return { signature: `sha256=${hmac}`, signatureV2: `sha256=${v2}` };
  }
  return { signature: `sha256=${hmac}` };
}

function timingSafeHexMatch(expectedHex, candidateHeader) {
  if (!candidateHeader || typeof candidateHeader !== 'string') return false;
  const clean = candidateHeader.trim().replace(/^sha256=/i, '');
  if (!/^[a-fA-F0-9]{64}$/.test(clean)) return false;
  const a = Buffer.from(expectedHex, 'hex');
  const b = Buffer.from(clean.toLowerCase(), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies an incoming YouPI-PG webhook strictly against raw unparsed request bytes.
 */
export function verifyGatewayWebhook({ rawBuffer, headers, secret, nowMs = Date.now() }) {
  if (!secret) {
    throw new Error('Webhook secret is not configured on server.');
  }
  if (!Buffer.isBuffer(rawBuffer)) {
    throw new Error('Raw request buffer is required for HMAC verification.');
  }

  const sigHeader = headers['x-gateway-signature'];
  const sigV2Header = headers['x-gateway-signature-v2'];
  const tsHeader = headers['x-gateway-timestamp'];
  const deliveryIdHeader = headers['x-gateway-delivery-id'];

  const rawString = rawBuffer.toString('utf8');
  const expectedHmac = crypto.createHmac('sha256', secret).update(rawBuffer).digest('hex');
  if (!timingSafeHexMatch(expectedHmac, sigHeader)) {
    throw new Error('Invalid X-Gateway-Signature');
  }

  if (tsHeader !== undefined && tsHeader !== '') {
    const tsNum = Number(tsHeader);
    if (!Number.isFinite(tsNum) || Math.abs(nowMs - tsNum) > WEBHOOK_TOLERANCE_MS) {
      throw new Error('Webhook timestamp missing or outside tolerance window');
    }
    if (sigV2Header) {
      const expectedV2 = crypto
        .createHmac('sha256', secret)
        .update(`${String(tsHeader).trim()}.${rawString}`)
        .digest('hex');
      if (!timingSafeHexMatch(expectedV2, sigV2Header)) {
        throw new Error('Invalid X-Gateway-Signature-V2');
      }
    }
  }

  const payload = JSON.parse(rawString);

  if (payload && payload.timestamp !== undefined && payload.timestamp !== null) {
    const bodyTs = Number(payload.timestamp);
    if (!Number.isFinite(bodyTs) || Math.abs(nowMs - bodyTs) > WEBHOOK_TOLERANCE_MS) {
      throw new Error('Signed payload timestamp outside tolerance window');
    }
    if (tsHeader && String(tsHeader).trim() !== String(payload.timestamp).trim()) {
      throw new Error('Header timestamp does not match signed payload timestamp');
    }
  }

  if (deliveryIdHeader && payload.deliveryId && String(deliveryIdHeader) !== String(payload.deliveryId)) {
    throw new Error('Header deliveryId does not match payload deliveryId');
  }

  return {
    payload,
    deliveryId: String(deliveryIdHeader || payload.deliveryId || ''),
    payloadHash: crypto.createHash('sha256').update(rawBuffer).digest('hex')
  };
}

export function buildMockUpiUri({ vpa, payeeName, amountPaise, orderId }) {
  const params = new URLSearchParams();
  params.set('pa', vpa);
  params.set('pn', payeeName);
  params.set('am', paiseToRupeesString(amountPaise));
  params.set('cu', 'INR');
  params.set('tn', `Print ${orderId}`);
  return `upi://pay?${params.toString()}`;
}

export async function createPaymentSession(order, config, fetchImpl = fetch) {
  const amountStr = paiseToRupeesString(order.amount_paise);

  if (config.paymentMode === 'mock') {
    const paymentId = `mock_pay_${crypto.randomUUID()}`;
    const upiUri = buildMockUpiUri({
      vpa: config.mockUpiVpa,
      payeeName: config.mockPayeeName,
      amountPaise: order.amount_paise,
      orderId: order.id
    });
    const qrDataUrl = await QRCode.toDataURL(upiUri, { margin: 1, width: 260 });
    return {
      mode: 'mock',
      paymentId,
      orderId: order.id,
      amount: amountStr,
      amountPaise: String(order.amount_paise),
      status: 'ACTIVE',
      upiUri,
      checkoutUrl: null,
      qrDataUrl
    };
  }

  if (!config.youpiMerchantId || !config.youpiMerchantKey) {
    throw new Error('YouPI-PG credentials (YOUPI_MERCHANT_ID, YOUPI_MERCHANT_KEY) are not configured.');
  }

  const body = {
    orderId: order.id,
    amount: amountStr,
    currency: 'INR',
    metadata: {
      docType: order.doc_type,
      copies: order.copies,
      colorMode: order.color_mode
    }
  };

  if (config.publicUrl && /^https?:\/\//i.test(config.publicUrl)) {
    body.returnUrl = `${config.publicUrl}/?orderId=${encodeURIComponent(order.id)}`;
  }
  if (config.youpiAutoActivate) {
    body.autoActivate = true;
  }

  const res = await fetchImpl(`${config.youpiApiUrl}/api/v1/payments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Merchant-Id': config.youpiMerchantId,
      'X-Merchant-Key': config.youpiMerchantKey,
      'Idempotency-Key': order.id
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`YouPI-PG create payment failed [${res.status}]: ${errText}`);
  }

  const data = await res.json();
  let upiUri = null;

  // When session is already ACTIVE (e.g. autoActivate), retrieve direct UPI URI from checkout state
  if (data.status === 'ACTIVE' && data.paymentId) {
    try {
      const stateRes = await fetchImpl(`${config.youpiApiUrl}/api/v1/checkout/${encodeURIComponent(data.paymentId)}/state`, {
        headers: { 'X-Merchant-Key': config.youpiMerchantKey },
        signal: AbortSignal.timeout(5000)
      });
      if (stateRes.ok) {
        const stateData = await stateRes.json();
        if (stateData.upiUri) upiUri = stateData.upiUri;
      }
    } catch {}
  }

  const qrTarget = upiUri || data.checkoutUrl;
  const qrDataUrl = qrTarget ? await QRCode.toDataURL(qrTarget, { margin: 1, width: 260 }) : null;

  return {
    mode: 'youpi',
    paymentId: data.paymentId,
    orderId: data.orderId || order.id,
    amount: data.amount || amountStr,
    amountPaise: String(data.amountPaise || order.amount_paise),
    status: data.status,
    queuePosition: data.queuePosition || 0,
    upiUri,
    checkoutUrl: data.checkoutUrl,
    qrDataUrl
  };
}

export async function queryYoupiPayment(paymentId, config, fetchImpl = fetch) {
  const res = await fetchImpl(`${config.youpiApiUrl}/api/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: {
      'X-Merchant-Key': config.youpiMerchantKey
    },
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) {
    throw new Error(`YouPI-PG getPayment failed [${res.status}]`);
  }
  return res.json();
}
