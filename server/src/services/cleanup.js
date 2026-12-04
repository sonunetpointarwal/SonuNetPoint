import { ORDER_STATES } from './orderState.js';

/**
 * Runs a single cleanup pass:
 * 1. Deletes files & marks expired for unpaid orders older than unpaidTtlMs (default 20 min).
 * 2. Deletes files & alerts admin for failed print jobs older than failedPrintTtlMs (default 1 hour).
 */
export async function runCleanupPass(db, fileStore, config, nowMs = Date.now()) {
  const unpaidCutoff = new Date(nowMs - config.unpaidTtlMs).toISOString();
  const failedCutoff = new Date(nowMs - config.failedPrintTtlMs).toISOString();

  let expiredCleaned = 0;
  let failedCleaned = 0;

  const unpaidOrders = db.findExpiredUnpaid(unpaidCutoff);
  for (const order of unpaidOrders) {
    if (order.file_path) {
      await fileStore.deleteFile(order.file_path);
    }
    db.transitionOrder(order.id, ORDER_STATES.EXPIRED, {
      filePath: null,
      deletedAt: new Date(nowMs).toISOString()
    });
    expiredCleaned++;
  }

  const timedOutFailed = db.findTimedOutFailedPrints(failedCutoff);
  for (const order of timedOutFailed) {
    if (order.file_path) {
      await fileStore.deleteFile(order.file_path);
    }
    db.transitionOrder(order.id, ORDER_STATES.DELETED, {
      filePath: null,
      deletedAt: new Date(nowMs).toISOString(),
      adminNotified: true
    });
    db.createAdminAlert({
      orderId: order.id,
      type: 'FAILED_PRINT_TIMEOUT',
      message: `Order ${order.id} failed to print for over ${Math.round(config.failedPrintTtlMs / 60000)} mins. File deleted; check refund/customer.`
    });
    console.warn(`[Cleanup] Failed print order ${order.id} exceeded timeout; file deleted and admin alerted.`);
    failedCleaned++;
  }

  // Delete posts whose optional auto_delete_date (YYYY-MM-DD, IST) has passed
  const istTodayYmd = new Date(nowMs + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const postsDeleted = typeof db.deleteExpiredPosts === 'function' ? db.deleteExpiredPosts(istTodayYmd) : 0;

  return { expiredCleaned, failedCleaned, postsDeleted };
}

export function startCleanupScheduler(db, fileStore, config) {
  const timer = setInterval(() => {
    runCleanupPass(db, fileStore, config).catch((err) => {
      console.error('[Cleanup] Error during scheduled cleanup:', err.message);
    });
  }, config.cleanupIntervalMs);

  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  return () => clearInterval(timer);
}
