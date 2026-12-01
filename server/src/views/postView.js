import {
  escapeHtml,
  formatDisplayDate,
  getCategoryIconSvg,
  renderAdSlot,
  renderSidebar
} from './layout.js';

export function renderPostDetailPage({ siteSettings, post, recentPosts = [] }) {
  const dates = Array.isArray(post.importantDates) ? post.importantDates : [];
  const links = Array.isArray(post.links) ? post.links : [];
  const jobMeta = post.jobMeta && typeof post.jobMeta === 'object' ? post.jobMeta : {};

  const overviewRows = [];
  if (jobMeta.organization) overviewRows.push(['Organization / Board', jobMeta.organization]);
  overviewRows.push(['Post / Update Name', post.title]);
  overviewRows.push(['Category', post.category_name]);
  if (jobMeta.vacancies) overviewRows.push(['Total Vacancies', jobMeta.vacancies]);
  if (jobMeta.qualification) overviewRows.push(['Qualification', jobMeta.qualification]);
  if (jobMeta.location) overviewRows.push(['Location', jobMeta.location]);
  if (post.last_date) overviewRows.push(['Last Date', post.last_date]);

  return `<div class="page-shell">
    <nav class="breadcrumb-nav" aria-label="Breadcrumb">
      <a href="/">Home</a>
      <span aria-hidden="true">/</span>
      <a href="/category/${escapeHtml(post.category_slug)}">${escapeHtml(post.category_name)}</a>
      <span aria-hidden="true">/</span>
      <span aria-current="page">${escapeHtml(post.title)}</span>
    </nav>

    <div class="two-col-portal">
      <article class="post-article-card" aria-labelledby="post-h1">
        <header class="post-article-header">
          <div class="post-meta-pills">
            <a href="/category/${escapeHtml(post.category_slug)}" class="cat-badge tile-${escapeHtml(post.category_color || 'yellow')}">${escapeHtml(post.category_name)}</a>
            <span class="pill-chip chip-cream">Published: ${escapeHtml(formatDisplayDate(post.publish_date || post.created_at))}</span>
            ${post.last_date ? `<span class="pill-chip chip-pink">Last Date: ${escapeHtml(post.last_date)}</span>` : ''}
          </div>
          <h1 id="post-h1" class="post-main-title">${escapeHtml(post.title)}</h1>
          ${post.short_description ? `<p class="post-lead">${escapeHtml(post.short_description)}</p>` : ''}
        </header>

        ${post.featured_image ? `<figure class="post-featured-fig">
          <img src="${escapeHtml(post.featured_image)}" alt="${escapeHtml(post.title)}" loading="eager">
        </figure>` : ''}

        ${renderAdSlot('ad_post_top', siteSettings, 'ad-in-article')}

        ${overviewRows.length > 2 ? `<section class="structured-box" aria-labelledby="overview-tbl-heading">
          <h2 id="overview-tbl-heading" class="structured-head head-yellow">Quick Overview</h2>
          <div tabindex="0" role="region" aria-labelledby="overview-tbl-heading" class="table-wrapper">
            <table class="portal-table">
              <tbody>
                ${overviewRows.map(([k, v]) => `<tr><th scope="row">${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
        </section>` : ''}

        ${post.rich_content ? `<section class="post-rich-body" aria-label="Full details">
          ${post.rich_content}
        </section>` : ''}

        ${renderAdSlot('ad_post_mid', siteSettings, 'ad-in-article')}

        ${dates.length ? `<section class="structured-box" aria-labelledby="dates-tbl-heading">
          <h2 id="dates-tbl-heading" class="structured-head head-pink">Important Dates</h2>
          <div tabindex="0" role="region" aria-labelledby="dates-tbl-heading" class="table-wrapper">
            <table class="portal-table">
              <thead>
                <tr>
                  <th scope="col">Event</th>
                  <th scope="col">Date / Status</th>
                </tr>
              </thead>
              <tbody>
                ${dates.map((d) => `<tr class="${d.highlight ? 'row-highlight' : ''}">
                  <th scope="row">${escapeHtml(d.label)}</th>
                  <td>${escapeHtml(d.value)}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </section>` : ''}

        ${links.length ? `<section class="structured-box" aria-labelledby="links-tbl-heading">
          <h2 id="links-tbl-heading" class="structured-head head-green">Important Links</h2>
          <div tabindex="0" role="region" aria-labelledby="links-tbl-heading" class="table-wrapper">
            <table class="portal-table links-table">
              <thead>
                <tr>
                  <th scope="col">Action / Link</th>
                  <th scope="col">Open</th>
                </tr>
              </thead>
              <tbody>
                ${links.map((l) => `<tr>
                  <th scope="row">${escapeHtml(l.label)}</th>
                  <td><a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer nofollow" class="btn-pill btn-orange btn-sm">${escapeHtml(l.badge || 'Click Here')}</a></td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </section>` : ''}

        <!-- Contextual Print Service CTA -->
        <aside class="post-print-cta">
          <div class="post-print-cta-text">
            <strong>Form / Admit Card / Document Printout Chahiye?</strong>
            <p>Phone se scan karein aur ${escapeHtml(siteSettings.cafeName)} (${escapeHtml(siteSettings.contactAddress)}) par turant A4 printout paayein.</p>
          </div>
          <a href="/print" class="btn-pill btn-orange">
            ${getCategoryIconSvg('printer')}
            <span>Print Now →</span>
          </a>
        </aside>

        ${renderAdSlot('ad_post_bottom', siteSettings, 'ad-in-article')}

        <section class="post-recent-bottom" aria-labelledby="recent-bottom-heading">
          <h2 id="recent-bottom-heading">Recent Updates</h2>
          ${recentPosts.length
            ? `<ul class="recent-bottom-list">
                ${recentPosts.slice(0, 6).map((rp) => `<li>
                  <a href="/post/${escapeHtml(rp.slug)}">
                    <span>${escapeHtml(rp.title)}</span>
                    <small>${escapeHtml(rp.category_name)}</small>
                  </a>
                </li>`).join('')}
              </ul>`
            : `<p class="empty-inline">Abhi koi aur update nahi hai.</p>`}
        </section>
      </article>

      ${renderSidebar({ siteSettings, recentPosts })}
    </div>
  </div>`;
}
