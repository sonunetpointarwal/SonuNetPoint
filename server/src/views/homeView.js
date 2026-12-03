import {
  escapeHtml,
  formatDisplayDate,
  getCategoryIconSvg,
  renderAdSlot
} from './layout.js';

export function renderHomePage({ siteSettings, categoryFeeds = [], tilesCategories = [] }) {
  const heroTiles = tilesCategories.filter((c) => c.slug !== 'latest-update').slice(0, 8);
  const waRaw = String(siteSettings.contactWhatsapp || '9801854128').replace(/\D/g, '');
  const waHref = waRaw.length === 10 ? `https://wa.me/91${waRaw}` : `https://wa.me/${waRaw}`;

  return `
  <section class="page-shell hero-section" aria-labelledby="hero-heading">
    <div class="hero-card">
      <div class="hero-social-corner" aria-label="Follow & Subscribe">
        <span class="hero-social-label">Follow &amp; Subscribe</span>
        <div class="hero-social-icons">
          <a
            href="https://www.youtube.com/channel/UC6dlHHOX3yoROZIhzdH6uVA"
            target="_blank"
            rel="noopener noreferrer"
            class="social-icon-btn"
            aria-label="Subscribe on YouTube"
            title="YouTube"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z"/></svg>
          </a>
          <a
            href="https://www.facebook.com/profile.php?id=61596862773651"
            target="_blank"
            rel="noopener noreferrer"
            class="social-icon-btn"
            aria-label="Follow on Facebook"
            title="Facebook"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.6V4.9c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1V11H7.6v3h2.7v8h3.2Z"/></svg>
          </a>
        </div>
      </div>

      <div class="hero-right-corner">
        <a
          href="${escapeHtml(waHref)}"
          target="_blank"
          rel="noopener noreferrer"
          class="hero-whatsapp-corner"
          aria-label="Contact on WhatsApp"
        >
          <span class="wa-icon-badge" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M20.5 3.5A11.8 11.8 0 0 0 12 0C5.4 0 0 5.4 0 12c0 2.1.6 4.2 1.6 6L0 24l6.2-1.6A11.9 11.9 0 0 0 12 24c6.6 0 12-5.4 12-12 0-3.2-1.2-6.2-3.5-8.5ZM12 21.8c-1.8 0-3.6-.5-5.1-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.8 9.8 0 0 1 2.2 12c0-5.4 4.4-9.8 9.8-9.8 2.6 0 5.1 1 6.9 2.9a9.7 9.7 0 0 1 2.9 6.9c0 5.4-4.4 9.8-9.8 9.8Zm5.4-7.3c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6.1-.1.3-.3.4-.5.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5-.1-.1-.7-1.6-.9-2.2-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3.7.3 1.2.5 1.6.6.7.2 1.3.2 1.8.1.5-.1 1.7-.7 1.9-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.3Z"/></svg>
          </span>
          <span>Contact Me</span>
        </a>
        ${siteSettings.contactEmail ? `<a href="mailto:${escapeHtml(siteSettings.contactEmail)}" class="hero-gmail-pill" aria-label="Email ${escapeHtml(siteSettings.contactEmail)}">
          <span class="gmail-icon-badge" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none"><path d="M3 6.5v11a1.5 1.5 0 0 0 1.5 1.5H7v-7.5l5 3.7 5-3.7V19h2.5a1.5 1.5 0 0 0 1.5-1.5v-11A1.5 1.5 0 0 0 19.5 5l-7.5 5.6L4.5 5A1.5 1.5 0 0 0 3 6.5Z" fill="#EA4335"/></svg>
          </span>
          <span>Gmail</span>
        </a>` : ''}
      </div>

      <div class="hero-top-meta">
        <span class="pill-chip chip-yellow">📍 ${escapeHtml(siteSettings.contactAddress)}</span>
        <span class="pill-chip chip-green">⚡ Instant Print + Live Form Updates</span>
      </div>

      <h1 id="hero-heading" class="hero-title">${escapeHtml(siteSettings.cafeName)}</h1>
      <p class="hero-subtitle">${escapeHtml(siteSettings.siteTagline)} — Latest jobs, admit cards, results, online forms aur self-service document printouts ek hi jagah.</p>

      <div class="hero-search-wrap" data-live-search>
        <search>
          <form action="/search" method="GET" class="hero-search-form" role="search">
            <label for="home-search-input" class="visually-hidden">Search jobs, results, admit cards</label>
            <span class="search-icon-lead" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
            </span>
            <input
              id="home-search-input"
              type="search"
              name="q"
              placeholder="Search karein: Bihar Police, RRB, Admit Card, Result..."
              autocomplete="off"
              autocorrect="off"
              spellcheck="false"
              enterkeyhint="search"
              aria-autocomplete="list"
              aria-controls="home-search-results"
            >
            <button type="submit" class="btn-pill btn-orange">Search</button>
          </form>
        </search>
        <div id="home-search-results" class="live-search-dropdown" role="region" aria-label="Search suggestions" hidden></div>
      </div>
    </div>
  </section>

  <!-- Tasker-style Colorful Category Tiles -->
  <section class="page-shell tiles-section" aria-labelledby="tiles-heading">
    <div class="section-head-row">
      <div>
        <h2 id="tiles-heading" class="section-title">Browse Categories</h2>
        <p class="section-sub">Apni zaroorat ke hisaab se section chunein</p>
      </div>
      <a href="/search" class="btn-pill btn-white">All Updates →</a>
    </div>

    <div class="category-tiles-grid">
      ${heroTiles.map((cat) => `<a href="/category/${escapeHtml(cat.slug)}" class="tasker-tile tile-${escapeHtml(cat.color_token || 'yellow')}">
        <span class="tile-wm" aria-hidden="true">${getCategoryIconSvg(cat.icon)}</span>
        <span class="tile-top">
          <span class="tile-icon-box">${getCategoryIconSvg(cat.icon)}</span>
          <span class="tile-label">${escapeHtml(cat.name)}</span>
        </span>
        <span class="tile-bottom">
          <strong class="tile-count">${Number(cat.published_count || 0)}</strong>
          <span class="tile-meta-txt">${Number(cat.published_count || 0) === 1 ? 'Update' : 'Updates'}</span>
        </span>
      </a>`).join('')}
    </div>
  </section>

  <!-- Prominent Self-Service Print Banner linking to /print -->
  <section class="page-shell print-banner-section" aria-labelledby="print-banner-heading">
    <div class="print-feature-banner">
      <div class="print-banner-copy">
        <span class="pill-chip chip-white">🖨️ Self-Service Print Counter</span>
        <h2 id="print-banner-heading">Phone Se Document Scan Karein &amp; Instant Print Nikaalein</h2>
        <p>Aadhaar (Front + Back 1 A4 par), PAN, Driving Licence, Voter ID, Passport Photo ya PDF upload karein — CamScanner auto-crop, UPI payment aur turant automatic print. Print ke baad data turant delete hota hai.</p>
        <div class="print-banner-actions">
          <a href="/print" class="btn-pill btn-orange btn-lg">
            ${getCategoryIconSvg('printer')}
            <span>Start Self-Service Print (/print) →</span>
          </a>
        </div>
      </div>
      <div class="print-banner-steps" aria-label="How print service works">
        <div class="mini-step-pill"><strong>1.</strong> Scan / Upload</div>
        <div class="mini-step-pill"><strong>2.</strong> Auto-Crop A4</div>
        <div class="mini-step-pill"><strong>3.</strong> Pay UPI</div>
        <div class="mini-step-pill"><strong>4.</strong> Print &amp; Auto-Delete</div>
      </div>
    </div>
  </section>

  <div class="page-shell">${renderAdSlot('ad_home_mid', siteSettings)}</div>

  <!-- 3-Column Latest Updates Grid (cloned from reference structure, empty until admin publishes) -->
  <section class="page-shell updates-grid-section" aria-labelledby="updates-heading">
    <div class="section-head-row">
      <div>
        <h2 id="updates-heading" class="section-title">Latest Updates</h2>
        <p class="section-sub">Har category ke naye sarkari form, admit card aur result updates</p>
      </div>
    </div>

    <div class="ous-boxes-grid">
      ${categoryFeeds.map(({ category, posts }) => `<article class="ous-category-box">
        <div class="ous-box-header head-${escapeHtml(category.color_token || 'yellow')}">
          <h3 class="ous-box-title">
            <span class="head-ico">${getCategoryIconSvg(category.icon)}</span>
            <span>${escapeHtml(category.name)}</span>
          </h3>
          <a href="/category/${escapeHtml(category.slug)}" class="view-all-pill">View All</a>
        </div>
        <div class="ous-box-body">
          ${posts.length
            ? `<ul class="ous-posts-list">
                ${posts.map((post) => `<li>
                  <a href="/post/${escapeHtml(post.slug)}">
                    <span class="post-dot" aria-hidden="true"></span>
                    <span class="post-item-text">
                      <span class="post-item-title">${escapeHtml(post.title)}</span>
                      <span class="post-item-meta">
                        ${post.last_date ? `<span class="meta-last-date">Last Date: ${escapeHtml(post.last_date)}</span>` : ''}
                        <span>${escapeHtml(formatDisplayDate(post.publish_date))}</span>
                      </span>
                    </span>
                  </a>
                </li>`).join('')}
              </ul>`
            : `<div class="empty-state-box">
                <p class="empty-title">Abhi koi update nahi</p>
                <p class="empty-sub">Naya update aane par yahan turant dikhega.</p>
              </div>`}
        </div>
      </article>`).join('')}
    </div>
  </section>

  <!-- Portal Info & FAQ (clean empty-state friendly local service info) -->
  <section id="portal-info" class="page-shell portal-info-section" aria-labelledby="info-heading">
    <div class="info-card">
      <div class="info-col">
        <h2 id="info-heading">About ${escapeHtml(siteSettings.cafeName)} (sonunetpoint)</h2>
        <p><strong>${escapeHtml(siteSettings.cafeName)} (sonunetpoint / sonunetpointkinger)</strong> — Kinjer (Kinger), Arwal, Bihar (${escapeHtml(siteSettings.contactAddress)}) par aap naye Sarkari Update, Job Information, Vacancy forms, JEE &amp; Entrance Exam Information, College Admission forms, Admit Cards, Results, aur Scholarships ki sahi jankari pa sakte hain — saath hi sabhi cyber cafe work aur bina line mein lage phone se instant QR printout nikaal sakte hain.</p>
        <div class="info-badges">
          <span class="pill-chip chip-cream">Sarkari Update &amp; Vacancy</span>
          <span class="pill-chip chip-cream">JEE &amp; Admission Form</span>
          <span class="pill-chip chip-cream">Cyber Cafe Work</span>
          <span class="pill-chip chip-cream">Self-Service QR Print</span>
        </div>
      </div>

      <div class="faq-col">
        <h3>Frequently Asked Questions (FAQ)</h3>
        <div class="faq-list">
          <details class="faq-item">
            <summary>Mobile se self-service printout kaise nikaalein?</summary>
            <p>Upar <strong>Print Service</strong> button par click karein, apna document (Aadhaar, PAN, PDF, ya Photo) scan ya upload karein, A4 preview dekh kar UPI se payment karein. Cafe printer par printout apne aap nikal jayega.</p>
          </details>
          <details class="faq-item">
            <summary>Kya print hone ke baad mera document save rehta hai?</summary>
            <p>Nahi. Print complete hote hi aapka PDF aur saari uploaded photos server aur local PC se turant permanently delete ho jati hain.</p>
          </details>
          <details class="faq-item">
            <summary>Naye form aur result updates kab aate hain?</summary>
            <p>Sabhi verified job vacancies, admit cards aur results har roz ${escapeHtml(siteSettings.cafeName)} portal par update kiye jate hain.</p>
          </details>
          <details class="faq-item">
            <summary>Sonu Net Point Kinjer (Kinger), Arwal par kaun-kaun si cyber cafe services milti hain?</summary>
            <p>Yahan Sarkari Update, Job Information, Vacancy forms, JEE aur entrance exam information, College Admission online forms, Admit Card, Result, PAN/Aadhaar print aur instant QR printout milta hai.</p>
          </details>
        </div>
      </div>
    </div>
  </section>`;
}
