import path from 'node:path';
import express from 'express';
import { AD_SLOT_DEFINITIONS } from '../services/adSlots.js';

export function createAdminCmsRoutes({
  db,
  publicImageStore,
  imageUploadMiddleware,
  requireAdminAuth,
  requireAdminCsrf
}) {
  const router = express.Router();
  const protectWrite = [requireAdminAuth, requireAdminCsrf];

  router.get('/overview', requireAdminAuth, (req, res) => {
    res.json({
      cms: db.getCmsOverviewStats(),
      print: db.getTodaySummary()
    });
  });

  // Categories CRUD
  router.get('/categories', requireAdminAuth, (req, res) => {
    res.json({ categories: db.listCategories({ includeCounts: true }) });
  });

  router.post('/categories', ...protectWrite, (req, res) => {
    try {
      const category = db.createCategory(req.body || {});
      return res.status(201).json({ category });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Failed to create category.' });
    }
  });

  router.put('/categories/:id', ...protectWrite, (req, res) => {
    try {
      const category = db.updateCategory(req.params.id, req.body || {});
      if (!category) return res.status(404).json({ error: 'Category not found.' });
      return res.json({ category });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Failed to update category.' });
    }
  });

  router.delete('/categories/:id', ...protectWrite, (req, res) => {
    const result = db.deleteCategory(req.params.id);
    if (!result.deleted) {
      if (result.reason === 'has_posts') {
        return res.status(409).json({ error: 'Category has existing posts. Move or delete posts first.' });
      }
      return res.status(404).json({ error: 'Category not found.' });
    }
    return res.json({ deleted: true });
  });

  // Posts CRUD
  router.get('/posts', requireAdminAuth, (req, res) => {
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const status = req.query.status ? String(req.query.status) : '';
    const q = req.query.q ? String(req.query.q) : '';
    const result = db.listAdminPosts({ categoryId, status, q, limit: 150 });
    res.json(result);
  });

  router.get('/posts/:id', requireAdminAuth, (req, res) => {
    const post = db.getPostById(req.params.id);
    if (!post) return res.status(404).json({ error: 'Post not found.' });
    return res.json({ post });
  });

  router.post('/posts', ...protectWrite, (req, res) => {
    try {
      const post = db.createPost(req.body || {});
      return res.status(201).json({ post });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Failed to create post.' });
    }
  });

  router.put('/posts/:id', ...protectWrite, (req, res) => {
    try {
      const post = db.updatePost(req.params.id, req.body || {});
      if (!post) return res.status(404).json({ error: 'Post not found.' });
      return res.json({ post });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Failed to update post.' });
    }
  });

  router.delete('/posts/:id', ...protectWrite, async (req, res) => {
    const existing = db.getPostById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Post not found.' });
    const deleted = db.deletePost(existing.id);
    if (deleted && existing.featured_image && existing.featured_image.startsWith('/uploads/')) {
      const stillUsed = db.db
        .prepare('SELECT COUNT(*) AS cnt FROM posts WHERE featured_image = ?')
        .get(existing.featured_image);
      if (Number(stillUsed?.cnt || 0) === 0) {
        await publicImageStore.deleteByPublicUrl(existing.featured_image).catch(() => {});
      }
    }
    return res.json({ deleted });
  });

  // Safe image upload for post thumbnails
  router.post('/uploads/image', ...protectWrite, imageUploadMiddleware, async (req, res) => {
    try {
      if (!req.file || !req.file.buffer) {
        return res.status(400).json({ error: 'Image file is required.' });
      }
      const url = await publicImageStore.saveImageBuffer(req.file.buffer);
      db.saveUploadedAsset(path.basename(url), req.file.mimetype || 'image/png', req.file.buffer);
      return res.status(201).json({ url });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Failed to save image.' });
    }
  });

  // Site Settings & AdSlots
  router.get('/settings', requireAdminAuth, (req, res) => {
    res.json({
      settings: db.getSiteSettings(),
      adSlotDefinitions: AD_SLOT_DEFINITIONS
    });
  });

  router.put('/settings', ...protectWrite, (req, res) => {
    try {
      const settings = db.updateSiteSettings(req.body || {});
      return res.json({ settings });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Failed to save settings.' });
    }
  });

  return router;
}
