import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { ORDER_STATES, assertValidOrderTransition } from './services/orderState.js';
import { createDefaultAdSlotsMap, normalizeAdSlotsMap } from './services/adSlots.js';
import {
  sanitizePostHtml,
  sanitizeSafeUrl,
  normalizeSlug,
  normalizeImportantDates,
  normalizeImportantLinks
} from './services/sanitizer.js';

const DEFAULT_CATEGORIES = [
  { name: 'Latest Update', slug: 'latest-update', description: 'All recent form, exam, and portal announcements', colorToken: 'orange', icon: 'bolt', sortOrder: 0, showInNav: 0, showOnHome: 1 },
  { name: 'Jobs', slug: 'jobs', description: 'Latest Sarkari & Bihar job vacancy updates', colorToken: 'orange', icon: 'briefcase', sortOrder: 1, showInNav: 1, showOnHome: 1 },
  { name: 'Admit Card', slug: 'admit-card', description: 'Exam admit card & call letter downloads', colorToken: 'yellow', icon: 'card', sortOrder: 2, showInNav: 1, showOnHome: 1 },
  { name: 'Result', slug: 'result', description: 'Board, university & recruitment exam results', colorToken: 'green', icon: 'award', sortOrder: 3, showInNav: 1, showOnHome: 1 },
  { name: 'Answer Key', slug: 'answer-key', description: 'Official provisional & final answer keys', colorToken: 'pink', icon: 'key', sortOrder: 4, showInNav: 1, showOnHome: 1 },
  { name: 'Syllabus', slug: 'syllabus', description: 'Exam pattern and syllabus PDFs', colorToken: 'yellow', icon: 'book', sortOrder: 5, showInNav: 1, showOnHome: 1 },
  { name: 'Admission', slug: 'admission', description: 'University, ITI, Polytechnic & school admissions', colorToken: 'green', icon: 'graduation', sortOrder: 6, showInNav: 1, showOnHome: 1 },
  { name: 'Sarkari Yojana', slug: 'sarkari-yojana', description: 'Government schemes & citizen services', colorToken: 'pink', icon: 'landmark', sortOrder: 7, showInNav: 0, showOnHome: 1 },
  { name: 'Scholarship', slug: 'scholarship', description: 'Student scholarship forms & status', colorToken: 'orange', icon: 'sparkles', sortOrder: 8, showInNav: 0, showOnHome: 1 }
];

const DEFAULT_SOCIAL_LINKS = {
  whatsappChannel: '',
  telegram: '',
  facebook: '',
  instagram: '',
  youtube: ''
};

function safeJsonParse(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function escapeSqlLike(term) {
  return String(term || '').replace(/[\\%_]/g, (c) => `\\${c}`);
}

export class CafeDatabase {
  constructor(config) {
    if (config.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
    }
    this.db = new Database(config.dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.db.pragma('busy_timeout = 5000');

    this._migrate();
    this._seedSettings(config);
    this._seedCategories();
  }

  _migrate() {
    // Store ONLY order id, status, amount, timestamps, file path, print params, payment metadata.
    // Never store Aadhaar numbers, names, phones, or OCR text.
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        amount_paise INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'INR',
        doc_type TEXT NOT NULL,
        copies INTEGER NOT NULL DEFAULT 1,
        color_mode TEXT NOT NULL DEFAULT 'bw',
        size_mode TEXT NOT NULL DEFAULT 'actual',
        file_path TEXT,
        gateway_order_id TEXT,
        payment_id TEXT,
        payment_utr TEXT,
        payment_status TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        paid_at TEXT,
        printed_at TEXT,
        deleted_at TEXT,
        failure_reason TEXT,
        admin_notified INTEGER NOT NULL DEFAULT 0,
        refunded_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at);
      CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS webhook_deliveries (
        delivery_id TEXT PRIMARY KEY,
        order_id TEXT,
        event TEXT NOT NULL,
        payload_hash TEXT NOT NULL,
        received_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS admin_alerts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id TEXT,
        type TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TEXT NOT NULL,
        resolved_at TEXT
      );

      CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        description TEXT NOT NULL DEFAULT '',
        color_token TEXT NOT NULL DEFAULT 'yellow',
        icon TEXT NOT NULL DEFAULT 'briefcase',
        sort_order INTEGER NOT NULL DEFAULT 0,
        show_in_nav INTEGER NOT NULL DEFAULT 1,
        show_on_home INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_categories_sort ON categories(sort_order ASC, id ASC);

      CREATE TABLE IF NOT EXISTS posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        category_id INTEGER NOT NULL,
        short_description TEXT NOT NULL DEFAULT '',
        rich_content TEXT NOT NULL DEFAULT '',
        important_dates_json TEXT NOT NULL DEFAULT '[]',
        links_json TEXT NOT NULL DEFAULT '[]',
        featured_image TEXT NOT NULL DEFAULT '',
        last_date TEXT,
        auto_delete_date TEXT,
        publish_date TEXT,
        status TEXT NOT NULL DEFAULT 'draft',
        schema_type TEXT NOT NULL DEFAULT 'Article',
        job_meta_json TEXT NOT NULL DEFAULT '{}',
        views INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
      );

      CREATE INDEX IF NOT EXISTS idx_posts_pub_cat_date ON posts(status, category_id, publish_date DESC);
      CREATE INDEX IF NOT EXISTS idx_posts_pub_date ON posts(status, publish_date DESC);
      CREATE INDEX IF NOT EXISTS idx_posts_last_date ON posts(last_date);

      CREATE TABLE IF NOT EXISTS admin_users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_login_at TEXT
      );

      CREATE TABLE IF NOT EXISTS admin_sessions (
        session_id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        csrf_token TEXT NOT NULL,
        ip_address TEXT NOT NULL DEFAULT '',
        user_agent TEXT NOT NULL DEFAULT '',
        expires_at TEXT NOT NULL,
        revoked_at TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES admin_users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_admin_sessions_exp ON admin_sessions(expires_at);

      CREATE TABLE IF NOT EXISTS uploaded_assets (
        filename TEXT PRIMARY KEY,
        mime_type TEXT NOT NULL,
        data BLOB NOT NULL,
        created_at TEXT NOT NULL
      );
    `);

    const orderCols = this.db.prepare('PRAGMA table_info(orders)').all().map((c) => c.name);
    if (!orderCols.includes('gateway_order_id')) {
      this.db.exec('ALTER TABLE orders ADD COLUMN gateway_order_id TEXT;');
    }
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_orders_gateway_order_id ON orders(gateway_order_id);');

    const postCols = this.db.prepare('PRAGMA table_info(posts)').all().map((c) => c.name);
    if (!postCols.includes('auto_delete_date')) {
      this.db.exec('ALTER TABLE posts ADD COLUMN auto_delete_date TEXT;');
    }
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_posts_auto_delete_date ON posts(auto_delete_date);');
  }

  _seedSettings(config) {
    const now = new Date().toISOString();
    const insert = this.db.prepare(`
      INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)
    `);
    insert.run('bw_price_paise', String(config.defaultBwPricePaise), now);
    insert.run('color_price_paise', String(config.defaultColorPricePaise), now);
    insert.run('photo_4r_6_price_paise', String(config.photo4r6PricePaise || 3000), now);
    insert.run('photo_4r_12_price_paise', String(config.photo4r12PricePaise || 5000), now);
    insert.run('photo_4r_full_price_paise', String(config.photo4rFullPricePaise || 5000), now);
    insert.run('photo_a4_full_price_paise', String(config.photoA4FullPricePaise || 12000), now);
    insert.run('cafe_name', String(config.cafeName), now);
    insert.run('site_tagline', String(config.siteTagline || 'Print • Form • Job Vacancy • Printout'), now);
    insert.run('contact_address', String(config.contactAddress || 'Kinjer, Arwal, Bihar'), now);
    insert.run('contact_phone', String(config.contactPhone || ''), now);
    insert.run('contact_whatsapp', String(config.contactWhatsapp || ''), now);
    insert.run('contact_email', String(config.contactEmail || ''), now);
    insert.run('social_links_json', JSON.stringify(DEFAULT_SOCIAL_LINKS), now);
    insert.run('ads_global_head_code', '', now);
    insert.run('ad_slots_json', JSON.stringify(createDefaultAdSlotsMap()), now);
  }

  _seedCategories() {
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM categories').get();
    if (Number(row?.cnt || 0) > 0) return;

    const now = new Date().toISOString();
    const insert = this.db.prepare(`
      INSERT INTO categories (name, slug, description, color_token, icon, sort_order, show_in_nav, show_on_home, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const tx = this.db.transaction(() => {
      for (const cat of DEFAULT_CATEGORIES) {
        insert.run(
          cat.name,
          cat.slug,
          cat.description,
          cat.colorToken,
          cat.icon,
          cat.sortOrder,
          cat.showInNav,
          cat.showOnHome,
          now,
          now
        );
      }
    });
    tx();
  }

  close() {
    this.db.close();
  }

  getSettings() {
    const rows = this.db.prepare('SELECT key, value FROM settings').all();
    const map = {};
    for (const r of rows) map[r.key] = r.value;
    return {
      bwPricePaise: Number.parseInt(map.bw_price_paise || '500', 10),
      colorPricePaise: Number.parseInt(map.color_price_paise || '1500', 10),
      photo4r6PricePaise: Number.parseInt(map.photo_4r_6_price_paise || '3000', 10),
      photo4r12PricePaise: Number.parseInt(map.photo_4r_12_price_paise || '5000', 10),
      photo4rFullPricePaise: Number.parseInt(map.photo_4r_full_price_paise || '5000', 10),
      photoA4FullPricePaise: Number.parseInt(map.photo_a4_full_price_paise || '12000', 10),
      cafeName: map.cafe_name || 'Sonu Net Point'
    };
  }

  updatePrices({ bwPricePaise, colorPricePaise, cafeName }) {
    const now = new Date().toISOString();
    const upsert = this.db.prepare(`
      INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `);
    const tx = this.db.transaction(() => {
      if (bwPricePaise !== undefined) upsert.run('bw_price_paise', String(bwPricePaise), now);
      if (colorPricePaise !== undefined) upsert.run('color_price_paise', String(colorPricePaise), now);
      if (cafeName !== undefined) upsert.run('cafe_name', String(cafeName), now);
    });
    tx();
    return this.getSettings();
  }

  createOrder({ id, amountPaise, docType, copies, colorMode, sizeMode, filePath }) {
    const now = new Date().toISOString();
    const tx = this.db.transaction(() => {
      // Explicit created -> unpaid transition tracked in creation lifecycle
      this.db.prepare(`
        INSERT INTO orders (
          id, status, amount_paise, currency, doc_type, copies, color_mode, size_mode,
          file_path, created_at, updated_at
        ) VALUES (?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        ORDER_STATES.CREATED,
        amountPaise,
        docType,
        copies,
        colorMode,
        sizeMode || 'actual',
        filePath,
        now,
        now
      );

      assertValidOrderTransition(ORDER_STATES.CREATED, ORDER_STATES.UNPAID);
      this.db.prepare(`
        UPDATE orders SET status = ?, updated_at = ? WHERE id = ?
      `).run(ORDER_STATES.UNPAID, now, id);
    });
    tx();
    return this.getOrder(id);
  }

  getOrder(id) {
    return this.db.prepare('SELECT * FROM orders WHERE id = ?').get(id) || null;
  }

  getOrderByGatewayOrderId(gatewayOrderId) {
    const clean = String(gatewayOrderId || '').trim();
    if (!clean) return null;
    return this.db.prepare(
      'SELECT * FROM orders WHERE gateway_order_id = ? OR payment_id = ? ORDER BY created_at DESC LIMIT 1'
    ).get(clean, clean) || null;
  }

  setOrderPaymentInfo(id, { paymentId, paymentStatus, gatewayOrderId }) {
    const now = new Date().toISOString();
    if (gatewayOrderId !== undefined) {
      this.db.prepare(`
        UPDATE orders SET gateway_order_id = ?, payment_id = ?, payment_status = ?, updated_at = ? WHERE id = ?
      `).run(gatewayOrderId || null, paymentId || null, paymentStatus || null, now, id);
    } else {
      this.db.prepare(`
        UPDATE orders SET payment_id = ?, payment_status = ?, updated_at = ? WHERE id = ?
      `).run(paymentId || null, paymentStatus || null, now, id);
    }
    return this.getOrder(id);
  }

  transitionOrder(id, toState, extra = {}) {
    const tx = this.db.transaction(() => {
      const current = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      if (!current) return null;
      assertValidOrderTransition(current.status, toState);

      const now = new Date().toISOString();
      const fields = ['status = ?', 'updated_at = ?'];
      const params = [toState, now];

      if (extra.paidAt !== undefined) { fields.push('paid_at = ?'); params.push(extra.paidAt); }
      if (extra.printedAt !== undefined) { fields.push('printed_at = ?'); params.push(extra.printedAt); }
      if (extra.deletedAt !== undefined) { fields.push('deleted_at = ?'); params.push(extra.deletedAt); }
      if (extra.filePath !== undefined) { fields.push('file_path = ?'); params.push(extra.filePath); }
      if (extra.paymentId !== undefined) { fields.push('payment_id = ?'); params.push(extra.paymentId); }
      if (extra.paymentUtr !== undefined) { fields.push('payment_utr = ?'); params.push(extra.paymentUtr); }
      if (extra.paymentStatus !== undefined) { fields.push('payment_status = ?'); params.push(extra.paymentStatus); }
      if (extra.failureReason !== undefined) { fields.push('failure_reason = ?'); params.push(extra.failureReason); }
      if (extra.adminNotified !== undefined) { fields.push('admin_notified = ?'); params.push(extra.adminNotified ? 1 : 0); }
      if (extra.refundedAt !== undefined) { fields.push('refunded_at = ?'); params.push(extra.refundedAt); }

      params.push(id, current.status);
      const info = this.db.prepare(
        `UPDATE orders SET ${fields.join(', ')} WHERE id = ? AND status = ?`
      ).run(...params);

      if (info.changes !== 1) {
        throw new Error(`Concurrent modification on order ${id}`);
      }
      return this.db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    });
    return tx();
  }

  /**
   * Idempotently marks an unpaid order as paid via verified webhook delivery.
   * Returns { order, applied, duplicate }.
   */
  markOrderPaidIdempotent({ orderId, deliveryId, event, payloadHash, paymentId, paymentUtr, paymentStatus }) {
    const tx = this.db.transaction(() => {
      if (deliveryId) {
        const seen = this.db.prepare('SELECT delivery_id FROM webhook_deliveries WHERE delivery_id = ?').get(deliveryId);
        if (seen) {
          const order = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
          return { order, applied: false, duplicate: true };
        }
        this.db.prepare(`
          INSERT INTO webhook_deliveries (delivery_id, order_id, event, payload_hash, received_at)
          VALUES (?, ?, ?, ?, ?)
        `).run(deliveryId, orderId, event, payloadHash, new Date().toISOString());
      }

      const order = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
      if (!order) return { order: null, applied: false, duplicate: false };

      // Already paid or further in lifecycle -> idempotent no-op! Never print twice!
      if ([ORDER_STATES.PAID, ORDER_STATES.PRINTING, ORDER_STATES.PRINTED, ORDER_STATES.DELETED].includes(order.status)) {
        return { order, applied: false, duplicate: true };
      }

      if (order.status !== ORDER_STATES.UNPAID) {
        return { order, applied: false, duplicate: false };
      }

      const now = new Date().toISOString();
      assertValidOrderTransition(order.status, ORDER_STATES.PAID);
      this.db.prepare(`
        UPDATE orders
        SET status = ?,
            paid_at = COALESCE(paid_at, ?),
            payment_id = COALESCE(?, payment_id),
            payment_utr = COALESCE(?, payment_utr),
            payment_status = ?,
            updated_at = ?
        WHERE id = ? AND status = ?
      `).run(
        ORDER_STATES.PAID,
        now,
        paymentId || null,
        paymentUtr || null,
        paymentStatus || event,
        now,
        orderId,
        ORDER_STATES.UNPAID
      );

      return {
        order: this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId),
        applied: true,
        duplicate: false
      };
    });
    return tx();
  }

  recordWebhookObservation({ deliveryId, orderId, event, payloadHash, paymentStatus, paymentUtr }) {
    const tx = this.db.transaction(() => {
      if (deliveryId) {
        const seen = this.db.prepare('SELECT delivery_id FROM webhook_deliveries WHERE delivery_id = ?').get(deliveryId);
        if (seen) return { duplicate: true };
        this.db.prepare(`
          INSERT INTO webhook_deliveries (delivery_id, order_id, event, payload_hash, received_at)
          VALUES (?, ?, ?, ?, ?)
        `).run(deliveryId, orderId, event, payloadHash, new Date().toISOString());
      }
      if (orderId) {
        this.db.prepare(`
          UPDATE orders SET payment_status = ?, payment_utr = COALESCE(?, payment_utr), updated_at = ?
          WHERE id = ? AND status = 'unpaid'
        `).run(paymentStatus, paymentUtr || null, new Date().toISOString(), orderId);
      }
      return { duplicate: false };
    });
    return tx();
  }

  getPaidJobs(limit = 20) {
    return this.db.prepare(`
      SELECT id, status, doc_type, copies, color_mode, size_mode, paid_at, created_at
      FROM orders
      WHERE status = ?
      ORDER BY paid_at ASC, created_at ASC
      LIMIT ?
    `).all(ORDER_STATES.PAID, limit);
  }

  /**
   * Atomically transitions a paid job to printing when agent fetches its file.
   * Also allows re-downloading if already in printing (e.g. connection dropped mid-stream).
   */
  claimJobForFileDownload(id) {
    const tx = this.db.transaction(() => {
      const order = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      if (!order) return null;
      if (order.status === ORDER_STATES.PAID) {
        assertValidOrderTransition(ORDER_STATES.PAID, ORDER_STATES.PRINTING);
        const now = new Date().toISOString();
        this.db.prepare(`
          UPDATE orders SET status = ?, updated_at = ? WHERE id = ? AND status = ?
        `).run(ORDER_STATES.PRINTING, now, id, ORDER_STATES.PAID);
        return this.db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      }
      if (order.status === ORDER_STATES.PRINTING) {
        return order;
      }
      return null;
    });
    return tx();
  }

  markJobPrintedThenDeleted(id) {
    const tx = this.db.transaction(() => {
      const order = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      if (!order) return { order: null, filePath: null };
      const filePath = order.file_path;

      if (order.status === ORDER_STATES.DELETED) {
        return { order, filePath: null };
      }

      const now = new Date().toISOString();
      if (order.status === ORDER_STATES.PAID || order.status === ORDER_STATES.PRINTING) {
        assertValidOrderTransition(order.status, ORDER_STATES.PRINTED);
        this.db.prepare(`
          UPDATE orders SET status = ?, printed_at = COALESCE(printed_at, ?), updated_at = ?
          WHERE id = ?
        `).run(ORDER_STATES.PRINTED, now, now, id);
      } else if (order.status !== ORDER_STATES.PRINTED) {
        throw new Error(`Cannot complete print from state '${order.status}'`);
      }

      assertValidOrderTransition(ORDER_STATES.PRINTED, ORDER_STATES.DELETED);
      this.db.prepare(`
        UPDATE orders SET status = ?, deleted_at = ?, file_path = NULL, updated_at = ?
        WHERE id = ?
      `).run(ORDER_STATES.DELETED, now, now, id);

      return {
        order: this.db.prepare('SELECT * FROM orders WHERE id = ?').get(id),
        filePath
      };
    });
    return tx();
  }

  listOrdersForAdmin({ limit = 100, status = null } = {}) {
    // Deliberately excludes file_path and any personal/OCR fields
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
    if (status) {
      return this.db.prepare(`
        SELECT id, status, amount_paise, currency, doc_type, copies, color_mode, size_mode,
               payment_id, payment_utr, payment_status, created_at, updated_at, paid_at,
               printed_at, deleted_at, failure_reason, admin_notified, refunded_at
        FROM orders
        WHERE status = ?
        ORDER BY created_at DESC
        LIMIT ?
      `).all(status, safeLimit);
    }
    return this.db.prepare(`
      SELECT id, status, amount_paise, currency, doc_type, copies, color_mode, size_mode,
             payment_id, payment_utr, payment_status, created_at, updated_at, paid_at,
             printed_at, deleted_at, failure_reason, admin_notified, refunded_at
      FROM orders
      ORDER BY created_at DESC
      LIMIT ?
    `).all(safeLimit);
  }

  getDailyEarnings(days = 14) {
    // Group paid/printing/printed/deleted(where printed_at is set and not refunded) by UTC/local date
    return this.db.prepare(`
      SELECT substr(paid_at, 1, 10) AS day,
             COUNT(*) AS order_count,
             COALESCE(SUM(amount_paise), 0) AS total_paise
      FROM orders
      WHERE paid_at IS NOT NULL
        AND refunded_at IS NULL
      GROUP BY substr(paid_at, 1, 10)
      ORDER BY day DESC
      LIMIT ?
    `).all(days);
  }

  getTodaySummary() {
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const earnings = this.db.prepare(`
      SELECT COUNT(*) AS count, COALESCE(SUM(amount_paise), 0) AS total_paise
      FROM orders
      WHERE paid_at IS NOT NULL AND refunded_at IS NULL AND substr(paid_at, 1, 10) = ?
    `).get(todayPrefix);

    const active = this.db.prepare(`
      SELECT
        SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS queued,
        SUM(CASE WHEN status = 'printing' THEN 1 ELSE 0 END) AS printing,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed
      FROM orders
    `).get();

    return {
      todayDate: todayPrefix,
      todayOrders: Number(earnings?.count || 0),
      todayEarningsPaise: Number(earnings?.total_paise || 0),
      queuedJobs: Number(active?.queued || 0),
      printingJobs: Number(active?.printing || 0),
      failedJobs: Number(active?.failed || 0)
    };
  }

  createAdminAlert({ orderId, type, message }) {
    const now = new Date().toISOString();
    return this.db.prepare(`
      INSERT INTO admin_alerts (order_id, type, message, created_at) VALUES (?, ?, ?, ?)
    `).run(orderId || null, type, message, now);
  }

  listAdminAlerts(onlyOpen = true) {
    if (onlyOpen) {
      return this.db.prepare(`
        SELECT * FROM admin_alerts WHERE resolved_at IS NULL ORDER BY created_at DESC LIMIT 50
      `).all();
    }
    return this.db.prepare(`
      SELECT * FROM admin_alerts ORDER BY created_at DESC LIMIT 50
    `).all();
  }

  resolveAdminAlert(alertId) {
    const now = new Date().toISOString();
    this.db.prepare('UPDATE admin_alerts SET resolved_at = ? WHERE id = ?').run(now, alertId);
  }

  findExpiredUnpaid(cutoffIso) {
    return this.db.prepare(`
      SELECT * FROM orders WHERE status = 'unpaid' AND created_at <= ?
    `).all(cutoffIso);
  }

  findTimedOutFailedPrints(cutoffIso) {
    return this.db.prepare(`
      SELECT * FROM orders WHERE status = 'failed' AND updated_at <= ?
    `).all(cutoffIso);
  }

  // ==================== Site Settings & AdSlots ====================

  getSiteSettings() {
    const rows = this.db.prepare('SELECT key, value FROM settings').all();
    const map = {};
    for (const r of rows) map[r.key] = r.value;

    const parsedSocial = safeJsonParse(map.social_links_json, {});
    const socialLinks = {
      whatsappChannel: sanitizeSafeUrl(parsedSocial.whatsappChannel || '', ''),
      telegram: sanitizeSafeUrl(parsedSocial.telegram || '', ''),
      facebook: sanitizeSafeUrl(parsedSocial.facebook || '', ''),
      instagram: sanitizeSafeUrl(parsedSocial.instagram || '', ''),
      youtube: sanitizeSafeUrl(parsedSocial.youtube || '', '')
    };

    const adSlots = normalizeAdSlotsMap(safeJsonParse(map.ad_slots_json, {}));

    return {
      bwPricePaise: Number.parseInt(map.bw_price_paise || '500', 10),
      colorPricePaise: Number.parseInt(map.color_price_paise || '1500', 10),
      photo4r6PricePaise: Number.parseInt(map.photo_4r_6_price_paise || '3000', 10),
      photo4r12PricePaise: Number.parseInt(map.photo_4r_12_price_paise || '5000', 10),
      photo4rFullPricePaise: Number.parseInt(map.photo_4r_full_price_paise || '5000', 10),
      photoA4FullPricePaise: Number.parseInt(map.photo_a4_full_price_paise || '12000', 10),
      cafeName: map.cafe_name || 'Sonu Net Point',
      siteTagline: map.site_tagline || 'Print • Form • Job Vacancy • Printout',
      contactAddress: map.contact_address || 'Kinjer, Arwal, Bihar',
      contactPhone: map.contact_phone || '',
      contactWhatsapp: map.contact_whatsapp || '',
      contactEmail: map.contact_email || '',
      socialLinks,
      adsGlobalHeadCode: map.ads_global_head_code || '',
      adSlots
    };
  }

  updateSiteSettings(patch = {}) {
    const now = new Date().toISOString();
    const upsert = this.db.prepare(`
      INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `);
    const current = this.getSiteSettings();
    const tx = this.db.transaction(() => {
      if (patch.cafeName !== undefined) {
        const clean = String(patch.cafeName || '').trim().slice(0, 80);
        if (clean) upsert.run('cafe_name', clean, now);
      }
      if (patch.siteTagline !== undefined) {
        upsert.run('site_tagline', String(patch.siteTagline || '').trim().slice(0, 140), now);
      }
      if (patch.contactAddress !== undefined) {
        upsert.run('contact_address', String(patch.contactAddress || '').trim().slice(0, 200), now);
      }
      if (patch.contactPhone !== undefined) {
        upsert.run('contact_phone', String(patch.contactPhone || '').trim().slice(0, 40), now);
      }
      if (patch.contactWhatsapp !== undefined) {
        upsert.run('contact_whatsapp', String(patch.contactWhatsapp || '').trim().slice(0, 40), now);
      }
      if (patch.contactEmail !== undefined) {
        upsert.run('contact_email', String(patch.contactEmail || '').trim().slice(0, 120), now);
      }
      if (patch.socialLinks !== undefined && typeof patch.socialLinks === 'object') {
        const merged = {
          whatsappChannel: sanitizeSafeUrl(patch.socialLinks.whatsappChannel ?? current.socialLinks.whatsappChannel, ''),
          telegram: sanitizeSafeUrl(patch.socialLinks.telegram ?? current.socialLinks.telegram, ''),
          facebook: sanitizeSafeUrl(patch.socialLinks.facebook ?? current.socialLinks.facebook, ''),
          instagram: sanitizeSafeUrl(patch.socialLinks.instagram ?? current.socialLinks.instagram, ''),
          youtube: sanitizeSafeUrl(patch.socialLinks.youtube ?? current.socialLinks.youtube, '')
        };
        upsert.run('social_links_json', JSON.stringify(merged), now);
      }
      if (patch.adsGlobalHeadCode !== undefined) {
        upsert.run('ads_global_head_code', String(patch.adsGlobalHeadCode || '').trim().slice(0, 12000), now);
      }
      if (patch.adSlots !== undefined) {
        const mergedSlots = { ...current.adSlots };
        for (const [key, val] of Object.entries(patch.adSlots || {})) {
          if (mergedSlots[key] && val && typeof val === 'object') {
            mergedSlots[key] = {
              enabled: Boolean(val.enabled),
              code: typeof val.code === 'string' ? val.code.trim().slice(0, 12000) : mergedSlots[key].code
            };
          }
        }
        upsert.run('ad_slots_json', JSON.stringify(normalizeAdSlotsMap(mergedSlots)), now);
      }
    });
    tx();
    return this.getSiteSettings();
  }

  // ==================== Categories ====================

  listCategories({ navOnly = false, homeOnly = false, includeCounts = false } = {}) {
    const clauses = [];
    if (navOnly) clauses.push('c.show_in_nav = 1');
    if (homeOnly) clauses.push('c.show_on_home = 1');
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

    if (includeCounts) {
      return this.db.prepare(`
        SELECT c.*,
               SUM(CASE WHEN p.status = 'published' THEN 1 ELSE 0 END) AS published_count,
               COUNT(p.id) AS total_count
        FROM categories c
        LEFT JOIN posts p ON p.category_id = c.id
        ${where}
        GROUP BY c.id
        ORDER BY c.sort_order ASC, c.id ASC
      `).all().map((r) => ({
        ...r,
        published_count: Number(r.published_count || 0),
        total_count: Number(r.total_count || 0)
      }));
    }

    return this.db.prepare(`
      SELECT c.* FROM categories c ${where} ORDER BY c.sort_order ASC, c.id ASC
    `).all();
  }

  getCategoryById(id) {
    return this.db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(id)) || null;
  }

  getCategoryBySlug(slug) {
    return this.db.prepare('SELECT * FROM categories WHERE slug = ?').get(String(slug || '').trim()) || null;
  }

  _uniqueCategorySlug(baseSlug, excludeId = null) {
    let candidate = baseSlug;
    let counter = 2;
    while (true) {
      const existing = excludeId
        ? this.db.prepare('SELECT id FROM categories WHERE slug = ? AND id != ?').get(candidate, excludeId)
        : this.db.prepare('SELECT id FROM categories WHERE slug = ?').get(candidate);
      if (!existing) return candidate;
      candidate = `${baseSlug}-${counter++}`;
    }
  }

  createCategory({ name, slug, description = '', colorToken = 'yellow', icon = 'briefcase', sortOrder = 10, showInNav = true, showOnHome = true }) {
    const cleanName = String(name || '').trim().slice(0, 60);
    if (!cleanName) throw new Error('Category name is required.');
    const baseSlug = normalizeSlug(slug || cleanName, 'category');
    const finalSlug = this._uniqueCategorySlug(baseSlug);
    const validColor = ['pink', 'yellow', 'green', 'orange'].includes(colorToken) ? colorToken : 'yellow';
    const now = new Date().toISOString();

    const info = this.db.prepare(`
      INSERT INTO categories (name, slug, description, color_token, icon, sort_order, show_in_nav, show_on_home, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      cleanName,
      finalSlug,
      String(description || '').trim().slice(0, 300),
      validColor,
      String(icon || 'briefcase').trim().slice(0, 30),
      Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 10,
      showInNav ? 1 : 0,
      showOnHome ? 1 : 0,
      now,
      now
    );
    return this.getCategoryById(info.lastInsertRowid);
  }

  updateCategory(id, patch = {}) {
    const current = this.getCategoryById(id);
    if (!current) return null;
    const name = patch.name !== undefined ? String(patch.name || '').trim().slice(0, 60) : current.name;
    if (!name) throw new Error('Category name cannot be empty.');
    const rawSlug = patch.slug !== undefined ? normalizeSlug(patch.slug || name, 'category') : current.slug;
    const slug = this._uniqueCategorySlug(rawSlug, current.id);
    const colorToken = patch.colorToken && ['pink', 'yellow', 'green', 'orange'].includes(patch.colorToken)
      ? patch.colorToken
      : current.color_token;

    const now = new Date().toISOString();
    this.db.prepare(`
      UPDATE categories
      SET name = ?, slug = ?, description = ?, color_token = ?, icon = ?, sort_order = ?,
          show_in_nav = ?, show_on_home = ?, updated_at = ?
      WHERE id = ?
    `).run(
      name,
      slug,
      patch.description !== undefined ? String(patch.description || '').trim().slice(0, 300) : current.description,
      colorToken,
      patch.icon !== undefined ? String(patch.icon || 'briefcase').trim().slice(0, 30) : current.icon,
      patch.sortOrder !== undefined ? Number(patch.sortOrder) || 0 : current.sort_order,
      patch.showInNav !== undefined ? (patch.showInNav ? 1 : 0) : current.show_in_nav,
      patch.showOnHome !== undefined ? (patch.showOnHome ? 1 : 0) : current.show_on_home,
      now,
      current.id
    );
    return this.getCategoryById(current.id);
  }

  deleteCategory(id) {
    const current = this.getCategoryById(id);
    if (!current) return { deleted: false, reason: 'not_found' };
    const countRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM posts WHERE category_id = ?').get(current.id);
    if (Number(countRow?.cnt || 0) > 0) {
      return { deleted: false, reason: 'has_posts' };
    }
    this.db.prepare('DELETE FROM categories WHERE id = ?').run(current.id);
    return { deleted: true };
  }

  // ==================== Posts ====================

  _parsePostRow(row) {
    if (!row) return null;
    return {
      ...row,
      importantDates: safeJsonParse(row.important_dates_json, []),
      links: safeJsonParse(row.links_json, []),
      jobMeta: safeJsonParse(row.job_meta_json, {})
    };
  }

  _uniquePostSlug(baseSlug, excludeId = null) {
    let candidate = baseSlug;
    let counter = 2;
    while (true) {
      const existing = excludeId
        ? this.db.prepare('SELECT id FROM posts WHERE slug = ? AND id != ?').get(candidate, excludeId)
        : this.db.prepare('SELECT id FROM posts WHERE slug = ?').get(candidate);
      if (!existing) return candidate;
      candidate = `${baseSlug}-${counter++}`;
    }
  }

  createPost(data) {
    const title = String(data.title || '').trim().slice(0, 220);
    if (!title) throw new Error('Post title is required.');

    const category = this.getCategoryById(data.categoryId);
    if (!category) throw new Error('Valid category is required.');

    const status = data.status === 'published' ? 'published' : 'draft';
    const now = new Date().toISOString();
    const publishDate = status === 'published'
      ? (data.publishDate ? String(data.publishDate).trim() : now)
      : (data.publishDate ? String(data.publishDate).trim() : null);

    const baseSlug = normalizeSlug(data.slug || title, 'post');
    const finalSlug = this._uniquePostSlug(baseSlug);
    const richContent = sanitizePostHtml(data.richContent || '');
    const importantDates = normalizeImportantDates(data.importantDates);
    const links = normalizeImportantLinks(data.links);
    const featuredImage = sanitizeSafeUrl(data.featuredImage || '', '');
    const lastDate = data.lastDate ? String(data.lastDate).trim().slice(0, 30) : null;
    const autoDeleteDate = data.autoDeleteDate ? String(data.autoDeleteDate).trim().slice(0, 10) : null;
    const schemaType = data.schemaType === 'JobPosting' ? 'JobPosting' : 'Article';
    const jobMeta = data.jobMeta && typeof data.jobMeta === 'object'
      ? {
          organization: String(data.jobMeta.organization || '').trim().slice(0, 140),
          location: String(data.jobMeta.location || 'Arwal, Bihar').trim().slice(0, 140),
          vacancies: String(data.jobMeta.vacancies || '').trim().slice(0, 60),
          qualification: String(data.jobMeta.qualification || '').trim().slice(0, 200),
          startDate: String(data.jobMeta.startDate || '').trim().slice(0, 60),
          paymentLastDate: String(data.jobMeta.paymentLastDate || '').trim().slice(0, 60),
          correctionDate: String(data.jobMeta.correctionDate || '').trim().slice(0, 60),
          admitCardDate: String(data.jobMeta.admitCardDate || '').trim().slice(0, 60),
          resultDate: String(data.jobMeta.resultDate || '').trim().slice(0, 60),
          ageAsOn: String(data.jobMeta.ageAsOn || '').trim().slice(0, 40),
          minAge: String(data.jobMeta.minAge || '').trim().slice(0, 40),
          maxAge: String(data.jobMeta.maxAge || '').trim().slice(0, 40),
          ageNote: String(data.jobMeta.ageNote || '').trim().slice(0, 200),
          documentsRequired: String(data.jobMeta.documentsRequired || '').trim().slice(0, 4000),
          syllabusUrl: sanitizeSafeUrl(data.jobMeta.syllabusUrl || '', ''),
          syllabus: String(data.jobMeta.syllabus || '').trim().slice(0, 4000)
        }
      : {};

    const info = this.db.prepare(`
      INSERT INTO posts (
        title, slug, category_id, short_description, rich_content,
        important_dates_json, links_json, featured_image, last_date, auto_delete_date,
        publish_date, status, schema_type, job_meta_json, views, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(
      title,
      finalSlug,
      category.id,
      String(data.shortDescription || '').trim().slice(0, 500),
      richContent,
      JSON.stringify(importantDates),
      JSON.stringify(links),
      featuredImage,
      lastDate || null,
      autoDeleteDate || null,
      publishDate,
      status,
      schemaType,
      JSON.stringify(jobMeta),
      now,
      now
    );

    return this.getPostById(info.lastInsertRowid);
  }

  updatePost(id, patch = {}) {
    const current = this.getPostById(id);
    if (!current) return null;

    const title = patch.title !== undefined ? String(patch.title || '').trim().slice(0, 220) : current.title;
    if (!title) throw new Error('Post title cannot be empty.');

    let categoryId = current.category_id;
    if (patch.categoryId !== undefined) {
      const cat = this.getCategoryById(patch.categoryId);
      if (!cat) throw new Error('Valid category is required.');
      categoryId = cat.id;
    }

    const status = patch.status !== undefined
      ? (patch.status === 'published' ? 'published' : 'draft')
      : current.status;

    const now = new Date().toISOString();
    let publishDate = current.publish_date;
    if (patch.publishDate !== undefined) {
      publishDate = patch.publishDate ? String(patch.publishDate).trim() : null;
    }
    if (status === 'published' && !publishDate) {
      publishDate = now;
    }

    const rawSlug = patch.slug !== undefined ? normalizeSlug(patch.slug || title, 'post') : current.slug;
    const slug = this._uniquePostSlug(rawSlug, current.id);

    const richContent = patch.richContent !== undefined
      ? sanitizePostHtml(patch.richContent || '')
      : current.rich_content;
    const importantDates = patch.importantDates !== undefined
      ? normalizeImportantDates(patch.importantDates)
      : current.importantDates;
    const links = patch.links !== undefined
      ? normalizeImportantLinks(patch.links)
      : current.links;
    const featuredImage = patch.featuredImage !== undefined
      ? sanitizeSafeUrl(patch.featuredImage || '', '')
      : current.featured_image;
    const lastDate = patch.lastDate !== undefined
      ? (patch.lastDate ? String(patch.lastDate).trim().slice(0, 30) : null)
      : current.last_date;
    const autoDeleteDate = patch.autoDeleteDate !== undefined
      ? (patch.autoDeleteDate ? String(patch.autoDeleteDate).trim().slice(0, 10) : null)
      : current.auto_delete_date;
    const schemaType = patch.schemaType !== undefined
      ? (patch.schemaType === 'JobPosting' ? 'JobPosting' : 'Article')
      : current.schema_type;
    const jobMeta = patch.jobMeta !== undefined && typeof patch.jobMeta === 'object'
      ? {
          organization: String(patch.jobMeta.organization || '').trim().slice(0, 140),
          location: String(patch.jobMeta.location || 'Arwal, Bihar').trim().slice(0, 140),
          vacancies: String(patch.jobMeta.vacancies || '').trim().slice(0, 60),
          qualification: String(patch.jobMeta.qualification || '').trim().slice(0, 200),
          startDate: String(patch.jobMeta.startDate || '').trim().slice(0, 60),
          paymentLastDate: String(patch.jobMeta.paymentLastDate || '').trim().slice(0, 60),
          correctionDate: String(patch.jobMeta.correctionDate || '').trim().slice(0, 60),
          admitCardDate: String(patch.jobMeta.admitCardDate || '').trim().slice(0, 60),
          resultDate: String(patch.jobMeta.resultDate || '').trim().slice(0, 60),
          ageAsOn: String(patch.jobMeta.ageAsOn || '').trim().slice(0, 40),
          minAge: String(patch.jobMeta.minAge || '').trim().slice(0, 40),
          maxAge: String(patch.jobMeta.maxAge || '').trim().slice(0, 40),
          ageNote: String(patch.jobMeta.ageNote || '').trim().slice(0, 200),
          documentsRequired: String(patch.jobMeta.documentsRequired || '').trim().slice(0, 4000),
          syllabusUrl: sanitizeSafeUrl(patch.jobMeta.syllabusUrl || '', ''),
          syllabus: String(patch.jobMeta.syllabus || '').trim().slice(0, 4000)
        }
      : current.jobMeta;

    this.db.prepare(`
      UPDATE posts
      SET title = ?, slug = ?, category_id = ?, short_description = ?, rich_content = ?,
          important_dates_json = ?, links_json = ?, featured_image = ?, last_date = ?, auto_delete_date = ?,
          publish_date = ?, status = ?, schema_type = ?, job_meta_json = ?, updated_at = ?
      WHERE id = ?
    `).run(
      title,
      slug,
      categoryId,
      patch.shortDescription !== undefined
        ? String(patch.shortDescription || '').trim().slice(0, 500)
        : current.short_description,
      richContent,
      JSON.stringify(importantDates),
      JSON.stringify(links),
      featuredImage,
      lastDate || null,
      autoDeleteDate || null,
      publishDate,
      status,
      schemaType,
      JSON.stringify(jobMeta),
      now,
      current.id
    );

    return this.getPostById(current.id);
  }

  deleteExpiredPosts(todayYmd) {
    if (!todayYmd) return 0;
    const info = this.db.prepare(`
      DELETE FROM posts
      WHERE auto_delete_date IS NOT NULL
        AND auto_delete_date != ''
        AND auto_delete_date < ?
    `).run(String(todayYmd).slice(0, 10));
    return info.changes;
  }

  saveUploadedAsset(filename, mimeType, data) {
    const cleanName = path.basename(String(filename || ''));
    if (!cleanName || !Buffer.isBuffer(data)) return;
    this.db.prepare(`
      INSERT INTO uploaded_assets (filename, mime_type, data, created_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(filename) DO UPDATE SET mime_type = excluded.mime_type, data = excluded.data
    `).run(cleanName, String(mimeType || 'image/png'), data, new Date().toISOString());
  }

  getUploadedAsset(filename) {
    const cleanName = path.basename(String(filename || ''));
    if (!cleanName) return null;
    return this.db.prepare('SELECT filename, mime_type, data FROM uploaded_assets WHERE filename = ?').get(cleanName) || null;
  }

  deletePost(id) {
    const info = this.db.prepare('DELETE FROM posts WHERE id = ?').run(Number(id));
    return info.changes > 0;
  }

  getPostById(id) {
    const row = this.db.prepare(`
      SELECT p.*, c.name AS category_name, c.slug AS category_slug, c.color_token AS category_color
      FROM posts p
      JOIN categories c ON c.id = p.category_id
      WHERE p.id = ?
    `).get(Number(id));
    return this._parsePostRow(row);
  }

  getPublishedPostBySlug(slug) {
    const row = this.db.prepare(`
      SELECT p.*, c.name AS category_name, c.slug AS category_slug, c.color_token AS category_color
      FROM posts p
      JOIN categories c ON c.id = p.category_id
      WHERE p.slug = ? AND p.status = 'published'
    `).get(String(slug || '').trim());
    return this._parsePostRow(row);
  }

  incrementPostViews(id) {
    this.db.prepare('UPDATE posts SET views = views + 1 WHERE id = ?').run(Number(id));
  }

  listPublicPosts({ categoryId = null, q = '', limit = 15, offset = 0 } = {}) {
    const clauses = ["p.status = 'published'"];
    const params = [];

    if (categoryId) {
      clauses.push('p.category_id = ?');
      params.push(Number(categoryId));
    }
    const cleanQ = String(q || '').trim();
    if (cleanQ) {
      const pattern = `%${escapeSqlLike(cleanQ)}%`;
      clauses.push("(p.title LIKE ? ESCAPE '\\' OR p.short_description LIKE ? ESCAPE '\\' OR p.rich_content LIKE ? ESCAPE '\\')");
      params.push(pattern, pattern, pattern);
    }

    const where = `WHERE ${clauses.join(' AND ')}`;
    const totalRow = this.db.prepare(`SELECT COUNT(*) AS cnt FROM posts p ${where}`).get(...params);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 15));
    const safeOffset = Math.max(0, Number(offset) || 0);

    const rows = this.db.prepare(`
      SELECT p.*, c.name AS category_name, c.slug AS category_slug, c.color_token AS category_color
      FROM posts p
      JOIN categories c ON c.id = p.category_id
      ${where}
      ORDER BY COALESCE(p.publish_date, p.created_at) DESC, p.id DESC
      LIMIT ? OFFSET ?
    `).all(...params, safeLimit, safeOffset);

    return {
      total: Number(totalRow?.cnt || 0),
      posts: rows.map((r) => this._parsePostRow(r))
    };
  }

  listAdminPosts({ categoryId = null, status = '', q = '', limit = 100, offset = 0 } = {}) {
    const clauses = [];
    const params = [];

    if (categoryId) {
      clauses.push('p.category_id = ?');
      params.push(Number(categoryId));
    }
    if (status === 'draft' || status === 'published') {
      clauses.push('p.status = ?');
      params.push(status);
    }
    const cleanQ = String(q || '').trim();
    if (cleanQ) {
      const pattern = `%${escapeSqlLike(cleanQ)}%`;
      clauses.push("(p.title LIKE ? ESCAPE '\\' OR p.short_description LIKE ? ESCAPE '\\' OR p.slug LIKE ? ESCAPE '\\')");
      params.push(pattern, pattern, pattern);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
    const safeOffset = Math.max(0, Number(offset) || 0);

    const totalRow = this.db.prepare(`SELECT COUNT(*) AS cnt FROM posts p ${where}`).get(...params);
    const rows = this.db.prepare(`
      SELECT p.*, c.name AS category_name, c.slug AS category_slug, c.color_token AS category_color
      FROM posts p
      JOIN categories c ON c.id = p.category_id
      ${where}
      ORDER BY p.updated_at DESC, p.id DESC
      LIMIT ? OFFSET ?
    `).all(...params, safeLimit, safeOffset);

    return {
      total: Number(totalRow?.cnt || 0),
      posts: rows.map((r) => this._parsePostRow(r))
    };
  }

  listRecentPublishedPosts(limit = 8, excludeId = null) {
    const clauses = ["p.status = 'published'"];
    const params = [];
    if (excludeId) {
      clauses.push('p.id != ?');
      params.push(Number(excludeId));
    }
    return this.db.prepare(`
      SELECT p.id, p.title, p.slug, p.featured_image, p.publish_date, p.last_date,
             c.name AS category_name, c.slug AS category_slug, c.color_token AS category_color
      FROM posts p
      JOIN categories c ON c.id = p.category_id
      WHERE ${clauses.join(' AND ')}
      ORDER BY COALESCE(p.publish_date, p.created_at) DESC, p.id DESC
      LIMIT ?
    `).all(...params, Math.min(30, Math.max(1, Number(limit) || 8)));
  }

  getHomeCategoryFeeds(postsPerCategory = 12) {
    const categories = this.listCategories({ homeOnly: true, includeCounts: true });
    const stmtByCat = this.db.prepare(`
      SELECT p.id, p.title, p.slug, p.publish_date, p.last_date
      FROM posts p
      WHERE p.status = 'published' AND p.category_id = ?
      ORDER BY COALESCE(p.publish_date, p.created_at) DESC, p.id DESC
      LIMIT ?
    `);
    const stmtLatestAll = this.db.prepare(`
      SELECT p.id, p.title, p.slug, p.publish_date, p.last_date
      FROM posts p
      WHERE p.status = 'published'
      ORDER BY COALESCE(p.publish_date, p.created_at) DESC, p.id DESC
      LIMIT ?
    `);

    return categories.map((cat) => {
      // 'latest-update' aggregates newest published posts across all categories (just like reference site)
      const items = cat.slug === 'latest-update'
        ? stmtLatestAll.all(postsPerCategory)
        : stmtByCat.all(cat.id, postsPerCategory);
      return { category: cat, posts: items };
    });
  }

  getCmsOverviewStats() {
    const row = this.db.prepare(`
      SELECT
        COUNT(*) AS total_posts,
        SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draft_posts,
        SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published_posts,
        COALESCE(SUM(views), 0) AS total_views
      FROM posts
    `).get();
    const catCount = this.db.prepare('SELECT COUNT(*) AS cnt FROM categories').get();
    return {
      totalPosts: Number(row?.total_posts || 0),
      draftPosts: Number(row?.draft_posts || 0),
      publishedPosts: Number(row?.published_posts || 0),
      totalViews: Number(row?.total_views || 0),
      totalCategories: Number(catCount?.cnt || 0)
    };
  }

  listPublishedSitemapEntries() {
    const categories = this.db.prepare('SELECT slug, updated_at FROM categories ORDER BY sort_order ASC').all();
    const posts = this.db.prepare(`
      SELECT slug, updated_at, publish_date
      FROM posts
      WHERE status = 'published'
      ORDER BY COALESCE(publish_date, created_at) DESC
    `).all();
    return { categories, posts };
  }

  // ==================== Admin Users & Sessions ====================

  upsertAdminUser({ username, passwordHash }) {
    const cleanUser = String(username || '').trim();
    if (!cleanUser) throw new Error('Username is required.');
    const now = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO admin_users (username, password_hash, created_at, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(username) DO UPDATE SET password_hash = excluded.password_hash, updated_at = excluded.updated_at
    `).run(cleanUser, passwordHash, now, now);
    return this.getAdminByUsername(cleanUser);
  }

  getAdminByUsername(username) {
    return this.db.prepare('SELECT * FROM admin_users WHERE username = ?').get(String(username || '').trim()) || null;
  }

  countAdminUsers() {
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM admin_users').get();
    return Number(row?.cnt || 0);
  }

  updateAdminLastLogin(userId) {
    this.db.prepare('UPDATE admin_users SET last_login_at = ? WHERE id = ?').run(new Date().toISOString(), Number(userId));
  }

  createAdminSession({ tokenHash, userId, csrfToken, expiresAt, ipAddress = '', userAgent = '' }) {
    const now = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO admin_sessions (session_id, user_id, csrf_token, ip_address, user_agent, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(tokenHash, Number(userId), csrfToken, String(ipAddress).slice(0, 120), String(userAgent).slice(0, 240), expiresAt, now);
  }

  getValidAdminSession(tokenHash) {
    const now = new Date().toISOString();
    return this.db.prepare(`
      SELECT s.*, u.username
      FROM admin_sessions s
      JOIN admin_users u ON u.id = s.user_id
      WHERE s.session_id = ? AND s.revoked_at IS NULL AND s.expires_at > ?
    `).get(tokenHash, now) || null;
  }

  revokeAdminSession(tokenHash) {
    if (!tokenHash) return;
    this.db.prepare('UPDATE admin_sessions SET revoked_at = ? WHERE session_id = ?').run(new Date().toISOString(), tokenHash);
  }

  pruneExpiredAdminSessions() {
    const now = new Date().toISOString();
    this.db.prepare('DELETE FROM admin_sessions WHERE expires_at <= ? OR revoked_at IS NOT NULL').run(now);
  }
}
