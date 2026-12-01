import { verifyGatewayWebhook } from '../services/paymentGateway.js';
import { ORDER_STATES } from '../services/orderState.js';

export function createWebhookProcessor({ db, config }) {
  return function processWebhookEvent({ rawBuffer, headers }) {
    const secret = config.paymentMode === 'mock'
      ? (config.youpiWebhookSecret || config.adminSessionSecret)
      : config.youpiWebhookSecret;

    let verified;
    try {
      verified = verifyGatewayWebhook({ rawBuffer, headers, secret });
    } catch (err) {
      return { statusCode: 401, body: { error: err.message } };
    }

    const { payload, deliveryId, payloadHash } = verified;
    const eventName = String(payload.event || headers['x-gateway-event'] || '').toUpperCase();
    const method = String(payload.method || 'UPI').toUpperCase();
    const settlementState = String(payload.settlementState || '').toUpperCase();
    const orderId = payload.orderId;

    if (!orderId) {
      return { statusCode: 400, body: { error: 'Missing orderId in webhook payload.' } };
    }

    const existing = db.getOrder(orderId);
    if (!existing) {
      return { statusCode: 404, body: { error: 'Order not found.' } };
    }

    if (payload.currency && String(payload.currency).toUpperCase() !== 'INR') {
      return { statusCode: 400, body: { error: 'Currency mismatch.' } };
    }

    if (payload.amountPaise !== undefined) {
      const eventPaise = Number(payload.amountPaise);
      if (!Number.isFinite(eventPaise) || eventPaise !== existing.amount_paise) {
        return { statusCode: 400, body: { error: 'Amount mismatch.' } };
      }
    }

    if (existing.payment_id && payload.paymentId && String(payload.paymentId) !== String(existing.payment_id)) {
      return { statusCode: 400, body: { error: 'PaymentId mismatch.' } };
    }

    const isReconciledUpi = eventName === 'RECONCILED' && method === 'UPI' && settlementState === 'RECONCILED';
    const isAcceptedObserved = config.youpiAcceptObservedSuccess && eventName === 'OBSERVED_SUCCESS' && method === 'UPI';

    if (isReconciledUpi || isAcceptedObserved) {
      const outcome = db.markOrderPaidIdempotent({
        orderId,
        deliveryId,
        event: eventName,
        payloadHash,
        paymentId: payload.paymentId ? String(payload.paymentId) : null,
        paymentUtr: payload.utr ? String(payload.utr) : null,
        paymentStatus: eventName
      });

      return {
        statusCode: 200,
        body: {
          received: true,
          paid: Boolean(outcome.applied),
          duplicate: Boolean(outcome.duplicate),
          orderStatus: outcome.order?.status || existing.status
        }
      };
    }

    if (eventName === 'OBSERVED_SUCCESS' || eventName === 'MANUAL_REVIEW') {
      const obs = db.recordWebhookObservation({
        deliveryId,
        orderId,
        event: eventName,
        payloadHash,
        paymentStatus: eventName,
        paymentUtr: payload.utr ? String(payload.utr) : null
      });
      return {
        statusCode: 200,
        body: {
          received: true,
          paid: false,
          duplicate: obs.duplicate,
          settlementState: settlementState || 'NOT_RECONCILED'
        }
      };
    }

    if (eventName === 'EXPIRED' && existing.status === ORDER_STATES.UNPAID) {
      db.recordWebhookObservation({
        deliveryId,
        orderId,
        event: eventName,
        payloadHash,
        paymentStatus: 'EXPIRED'
      });
      return {
        statusCode: 200,
        body: { received: true, paid: false, status: existing.status }
      };
    }

    if ((eventName === 'FAILED' || eventName === 'CANCELLED') && existing.status === ORDER_STATES.UNPAID) {
      db.recordWebhookObservation({
        deliveryId,
        orderId,
        event: eventName,
        payloadHash,
        paymentStatus: eventName
      });
      return {
        statusCode: 200,
        body: { received: true, paid: false, status: existing.status }
      };
    }

    return {
      statusCode: 200,
      body: { received: true, paid: false, event: eventName }
    };
  };
}
