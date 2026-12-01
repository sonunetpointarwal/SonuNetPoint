import crypto from 'node:crypto';

export const DEV_ADMIN_COOKIE_NAME = 'sn_admin_session';
export const PROD_ADMIN_COOKIE_NAME = '__Host-sn_admin_session';

function sha256Digest(val) {
  return crypto.createHash('sha256').update(String(val || ''), 'utf8').digest();
}

export function constantTimeEqual(a, b) {
  if (!a || !b) return false;
  return crypto.timingSafeEqual(sha256Digest(a), sha256Digest(b));
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

export function createAuthMiddleware(config, db) {
  const cookieName = config.isProd ? PROD_ADMIN_COOKIE_NAME : DEV_ADMIN_COOKIE_NAME;
  const maxAgeSeconds = Math.max(300, Math.round((config.adminSessionTtlMs || 12 * 60 * 60 * 1000) / 1000));

  const hashToken = (rawToken) =>
    crypto.createHmac('sha256', config.adminSessionSecret).update(String(rawToken || '')).digest('hex');

  const extractSessionToken = (req) => {
    const cookies = parseCookies(req.headers.cookie);
    return cookies[cookieName] || cookies[DEV_ADMIN_COOKIE_NAME] || '';
  };

  const requireAgentAuth = (req, res, next) => {
    const headerSecret = req.headers['x-agent-secret'];
    const authHeader = req.headers['authorization'] || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const presented = typeof headerSecret === 'string' && headerSecret ? headerSecret : bearer;

    if (!constantTimeEqual(presented, config.agentSecret)) {
      return res.status(401).json({ error: 'Unauthorized agent' });
    }
    return next();
  };

  const authenticateAdminRequest = (req) => {
    const rawToken = extractSessionToken(req);
    if (!rawToken || !db) return null;
    const tokenHash = hashToken(rawToken);
    const session = db.getValidAdminSession(tokenHash);
    if (!session) return null;
    return {
      userId: session.user_id,
      username: session.username,
      sessionHash: tokenHash,
      csrfToken: session.csrf_token
    };
  };

  const requireAdminAuth = (req, res, next) => {
    const admin = authenticateAdminRequest(req);
    if (!admin) {
      return res.status(401).json({ error: 'Admin authentication required' });
    }
    req.admin = admin;
    return next();
  };

  const requireAdminCsrf = (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

    const origin = req.headers.origin;
    const reqOrigin = `${req.protocol}://${req.get('host')}`;
    if (origin && origin !== reqOrigin && !config.allowedOrigins.includes(origin)) {
      return res.status(403).json({ error: 'Cross-site origin denied' });
    }

    if (!origin && req.headers.referer) {
      try {
        const refOrigin = new URL(req.headers.referer).origin;
        if (refOrigin !== reqOrigin && !config.allowedOrigins.includes(refOrigin)) {
          return res.status(403).json({ error: 'Invalid referer origin' });
        }
      } catch {
        return res.status(403).json({ error: 'Invalid referer header' });
      }
    }

    const submittedToken = req.headers['x-csrf-token'] || req.body?._csrf;
    if (!req.admin || !submittedToken || !constantTimeEqual(submittedToken, req.admin.csrfToken)) {
      return res.status(403).json({ error: 'Invalid or missing CSRF token' });
    }
    return next();
  };

  const setAdminCookie = (res, rawToken) => {
    const parts = [
      `${cookieName}=${encodeURIComponent(rawToken)}`,
      'HttpOnly',
      'Path=/',
      'SameSite=Strict',
      `Max-Age=${maxAgeSeconds}`
    ];
    if (config.isProd) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
  };

  const clearAdminCookie = (res) => {
    const parts = [
      `${cookieName}=`,
      'HttpOnly',
      'Path=/',
      'SameSite=Strict',
      'Max-Age=0'
    ];
    if (config.isProd) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
    res.setHeader('Clear-Site-Data', '"cookies", "storage"');
  };

  const issueAdminSession = (res, { userId, req }) => {
    if (db) {
      db.pruneExpiredAdminSessions();
    }
    const rawToken = crypto.randomBytes(32).toString('hex');
    const csrfToken = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + (config.adminSessionTtlMs || 12 * 60 * 60 * 1000)).toISOString();
    const tokenHash = hashToken(rawToken);

    db.createAdminSession({
      tokenHash,
      userId,
      csrfToken,
      expiresAt,
      ipAddress: req?.ip || '',
      userAgent: req?.headers?.['user-agent'] || ''
    });
    db.updateAdminLastLogin(userId);
    setAdminCookie(res, rawToken);
    return { csrfToken, expiresAt };
  };

  const revokeCurrentSession = (req, res) => {
    const rawToken = extractSessionToken(req);
    if (rawToken && db) {
      db.revokeAdminSession(hashToken(rawToken));
    }
    clearAdminCookie(res);
  };

  return {
    cookieName,
    requireAgentAuth,
    authenticateAdminRequest,
    requireAdminAuth,
    requireAdminCsrf,
    setAdminCookie,
    clearAdminCookie,
    issueAdminSession,
    revokeCurrentSession
  };
}
