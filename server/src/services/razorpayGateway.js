import crypto from 'node:crypto';
import Razorpay from 'razorpay';

/**
 * Resolves Razorpay credentials from config or process.env.
 */
export function resolveRazorpayCredentials(config = {}) {
  const keyId = String(config.razorpayKeyId || process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = String(config.razorpayKeySecret || process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured.');
  }
  return { keyId, keySecret };
}

/**
 * Creates a Razorpay order for the exact paise amount in INR.
 */
export async function createRazorpayOrder({
  amountPaise,
  receipt,
  notes = {},
  config = {},
  razorpayClientFactory = null
}) {
  const { keyId, keySecret } = resolveRazorpayCredentials(config);
  const client = typeof razorpayClientFactory === 'function'
    ? razorpayClientFactory({ key_id: keyId, key_secret: keySecret })
    : new Razorpay({ key_id: keyId, key_secret: keySecret });

  const order = await client.orders.create({
    amount: Math.round(Number(amountPaise)),
    currency: 'INR',
    receipt: String(receipt || '').slice(0, 40),
    notes
  });

  return {
    keyId,
    order
  };
}

/**
 * Timing-safe HMAC-SHA256 verification of razorpay_order_id + "|" + razorpay_payment_id.
 */
export function verifyRazorpaySignature({ orderId, paymentId, signature, keySecret }) {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  const cleanSig = String(signature).trim();
  if (!/^[a-fA-F0-9]{64}$/.test(cleanSig)) return false;

  const expectedHex = crypto
    .createHmac('sha256', String(keySecret))
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const candidateBuf = Buffer.from(cleanSig.toLowerCase(), 'hex');
  if (expectedBuf.length !== candidateBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, candidateBuf);
}
