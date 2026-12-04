import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { PROJECT_ROOT } from './config.js';
import { CafeDatabase } from './db.js';
import { PrivateFileStore } from './services/fileStore.js';
import { PublicImageStore } from './services/publicImageStore.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createUploadMiddleware, createPublicImageUploadMiddleware } from './middleware/upload.js';
import { createOrderRoutes } from './routes/orders.js';
import { createWebhookProcessor } from './routes/webhook.js';
import { createAgentRoutes } from './routes/agent.js';
import { createAdminRoutes } from './routes/admin.js';
import { createAdminCmsRoutes } from './routes/adminCms.js';
import { createPublicRoutes } from './routes/public.js';
import { renderDocument, hasAnyEnabledAd, escapeHtml } from './views/layout.js';
import { renderPrintPageBody } from './views/printShell.js';
import { renderNotFoundPage } from './views/notFoundView.js';

export function createApp(config, options = {}) {
  const db = new CafeDatabase(config);
  const fileStore = new PrivateFileStore(config.uploadTmpDir);
  const publicImageStore = new PublicImageStore(config.publicUploadsDir);
  const auth = createAuthMiddleware(config, db);
  const uploadMiddleware = createUploadMiddleware(config);
  const imageUploadMiddleware = createPublicImageUploadMiddleware(config);
  const processWebhookEvent = createWebhookProcessor({ db, config });
  const razorpayClientFactory = options.razorpayClientFactory || null;

  const app = express();
  if (config.trustProxy) {
    app.set('trust proxy', 1);
  }
  app.disable('x-powered-by');

  const fontStyleHosts = ["'self'", 'https://api.fontshare.com', 'https://fonts.googleapis.com'];
  const fontSrcHosts = ["'self'", 'https://cdn.fontshare.com', 'https://fonts.gstatic.com'];

  const baseCspDirectives = {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: fontStyleHosts,
    imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
    connectSrc: ["'self'"],
    fontSrc: fontSrcHosts,
    objectSrc: ["'none'"],
    frameAncestors: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    upgradeInsecureRequests: config.isProd ? [] : null
  };

  app.use(helmet({
    contentSecurityPolicy: { directives: baseCspDirectives },
    crossOriginEmbedderPolicy: false,
    hsts: config.isProd ? undefined : false
  }));

  // HTTPS enforcement in production (skip health check for container probes)
  if (config.isProd) {
    app.use((req, res, next) => {
      if (req.path === '/api/health') return next();
      const proto = req.headers['x-forwarded-proto'];
      if (req.secure || proto === 'https') return next();
      return res.status(403).json({ error: 'HTTPS is required in production.' });
    });
  }

  // Strict CORS allowlist (always allow same-origin host or forwarded Vercel/proxy host)
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const reqOrigin = `${req.protocol}://${req.get('host')}`;
    const fwdHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    const fwdOrigin = fwdHost ? `https://${fwdHost}` : '';
    if (
      !origin ||
      origin === reqOrigin ||
      (fwdOrigin && origin === fwdOrigin) ||
      config.allowedOrigins.includes(origin)
    ) {
      return cors({ origin: true, credentials: true })(req, res, next);
    }
    return res.status(403).json({ error: 'CORS origin not allowed' });
  });

  // Trigger optional Neon DB snapshot sync after mutating requests succeed
  if (typeof options.onDbMutate === 'function') {
    app.use((req, res, next) => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        res.on('finish', () => {
          if (res.statusCode < 500) options.onDbMutate();
        });
      }
      next();
    });
  }

  // Rate limiting (general API + stricter admin login rate limit)
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: config.nodeEnv === 'test' ? 2000 : 300,
    standardHeaders: true,
    legacyHeaders: false
  });
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: config.nodeEnv === 'test' ? 100 : 12,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many login attempts. Try again later.' }
  });

  app.use('/api', apiLimiter);
  app.use(`${config.adminApiPath}/login`, loginLimiter);

  // Webhook MUST receive raw unparsed bytes BEFORE express.json() for HMAC-SHA256 verification
  app.post(
    ['/api/webhook/payment', '/api/youpi-webhook'],
    express.raw({ type: 'application/json', limit: '256kb' }),
    (req, res) => {
      const rawBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
      const result = processWebhookEvent({ rawBuffer, headers: req.headers });
      return res.status(result.statusCode).json(result.body);
    }
  );

  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', mode: config.paymentMode });
  });

  // Existing Print Tool & Print Agent APIs (unchanged contract)
  app.use('/api', createOrderRoutes({
    db,
    fileStore,
    config,
    uploadMiddleware,
    processWebhookEvent,
    razorpayClientFactory
  }));

  app.use('/api/agent', createAgentRoutes({
    db,
    fileStore,
    requireAgentAuth: auth.requireAgentAuth
  }));

  // Hidden Admin APIs (mounted ONLY at secret config.adminApiPath)
  app.use(config.adminApiPath, createAdminRoutes({
    db,
    fileStore,
    config,
    requireAdminAuth: auth.requireAdminAuth,
    requireAdminCsrf: auth.requireAdminCsrf,
    authenticateAdminRequest: auth.authenticateAdminRequest,
    issueAdminSession: auth.issueAdminSession,
    revokeCurrentSession: auth.revokeCurrentSession
  }));

  app.use(config.adminApiPath, createAdminCmsRoutes({
    db,
    publicImageStore,
    imageUploadMiddleware,
    requireAdminAuth: auth.requireAdminAuth,
    requireAdminCsrf: auth.requireAdminCsrf
  }));

  const webDir = path.join(PROJECT_ROOT, 'web');
  const adminDir = path.join(PROJECT_ROOT, 'admin');
  const adminHtmlPath = path.join(adminDir, 'index.html');

  // Shared public assets & uploaded post thumbnails (NEVER tmp_uploads!)
  app.use('/web/assets', express.static(path.join(webDir, 'assets')));
  app.get('/manifest.webmanifest', (req, res) => {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.sendFile(path.join(webDir, 'assets', 'manifest.webmanifest'));
  });
  app.get('/sw.js', (req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(path.join(webDir, 'assets', 'sw.js'));
  });
  app.get('/favicon.ico', (req, res) => {
    const customLogo = path.join(webDir, 'assets', 'logo.png');
    if (fs.existsSync(customLogo)) {
      return res.sendFile(customLogo);
    }
    res.type('image/svg+xml');
    return res.send(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' +
      '<rect width="32" height="32" rx="8" fill="#14223B"/>' +
      '<path d="M16 0h8a8 8 0 0 1 8 8v16a8 8 0 0 1-8 8h-8V0Z" fill="#EB7B26"/>' +
      '<text x="16" y="21" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="14" fill="#FFFFFF">SN</text>' +
      '</svg>'
    );
  });
  app.use('/uploads', express.static(config.publicUploadsDir, {
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }
  }));
  app.get('/uploads/:filename', (req, res, next) => {
    const asset = db.getUploadedAsset(req.params.filename);
    if (!asset) return next();
    res.type(asset.mime_type || 'image/png');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(asset.data);
  });

  // Hidden Admin Dashboard (served ONLY at secret config.adminPath with strict noindex & no-store)
  const adminCsp = helmet.contentSecurityPolicy({
    directives: {
      ...baseCspDirectives,
      scriptSrc: ["'self'"]
    }
  });
  const setAdminSecurityHeaders = (res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.setHeader('Cache-Control', 'no-store');
  };

  app.get([config.adminPath, `${config.adminPath}/`], adminCsp, (req, res) => {
    setAdminSecurityHeaders(res);
    let html = fs.readFileSync(adminHtmlPath, 'utf8');
    // Inject active hidden endpoints safely into admin shell without hardcoding secret path in client JS
    html = html
      .replaceAll('__ADMIN_PATH__', escapeHtml(config.adminPath))
      .replaceAll('__ADMIN_API_PATH__', escapeHtml(config.adminApiPath));
    res.type('text/html; charset=utf-8').send(html);
  });

  app.use(config.adminPath, adminCsp, (req, res, next) => {
    setAdminSecurityHeaders(res);
    return next();
  }, express.static(adminDir, { index: false }));

  // Public Site Routes & Helper
  const publicBundle = createPublicRoutes({ db, config });

  // Dynamic public CSP: strict 'self' unless admin explicitly enabled ad scripts or ADSENSE_CLIENT_ID is set
  const publicPortalCsp = (req, res, next) => {
    const settings = db.getSiteSettings();
    const hasEnvAdsense = /^ca-pub-\d{10,}$/.test(config.adsenseClientId || '');
    const adsActive = hasAnyEnabledAd(settings) || hasEnvAdsense;
    const directives = adsActive
      ? {
          ...baseCspDirectives,
          scriptSrc: [
            "'self'",
            "'unsafe-inline'",
            'https://pagead2.googlesyndication.com',
            'https://partner.googleadservices.com',
            'https://tpc.googlesyndication.com',
            'https://www.googletagservices.com',
            'https://adservice.google.com',
            'https://ep1.adtrafficquality.google',
            'https://ep2.adtrafficquality.google'
          ],
          styleSrc: [...fontStyleHosts, "'unsafe-inline'"],
          connectSrc: [
            "'self'",
            'https://pagead2.googlesyndication.com',
            'https://googleads.g.doubleclick.net',
            'https://ep1.adtrafficquality.google',
            'https://ep2.adtrafficquality.google'
          ],
          frameSrc: [
            "'self'",
            'https://googleads.g.doubleclick.net',
            'https://tpc.googlesyndication.com',
            'https://ep2.adtrafficquality.google',
            'https://www.google.com'
          ]
        }
      : baseCspDirectives;

    return helmet.contentSecurityPolicy({ directives })(req, res, next);
  };

  app.use('/', publicPortalCsp, publicBundle.router);

  // Integrated Print Service Section at /print (NO third-party ads; OpenCV WASM + Razorpay Checkout CSP scoped here)
  const printCsp = helmet.contentSecurityPolicy({
    directives: {
      ...baseCspDirectives,
      scriptSrc: ["'self'", "'unsafe-eval'", "'wasm-unsafe-eval'", 'https://checkout.razorpay.com', 'https://*.razorpay.com'],
      styleSrc: [...fontStyleHosts, "'unsafe-inline'"],
      frameSrc: ["'self'", 'blob:', 'https://api.razorpay.com', 'https://checkout.razorpay.com', 'https://*.razorpay.com'],
      connectSrc: ["'self'", 'https://api.razorpay.com', 'https://lumberjack.razorpay.com', 'https://checkout.razorpay.com', 'https://*.razorpay.com']
    }
  });

  app.get(['/print', '/print/'], printCsp, (req, res) => {
    const { siteSettings, allCats, navCategories } = publicBundle.buildNavData();
    const html = renderDocument({
      title: 'Self-Service Print',
      description: `Scan documents from your phone, auto-crop A4, pay via UPI & print instantly at ${siteSettings.cafeName} (${siteSettings.contactAddress}). Files auto-deleted after printing.`,
      canonicalUrl: `${config.publicUrl}/print`,
      siteSettings,
      navCategories,
      footerCategories: allCats,
      activePath: '/print',
      showAds: false,
      extraHeadHtml: '<link rel="stylesheet" href="/print/styles.css">',
      bodyHtml: renderPrintPageBody({ siteSettings }),
      extraFooterScripts: [
        '<script defer src="/print/vendor/pdf-lib.min.js"></script>',
        '<script async src="/print/vendor/opencv.js"></script>',
        '<script src="https://checkout.razorpay.com/v1/checkout.js"></script>',
        '<script type="module" src="/print/app.js"></script>'
      ].join('\n  ')
    });
    res.type('text/html; charset=utf-8').send(html);
  });

  app.get('/payment-success', (req, res) => {
    const orderId = String(req.query.orderId || '').trim();
    return res.redirect(302, orderId ? `/print?orderId=${encodeURIComponent(orderId)}` : '/print');
  });

  app.get('/print/index.html', (req, res) => res.redirect(301, '/print'));
  app.use('/print', printCsp, express.static(webDir, { index: false }));

  // Normal public 404 for unknown routes AND any guessed admin URLs (/admin, /wp-admin, /api/admin, etc.)
  app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Not found' });
    }
    const { siteSettings, allCats, navCategories } = publicBundle.buildNavData();
    const html = renderDocument({
      title: '404 Page Not Found',
      siteSettings,
      navCategories,
      footerCategories: allCats,
      activePath: req.path,
      showAds: false,
      bodyHtml: renderNotFoundPage({ siteSettings, pathLabel: req.path })
    });
    return res.status(404).type('text/html; charset=utf-8').send(html);
  });

  // Global error handler (no sensitive stack/data leak)
  app.use((err, req, res, next) => {
    if (err && err.message === 'CORS origin not allowed') {
      return res.status(403).json({ error: 'Origin not allowed' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  });

  return { app, db, fileStore, publicImageStore, processWebhookEvent };
}
