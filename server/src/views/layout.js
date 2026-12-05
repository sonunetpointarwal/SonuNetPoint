import { AD_SLOT_DEFINITIONS } from '../services/adSlots.js';

export function escapeHtml(val) {
  return String(val ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export function safeJsonLdString(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

export function formatDisplayDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export function formatLastDateDMY(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    return `${isoMatch[3].padStart(2, '0')}/${isoMatch[2].padStart(2, '0')}/${isoMatch[1]}`;
  }
  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[1].padStart(2, '0')}/${dmyMatch[2].padStart(2, '0')}/${dmyMatch[3]}`;
  }
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  return s;
}

const ICONS = {
  briefcase: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/></svg>',
  card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/><path d="M7 15h4"/></svg>',
  award: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="5"/><path d="M8.5 12.5 7 21l5-3 5 3-1.5-8.5"/></svg>',
  key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5z"/></svg>',
  graduation: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 10-10-5L2 10l10 5 10-5Z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
  landmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 22h18"/><path d="M6 18v-7"/><path d="M10 18v-7"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="m12 2 9 5H3l9-5Z"/></svg>',
  sparkles: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v3m0 12v3M3 12h3m12 0h3M6.3 6.3l2.1 2.1m7.2 7.2 2.1 2.1m0-11.4-2.1 2.1M8.4 15.6l-2.1 2.1"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 3 14h8l-1 8 10-12h-8l1-8Z"/></svg>',
  printer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>'
};

export function getCategoryIconSvg(name) {
  return ICONS[name] || ICONS.briefcase;
}

const AUTO_DISPLAY_SLOTS = new Set([
  'ad_header_leaderboard',
  'ad_home_mid',
  'ad_category_inline',
  'ad_post_top',
  'ad_post_mid',
  'ad_post_bottom',
  'ad_sidebar_top',
  'ad_footer_top'
]);

export function hasValidAdSenseClient(siteSettings) {
  return /^ca-pub-\d{10,}$/.test(String(siteSettings?.adsenseClientId || '').trim());
}

export function hasAnyEnabledAd(siteSettings) {
  if (hasValidAdSenseClient(siteSettings)) return true;
  if (!siteSettings?.adSlots) return false;
  return AD_SLOT_DEFINITIONS.some((def) => {
    const slot = siteSettings.adSlots[def.id];
    return Boolean(slot && slot.enabled && slot.code && slot.code.trim());
  });
}

/**
 * Reusable responsive Google AdSense Display Ad component.
 * Pass real ca-pub-XXXXXXXX clientId & data-ad-slot ID (via ADSENSE_CLIENT_ID / ADSENSE_SLOT_ID).
 */
export function renderAdSenseDisplayAd({
  clientId = 'ca-pub-XXXXXXXX',
  slotId = 'XXXXXXXXXX',
  extraClass = '',
  format = 'auto'
} = {}) {
  return `<div class="adsense-display-unit ${escapeHtml(extraClass)}">
    <ins class="adsbygoogle"
         style="display:block"
         data-ad-client="${escapeHtml(clientId)}"
         data-ad-slot="${escapeHtml(slotId)}"
         data-ad-format="${escapeHtml(format)}"
         data-full-width-responsive="true"></ins>
    <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
  </div>`;
}

/**
 * Reusable <AdSlot> renderer.
 * Uses Admin custom AdSlot HTML if enabled; otherwise falls back to responsive AdSense Display Ad
 * when ADSENSE_CLIENT_ID and ADSENSE_SLOT_ID are configured. Remains hidden when unconfigured.
 */
export function renderAdSlot(slotId, siteSettings, extraClass = '') {
  const slot = siteSettings?.adSlots?.[slotId];
  const hasCustomCode = Boolean(slot && slot.enabled && slot.code && slot.code.trim());
  const hasEnvDisplayAd =
    AUTO_DISPLAY_SLOTS.has(slotId) &&
    hasValidAdSenseClient(siteSettings) &&
    /^\d{6,}$/.test(String(siteSettings?.adsenseSlotId || '').trim());

  if (!hasCustomCode && !hasEnvDisplayAd) {
    return '';
  }

  const bodyContent = hasCustomCode
    ? slot.code
    : renderAdSenseDisplayAd({
        clientId: siteSettings.adsenseClientId,
        slotId: siteSettings.adsenseSlotId
      });

  const isSticky = slotId === 'ad_mobile_sticky';
  return `<aside class="ad-slot-shell ${isSticky ? 'ad-slot-sticky' : ''} ${escapeHtml(extraClass)}" data-ad-slot="${escapeHtml(slotId)}" aria-label="Sponsored advertisement">
    <div class="ad-slot-meta">
      <span>Ad</span>
      ${isSticky ? '<button type="button" class="ad-sticky-close" data-close-sticky-ad aria-label="Close bottom ad">×</button>' : ''}
    </div>
    <div class="ad-slot-body">${bodyContent}</div>
  </aside>`;
}

export function renderSidebar({ siteSettings, recentPosts = [] }) {
  const socials = siteSettings.socialLinks || {};
  const socialItems = [
    { key: 'whatsappChannel', label: 'WhatsApp Channel', badge: 'WA' },
    { key: 'telegram', label: 'Telegram Group', badge: 'TG' },
    { key: 'youtube', label: 'YouTube Updates', badge: 'YT' },
    { key: 'facebook', label: 'Facebook Page', badge: 'FB' },
    { key: 'instagram', label: 'Instagram', badge: 'IG' }
  ].filter((item) => socials[item.key]);

  const phoneText = siteSettings.contactPhone || 'Counter Visit / Update Soon';
  const waText = siteSettings.contactWhatsapp || '';

  return `<aside class="portal-sidebar" aria-label="Sidebar widgets">
    ${renderAdSlot('ad_sidebar_top', siteSettings, 'ad-sidebar-box')}

    <section class="sidebar-card">
      <div class="sidebar-card-head head-yellow">
        <span class="head-ico">${getCategoryIconSvg('bolt')}</span>
        <h2>Recent Updates</h2>
      </div>
      <div class="sidebar-card-body">
        ${recentPosts.length
          ? `<ul class="sidebar-post-list">
              ${recentPosts.map((p) => `<li>
                <a href="/post/${escapeHtml(p.slug)}" class="sidebar-post-link">
                  ${p.featured_image
                    ? `<img src="${escapeHtml(p.featured_image)}" alt="" width="64" height="48" loading="lazy">`
                    : `<span class="thumb-badge tile-${escapeHtml(p.category_color || 'yellow')}">${getCategoryIconSvg('briefcase')}</span>`}
                  <span class="sidebar-post-txt">
                    <strong>${escapeHtml(p.title)}</strong>
                    <small>${escapeHtml(p.category_name)} • ${escapeHtml(formatDisplayDate(p.publish_date || p.created_at))}</small>
                  </span>
                </a>
              </li>`).join('')}
            </ul>`
          : `<p class="empty-inline">Abhi koi update nahi</p>`}
      </div>
    </section>

    <section class="sidebar-card">
      <div class="sidebar-card-head head-green">
        <span class="head-ico">${getCategoryIconSvg('sparkles')}</span>
        <h2>Connect With Us</h2>
      </div>
      <div class="sidebar-card-body">
        <p class="muted-small"><strong>${escapeHtml(siteSettings.cafeName)}</strong><br>${escapeHtml(siteSettings.contactAddress)}</p>
        <p class="muted-small"><strong>Phone:</strong> ${escapeHtml(phoneText)}</p>
        ${waText ? `<p class="muted-small"><strong>WhatsApp:</strong> ${escapeHtml(waText)}</p>` : ''}
        ${socialItems.length
          ? `<div class="social-pills">
              ${socialItems.map((s) => `<a class="social-pill" href="${escapeHtml(socials[s.key])}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.label)}</a>`).join('')}
            </div>`
          : `<p class="muted-small">WhatsApp / Telegram channel links admin settings se add honge.</p>`}
      </div>
    </section>

    <section class="sidebar-card">
      <div class="sidebar-card-head head-green">
        <span class="head-ico">${getCategoryIconSvg('sparkles')}</span>
        <h2>Tools</h2>
      </div>
      <div class="sidebar-card-body">
        <a href="/age-calculator" class="btn-pill btn-white btn-block sidebar-tools-link">🧮 Age Calculator →</a>
      </div>
    </section>

    <div class="sidebar-sticky-wrap">
      ${renderAdSlot('ad_sidebar_sticky', siteSettings, 'ad-sidebar-box')}
    </div>
  </aside>`;
}

export function renderHeader({ siteSettings, navCategories = [], activePath = '/' }) {
  const navLinks = [
    { href: '/', label: 'Home' },
    ...navCategories.map((c) => ({ href: `/category/${c.slug}`, label: c.name }))
  ];

  const isCurrent = (href) => {
    if (href === '/') return activePath === '/';
    return activePath.startsWith(href);
  };

  return `<header class="site-header">
    <div class="header-inner">
      <button type="button" id="drawer-open" class="hamburger-btn" aria-label="Open navigation menu" aria-controls="site-drawer" aria-expanded="false">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
        <span class="visually-hidden">Menu</span>
      </button>

      <a class="brand-link" href="/">
        <span class="brand-logo-wrap">
          <img src="/web/assets/logo.png" alt="${escapeHtml(siteSettings.cafeName)} logo" width="44" height="44" class="brand-logo" data-logo-img>
          <span class="brand-logo-fallback" aria-hidden="true">SN</span>
        </span>
        <span class="brand-text">
          <span class="brand-title">${escapeHtml(siteSettings.cafeName)}</span>
          <span class="brand-tagline">${escapeHtml(siteSettings.siteTagline)}</span>
        </span>
      </a>

      <nav class="primary-nav" aria-label="Primary">
        <ul class="nav-list">
          ${navLinks.map((item) => `<li><a href="${escapeHtml(item.href)}" class="nav-link" ${isCurrent(item.href) ? 'aria-current="page"' : ''}>${escapeHtml(item.label)}</a></li>`).join('')}
        </ul>
      </nav>

      <div class="header-actions">
        <button type="button" class="btn-pill btn-install-app" data-install-app hidden aria-label="Install Sonu Net Point App">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>
          <span>Install App</span>
        </button>
        <a href="/search" class="icon-btn" aria-label="Search updates" ${activePath.startsWith('/search') ? 'aria-current="page"' : ''}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
        </a>
        <a href="/print" class="btn-pill btn-orange nav-print-cta" ${activePath.startsWith('/print') ? 'aria-current="page"' : ''}>
          ${getCategoryIconSvg('printer')}
          <span>Print Service</span>
        </a>
      </div>
    </div>

    <!-- Mobile quick bar for instant 1-tap access -->
    <div class="mobile-quick-strip" aria-label="Quick links">
      <button type="button" class="quick-chip quick-chip-install" data-install-app hidden>📲 Install App</button>
      ${navLinks.map((item) => `<a href="${escapeHtml(item.href)}" class="quick-chip" ${isCurrent(item.href) ? 'aria-current="page"' : ''}>${escapeHtml(item.label)}</a>`).join('')}
      <a href="/print" class="quick-chip quick-chip-orange" ${activePath.startsWith('/print') ? 'aria-current="page"' : ''}>Print Service</a>
    </div>
  </header>

  <dialog id="pwa-ios-dialog" class="pwa-ios-dialog" aria-labelledby="pwa-ios-title">
    <div class="pwa-ios-card">
      <h2 id="pwa-ios-title">Home Screen par Add Karein</h2>
      <p>iPhone / iPad mein app install karne ke liye:</p>
      <ol>
        <li>Safari ke neeche <strong>Share</strong> icon (⬆️) par tap karein.</li>
        <li>Neeche scroll karke <strong>Add to Home Screen</strong> chunein.</li>
        <li>Upar right mein <strong>Add</strong> par tap karein.</li>
      </ol>
      <button type="button" class="btn-pill btn-orange pwa-ios-close" id="pwa-ios-close">Samajh Gaya</button>
    </div>
  </dialog>

  <dialog class="Drawer" id="site-drawer" aria-label="Mobile menu">
    <div class="Drawer-scroller">
      <nav class="Drawer-sheet" aria-label="Mobile navigation">
        <div class="drawer-head">
          <strong>${escapeHtml(siteSettings.cafeName)}</strong>
          <button type="button" id="drawer-close" class="icon-btn" aria-label="Close menu" autofocus>✕</button>
        </div>
        <div class="drawer-search-wrap">
          <search>
            <form action="/search" method="GET" class="drawer-search-form">
              <label for="drawer-q" class="visually-hidden">Search portal</label>
              <input id="drawer-q" type="search" name="q" placeholder="Search job, result..." enterkeyhint="search">
              <button type="submit" class="btn-pill btn-orange btn-sm">Go</button>
            </form>
          </search>
        </div>
        <ul class="drawer-links">
          ${navLinks.map((item) => `<li><a href="${escapeHtml(item.href)}" ${isCurrent(item.href) ? 'aria-current="page"' : ''}>${escapeHtml(item.label)}</a></li>`).join('')}
          <li><a href="/print" class="drawer-print-link" ${activePath.startsWith('/print') ? 'aria-current="page"' : ''}>🖨️ Print Service (QR &amp; UPI)</a></li>
          <li class="drawer-install-item" data-install-wrap hidden><button type="button" class="drawer-install-btn" data-install-app>📲 Install App (Add to Home)</button></li>
        </ul>
        <div class="drawer-tools-section">
          <span class="drawer-section-label">Tools</span>
          <a href="/age-calculator" class="drawer-tool-link" ${activePath.startsWith('/age-calculator') ? 'aria-current="page"' : ''}>🧮 Age Calculator</a>
        </div>
        <div class="drawer-meta">
          <p>${escapeHtml(siteSettings.contactAddress)}</p>
          ${siteSettings.contactPhone ? `<p>Call: ${escapeHtml(siteSettings.contactPhone)}</p>` : ''}
        </div>
      </nav>
    </div>
  </dialog>`;
}

export function renderFooter({ siteSettings, footerCategories = [] }) {
  const socials = siteSettings.socialLinks || {};
  const socialLinks = [
    { href: socials.whatsappChannel, label: 'WhatsApp Channel' },
    { href: socials.telegram, label: 'Telegram' },
    { href: socials.youtube, label: 'YouTube' },
    { href: socials.facebook, label: 'Facebook' },
    { href: socials.instagram, label: 'Instagram' }
  ].filter((s) => s.href);

  const phoneDisplay = siteSettings.contactPhone || '9801854128';
  const waDisplay = siteSettings.contactWhatsapp || '9801854128';
  const waDigits = waDisplay.replace(/\D/g, '');
  const waHref = waDigits.length === 10 ? `https://wa.me/91${waDigits}` : `https://wa.me/${waDigits}`;
  const youtubeUrl = socials.youtube || 'https://www.youtube.com/channel/UC6dlHHOX3yoROZIhzdH6uVA';
  const facebookUrl = socials.facebook || 'https://www.facebook.com/profile.php?id=61596862773651';
  const emailAddr = siteSettings.contactEmail || 'sonunetpointkinger@gmail.com';

  return `<footer class="site-footer">
    <div class="footer-connect-bar" aria-label="Connect, Follow and Subscribe">
      <div class="footer-connect-copy">
        <strong>Connect, Follow &amp; Subscribe</strong>
        <span>Naye Sarkari Updates, Admit Card, JEE &amp; Result alerts ke liye judhein</span>
      </div>
      <div class="footer-connect-actions">
        <a href="${escapeHtml(youtubeUrl)}" target="_blank" rel="noopener noreferrer" class="connect-pill connect-yt">▶ Subscribe YouTube</a>
        <a href="${escapeHtml(facebookUrl)}" target="_blank" rel="noopener noreferrer" class="connect-pill connect-fb">📘 Follow Facebook</a>
        <a href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer" class="connect-pill connect-wa">💬 WhatsApp Connect</a>
        ${socials.telegram ? `<a href="${escapeHtml(socials.telegram)}" target="_blank" rel="noopener noreferrer" class="connect-pill connect-tg">✈ Join Telegram</a>` : ''}
        <a href="mailto:${escapeHtml(emailAddr)}" class="connect-pill connect-mail">✉ Gmail</a>
      </div>
    </div>

    <div class="footer-grid">
      <div class="footer-col">
        <div class="footer-brand">
          <span class="brand-logo-wrap">
            <img src="/web/assets/logo.png" alt="" width="38" height="38" class="brand-logo" data-logo-img>
            <span class="brand-logo-fallback" aria-hidden="true">SN</span>
          </span>
          <div>
            <strong>${escapeHtml(siteSettings.cafeName)}</strong>
            <p class="footer-sub">${escapeHtml(siteSettings.siteTagline)}</p>
          </div>
        </div>
        <p class="footer-copy">${escapeHtml(siteSettings.cafeName)} — Local cyber cafe portal &amp; instant self-service document print counter at ${escapeHtml(siteSettings.contactAddress)}.</p>

        <h3 style="margin-top: 0.75rem;">Location</h3>
        <ul class="footer-contact-list">
          <li>
            <strong>Address:</strong> ${escapeHtml(siteSettings.contactAddress)}
            <a href="https://www.google.com/maps/place/Sonu+net+point/@25.2173555,84.837391,18z/data=!4m14!1m7!3m6!1s0x398d498876501ee1:0x765c9fed0008537b!2sSonu+net+point!8m2!3d25.2173215!4d84.8373856!16s%2Fg%2F11jb4hzkkx!3m5!1s0x398d498876501ee1:0x765c9fed0008537b!8m2!3d25.2173215!4d84.8373856!16s%2Fg%2F11jb4hzkkx?entry=ttu&amp;g_ep=EgoyMDI2MTEyMy4wIKXMDSoASAFQAw%3D%3D" target="_blank" rel="noopener noreferrer" class="btn-pill btn-white btn-sm" style="margin-left: 0.35rem; min-height: 28px; padding: 0.2rem 0.65rem; font-size: 0.76rem; background: #FFCE62;">📍 Map ↗</a>
          </li>
        </ul>
        ${socialLinks.length ? `<div class="footer-socials">${socialLinks.map((s) => `<a href="${escapeHtml(s.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.label)}</a>`).join('')}</div>` : ''}
      </div>

      <div class="footer-col">
        <h3>Categories &amp; Services</h3>
        <ul class="footer-links footer-links-compact">
          <li><a href="/">Home</a></li>
          <li><a href="/age-calculator">Age Calculator</a></li>
          ${footerCategories.slice(0, 7).map((c) => `<li><a href="/category/${escapeHtml(c.slug)}">${escapeHtml(c.name)}</a></li>`).join('')}
        </ul>
      </div>

      <div class="footer-col">
        <div class="dev-credit-box">
          <span class="pill-chip chip-white">👨‍💻 Developed By</span>
          <strong class="dev-name">AMIT KUMAR</strong>
          <p class="dev-sub">Full-Stack Web &amp; AI Machine Learning Engineer</p>
          <a href="https://amitkumar2801.github.io/its.Portfolio/" target="_blank" rel="noopener noreferrer" class="btn-pill btn-orange btn-sm">Visit Portfolio ↗</a>
        </div>
      </div>
    </div>

    <div class="footer-bottom">
      <p>© ${new Date().getFullYear()} ${escapeHtml(siteSettings.cafeName)} • ${escapeHtml(siteSettings.contactAddress)}</p>
      <div class="footer-legal">
        <a href="/#portal-info">About &amp; Disclaimer</a>
      </div>
    </div>
  </footer>`;
}

export function renderDocument({
  title,
  description,
  keywords = '',
  canonicalUrl,
  ogType = 'website',
  ogImage = '',
  defaultOgImage = '',
  robots = 'index, follow',
  googleSiteVerification = '',
  schemaJsonLd = [],
  siteSettings,
  navCategories = [],
  footerCategories = [],
  activePath = '/',
  showAds = true,
  extraHeadHtml = '',
  bodyHtml,
  extraFooterScripts = ''
}) {
  const adsEnabled = showAds && hasAnyEnabledAd(siteSettings);
  const fullTitle = title ? `${title} | ${siteSettings.cafeName}` : `${siteSettings.cafeName} (sonunetpoint) — ${siteSettings.siteTagline}`;
  const desc = description || `${siteSettings.cafeName} (sonunetpoint), ${siteSettings.contactAddress} — ${siteSettings.siteTagline}`;
  const metaKeywords = keywords || `sonunetpoint, ${siteSettings.cafeName}, ${siteSettings.contactAddress}, sarkari job, admit card, result, online form, document print`;
  const effectiveOgImage = ogImage || defaultOgImage;
  const schemasHtml = schemaJsonLd
    .filter(Boolean)
    .map((s) => `<script type="application/ld+json">${safeJsonLdString(s)}</script>`)
    .join('\n  ');

  const effectiveAdsenseClient = hasValidAdSenseClient(siteSettings) ? String(siteSettings.adsenseClientId).trim() : '';
  const autoAdsHeadHtml = showAds
    ? (effectiveAdsenseClient
        ? `<meta name="google-adsense-account" content="${escapeHtml(effectiveAdsenseClient)}">
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${escapeHtml(effectiveAdsenseClient)}" crossorigin="anonymous"></script>`
        : '<!-- Google AdSense Auto Ads placeholder: set ADSENSE_CLIENT_ID=ca-pub-XXXXXXXX in .env or Admin Settings -->')
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(desc)}">
  <meta name="keywords" content="${escapeHtml(metaKeywords)}">
  <meta name="robots" content="${escapeHtml(robots)}">
  ${googleSiteVerification ? `<meta name="google-site-verification" content="${escapeHtml(googleSiteVerification)}">` : ''}
  ${canonicalUrl ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}">` : ''}
  <link rel="icon" href="/favicon.ico">
  <link rel="manifest" href="/manifest.webmanifest">
  <meta name="theme-color" content="#EB7B26">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="Sonu Net Point">
  <link rel="apple-touch-icon" href="/web/assets/icon-192.png">
  <meta property="og:site_name" content="${escapeHtml(siteSettings.cafeName)} (sonunetpoint)">
  <meta property="og:locale" content="en_IN">
  <meta property="og:title" content="${escapeHtml(fullTitle)}">
  <meta property="og:description" content="${escapeHtml(desc)}">
  <meta property="og:type" content="${escapeHtml(ogType)}">
  ${canonicalUrl ? `<meta property="og:url" content="${escapeHtml(canonicalUrl)}">` : ''}
  ${effectiveOgImage ? `<meta property="og:image" content="${escapeHtml(effectiveOgImage)}">` : ''}
  <meta name="twitter:card" content="${effectiveOgImage ? 'summary_large_image' : 'summary'}">
  <link rel="preconnect" href="https://api.fontshare.com" crossorigin>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=clash-display@400,500,600,700&display=swap">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap">
  <link rel="stylesheet" href="/web/assets/portal.css">
  ${extraHeadHtml}
  ${schemasHtml}
  ${autoAdsHeadHtml}
  ${adsEnabled && siteSettings.adsGlobalHeadCode ? siteSettings.adsGlobalHeadCode : ''}
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to content</a>

  ${renderHeader({ siteSettings, navCategories, activePath })}

  ${showAds ? `<div class="page-shell ad-header-shell">${renderAdSlot('ad_header_leaderboard', siteSettings)}</div>` : ''}

  <main id="main-content" class="portal-main">
    ${bodyHtml}
  </main>

  ${showAds ? `<div class="page-shell ad-footer-shell">${renderAdSlot('ad_footer_top', siteSettings)}</div>` : ''}

  ${renderFooter({ siteSettings, footerCategories })}

  ${showAds ? renderAdSlot('ad_mobile_sticky', siteSettings) : ''}

  <script defer src="/web/assets/portal.js"></script>
  ${extraFooterScripts}
</body>
</html>`;
}
