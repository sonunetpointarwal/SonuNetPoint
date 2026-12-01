export const ORDER_STATES = Object.freeze({
  CREATED: 'created',
  UNPAID: 'unpaid',
  PAID: 'paid',
  PRINTING: 'printing',
  PRINTED: 'printed',
  DELETED: 'deleted',
  EXPIRED: 'expired',
  FAILED: 'failed'
});

const ALLOWED_TRANSITIONS = Object.freeze({
  [ORDER_STATES.CREATED]: [ORDER_STATES.UNPAID, ORDER_STATES.FAILED, ORDER_STATES.DELETED],
  [ORDER_STATES.UNPAID]: [ORDER_STATES.PAID, ORDER_STATES.EXPIRED, ORDER_STATES.FAILED, ORDER_STATES.DELETED],
  [ORDER_STATES.PAID]: [ORDER_STATES.PRINTING, ORDER_STATES.PRINTED, ORDER_STATES.FAILED, ORDER_STATES.DELETED],
  [ORDER_STATES.PRINTING]: [ORDER_STATES.PRINTED, ORDER_STATES.FAILED, ORDER_STATES.PAID, ORDER_STATES.DELETED],
  [ORDER_STATES.PRINTED]: [ORDER_STATES.DELETED],
  [ORDER_STATES.FAILED]: [ORDER_STATES.PAID, ORDER_STATES.DELETED],
  [ORDER_STATES.EXPIRED]: [ORDER_STATES.DELETED],
  [ORDER_STATES.DELETED]: []
});

export function canTransition(fromState, toState) {
  const allowed = ALLOWED_TRANSITIONS[fromState];
  return Array.isArray(allowed) && allowed.includes(toState);
}

export function assertValidOrderTransition(fromState, toState) {
  if (!canTransition(fromState, toState)) {
    throw new Error(`Invalid order state transition: '${fromState}' -> '${toState}'`);
  }
}
