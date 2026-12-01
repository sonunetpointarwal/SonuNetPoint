import express from 'express';
import { ORDER_STATES } from '../services/orderState.js';

export function createAgentRoutes({ db, fileStore, requireAgentAuth }) {
  const router = express.Router();
  router.use(requireAgentAuth);

  // Returns ONLY paid jobs ready for printing
  router.get('/jobs', (req, res) => {
    const jobs = db.getPaidJobs(20).map((j) => ({
      orderId: j.id,
      status: j.status,
      docType: j.doc_type,
      copies: j.copies,
      colorMode: j.color_mode,
      sizeMode: j.size_mode,
      paidAt: j.paid_at
    }));
    res.json({ jobs });
  });

  // Claims job (paid -> printing) and streams PDF file
  router.get('/jobs/:id/file', (req, res) => {
    const order = db.claimJobForFileDownload(req.params.id);
    if (!order || !order.file_path) {
      return res.status(404).json({ error: 'Printable job or file not found.' });
    }
    const safePath = fileStore.resolveSafePath(order.file_path);
    if (!safePath || !fileStore.exists(safePath)) {
      return res.status(404).json({ error: 'Job file missing on disk.' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${order.id}.pdf"`);
    return res.sendFile(safePath);
  });

  // Agent confirms printing succeeded -> server transitions printed -> deleted & deletes PDF immediately
  router.post('/jobs/:id/done', async (req, res) => {
    try {
      const { order, filePath } = db.markJobPrintedThenDeleted(req.params.id);
      if (!order) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      if (filePath) {
        await fileStore.deleteFile(filePath);
      }
      return res.json({
        orderId: order.id,
        status: order.status,
        printedAt: order.printed_at,
        deletedAt: order.deleted_at
      });
    } catch (err) {
      return res.status(409).json({ error: err.message });
    }
  });

  // Agent reports print failure -> keeps file until admin retries or refunds (or 1h cleanup)
  router.post('/jobs/:id/fail', (req, res) => {
    const existing = db.getOrder(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (existing.status === ORDER_STATES.DELETED) {
      return res.status(409).json({ error: 'Order already deleted.' });
    }
    const reason = String(req.body?.reason || 'Printer error').slice(0, 240);

    try {
      const updated = db.transitionOrder(existing.id, ORDER_STATES.FAILED, {
        failureReason: reason
      });
      db.createAdminAlert({
        orderId: updated.id,
        type: 'PRINT_FAILED',
        message: `Print failed for ${updated.id}: ${reason}`
      });
      return res.json({
        orderId: updated.id,
        status: updated.status,
        failureReason: updated.failure_reason
      });
    } catch (err) {
      return res.status(409).json({ error: err.message });
    }
  });

  return router;
}
