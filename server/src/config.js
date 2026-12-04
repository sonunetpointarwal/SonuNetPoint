import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const PROJECT_ROOT = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

function parseBool(val, fallback = false) {
  if (val === undefined || val === null || val === '') return fallback;
  return String(val).trim().toLowerCase() === 'true';
}

function parseIntPositive(val, fallback) {
  const n = Number.parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function parseRupeesToPaise(val, fallbackRupees) {
  const num = Number(val);
  const effective = Number.isFinite(num) && num > 0 ? num : fallbackRupees;
  return Math.round(effective * 100);
}

export function normalizeRoutePath(raw, fallback) {
  const src = String(raw || fallback || '').trim();
  const withLeading = src.startsWith('/') ? src : `/${src}`;
  const cleaned = withLeading.replace(/\/{2,}/g, '/').replace(/\/+$/, '');
  return cleaned || fallback;
}

export function getConfig(overrides = {}) {
  const env = { ...process.env, ...overrides };
  const nodeEnv = env.NODE_ENV || 'development';
  const port = parseIntPositive(env.PORT, 3000);
  const publicUrl = (env.PUBLIC_URL || `http://localhost:${port}`).replace(/\/+$/, '');

  const rawOrigins = (env.ALLOWED_ORIGINS || publicUrl)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const resolveRel = (p, fallback) => {
    const raw = p || fallback;
    if (raw === ':memory:') return ':memory:';
    return path.isAbsolute(raw) ? raw : path.resolve(PROJECT_ROOT, raw);
  };

  const adminPath = normalizeRoutePath(env.ADMIN_PATH, '/sn-panel-x7k2');
  const adminApiPath = normalizeRoutePath(env.ADMIN_API_PATH, `/api${adminPath}`);

  return {
    nodeEnv,
    isProd: nodeEnv === 'production',
    port,
    publicUrl,
    trustProxy: parseBool(env.TRUST_PROXY, nodeEnv === 'production'),
    allowedOrigins: rawOrigins,
    databaseUrl: String(env.DATABASE_URL || '').trim(),
    dbPath: resolveRel(env.DB_PATH, './server/data/cafe_print.sqlite'),
    uploadTmpDir: resolveRel(env.UPLOAD_TMP_DIR, './server/tmp_uploads'),
    publicUploadsDir: resolveRel(env.PUBLIC_UPLOADS_DIR, './server/public_uploads'),
    maxUploadBytes: parseIntPositive(env.MAX_UPLOAD_MB, 20) * 1024 * 1024,
    maxImageUploadBytes: parseIntPositive(env.MAX_IMAGE_UPLOAD_MB, 5) * 1024 * 1024,
    agentSecret: env.AGENT_SECRET || 'dev-agent-secret-change-in-production-32chars',
    adminPath,
    adminApiPath,
    adminUsername: (env.ADMIN_USERNAME || 'admin').trim(),
    adminPassword: env.ADMIN_PASSWORD || 'admin1234',
    adminSessionSecret: env.ADMIN_SESSION_SECRET || 'dev-admin-session-secret-change-me-32chars',
    adminSessionTtlMs: parseIntPositive(env.ADMIN_SESSION_TTL_HOURS, 12) * 60 * 60 * 1000,
    defaultBwPricePaise: parseRupeesToPaise(env.DEFAULT_BW_PRICE_INR, 10),
    defaultColorPricePaise: parseRupeesToPaise(env.DEFAULT_COLOR_PRICE_INR, 15),
    photo4r6PricePaise: parseRupeesToPaise(env.PHOTO_4R_6_PRICE_INR, 30),
    photo4r12PricePaise: parseRupeesToPaise(env.PHOTO_4R_12_PRICE_INR, 50),
    photo4rFullPricePaise: parseRupeesToPaise(env.PHOTO_4R_FULL_PRICE_INR, 50),
    photoA4FullPricePaise: parseRupeesToPaise(env.PHOTO_A4_FULL_PRICE_INR, 120),
    cafeName: (env.CAFE_NAME || 'Sonu Net Point').trim(),
    siteTagline: (env.SITE_TAGLINE || 'Print • Form • Job Vacancy • Printout').trim(),
    contactAddress: (env.CONTACT_ADDRESS || 'Kinjer, Arwal, Bihar').trim(),
    contactPhone: (env.CONTACT_PHONE || '9801854128').trim(),
    contactWhatsapp: (env.CONTACT_WHATSAPP || '9801854128').trim(),
    contactEmail: (env.CONTACT_EMAIL || 'sonunetpointarwal@gmail.com').trim(),
    googleSiteVerification: (env.GOOGLE_SITE_VERIFICATION || '').trim(),
    paymentMode: (env.PAYMENT_MODE || '').trim().toLowerCase() || ((env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) ? 'razorpay' : 'mock'),
    razorpayKeyId: (env.RAZORPAY_KEY_ID || '').trim(),
    razorpayKeySecret: (env.RAZORPAY_KEY_SECRET || '').trim(),
    mockUpiVpa: (env.MOCK_UPI_VPA || 'cafe@upi').trim(),
    mockPayeeName: (env.MOCK_PAYEE_NAME || env.CAFE_NAME || 'Sonu Net Point').trim(),
    youpiApiUrl: (env.YOUPI_GATEWAY_URL || env.YOUPI_API_URL || 'http://localhost:6100').replace(/\/+$/, ''),
    youpiMerchantId: (env.YOUPI_MERCHANT_ID || '').trim(),
    youpiMerchantKey: (env.YOUPI_MERCHANT_KEY || '').trim(),
    youpiWebhookSecret: (env.YOUPI_WEBHOOK_SECRET || '').trim(),
    youpiAcceptObservedSuccess: parseBool(env.YOUPI_ACCEPT_OBSERVED_SUCCESS, false),
    youpiAutoActivate: parseBool(env.YOUPI_AUTO_ACTIVATE, false),
    cleanupIntervalMs: parseIntPositive(env.CLEANUP_INTERVAL_MINUTES, 5) * 60 * 1000,
    unpaidTtlMs: parseIntPositive(env.UNPAID_TTL_MINUTES, 20) * 60 * 1000,
    failedPrintTtlMs: parseIntPositive(env.FAILED_PRINT_TTL_MINUTES, 60) * 60 * 1000,
    adsenseClientId: String(env.ADSENSE_CLIENT_ID || 'ca-pub-2234752745300360').trim(),
    adsenseSlotId: String(env.ADSENSE_SLOT_ID || '').trim()
  };
}

export function validateProductionConfig(config) {
  if (!config.isProd) return;
  const insecureDefaults = [
    'dev-agent-secret-change-in-production-32chars',
    'change-this-long-random-agent-secret-at-least-32-chars',
    'admin1234',
    'change-this-strong-admin-password',
    'dev-admin-session-secret-change-me-32chars',
    'change-this-long-random-session-secret-32-chars'
  ];
  const reservedAdminPaths = ['/', '/admin', '/print', '/api', '/category', '/post', '/search', '/uploads', '/assets'];
  if (reservedAdminPaths.includes(config.adminPath) || config.adminPath.length < 6) {
    throw new Error('Production error: ADMIN_PATH must be a non-obvious custom path (min 6 chars, never /admin).');
  }
  if (!config.adminUsername || config.adminUsername.length < 3) {
    throw new Error('Production error: ADMIN_USERNAME must be at least 3 characters.');
  }
  if (insecureDefaults.includes(config.agentSecret) || config.agentSecret.length < 24) {
    throw new Error('Production error: AGENT_SECRET must be a strong random secret (>= 24 chars).');
  }
  if (insecureDefaults.includes(config.adminPassword) || config.adminPassword.length < 8) {
    throw new Error('Production error: ADMIN_PASSWORD must be changed from default (>= 8 chars).');
  }
  if (insecureDefaults.includes(config.adminSessionSecret) || config.adminSessionSecret.length < 24) {
    throw new Error('Production error: ADMIN_SESSION_SECRET must be changed from default (>= 24 chars).');
  }
  if (config.paymentMode === 'youpi') {
    if (!config.youpiMerchantId || !config.youpiMerchantKey || !config.youpiWebhookSecret) {
      throw new Error('Production error: YOUPI_MERCHANT_ID, YOUPI_MERCHANT_KEY, and YOUPI_WEBHOOK_SECRET are required when PAYMENT_MODE=youpi.');
    }
  }
  if (config.paymentMode === 'razorpay') {
    if (!config.razorpayKeyId || !config.razorpayKeySecret) {
      throw new Error('Production error: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required when PAYMENT_MODE=razorpay.');
    }
  }
}
