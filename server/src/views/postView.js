import {
  escapeHtml,
  formatDisplayDate,
  formatLastDateDMY,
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
  if (jobMeta.startDate) overviewRows.push(['Form Start Date', formatLastDateDMY(jobMeta.startDate)]);
  if (post.last_date) overviewRows.push(['Last Date', formatLastDateDMY(post.last_date)]);
  if (jobMeta.paymentLastDate) overviewRows.push(['Payment Last Date', formatLastDateDMY(jobMeta.paymentLastDate)]);
  if (jobMeta.correctionDate) overviewRows.push(['Correction Date', jobMeta.correctionDate]);
  if (jobMeta.admitCardDate) overviewRows.push(['Admit Card Release Date', jobMeta.admitCardDate]);
  if (jobMeta.resultDate) overviewRows.push(['Result Date', jobMeta.resultDate]);

  const hasAgeLimit = Boolean(jobMeta.ageAsOn || jobMeta.minAge || jobMeta.maxAge || jobMeta.ageNote);
  const ageQueryParams = new URLSearchParams();
  if (jobMeta.ageAsOn) ageQueryParams.set('asOn', jobMeta.ageAsOn);
  if (jobMeta.minAge) ageQueryParams.set('min', String(jobMeta.minAge).replace(/\D/g, '') || '');
  if (jobMeta.maxAge) ageQueryParams.set('max', String(jobMeta.maxAge).replace(/\D/g, '') || '');
  const ageCalcHref = ageQueryParams.toString() ? `/age-calculator?${ageQueryParams.toString()}` : '/age-calculator';

  const docsList = String(jobMeta.documentsRequired || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d+[\.\)]\s*|[-•]\s*)/, '').trim())
    .filter(Boolean);

  const syllabusList = String(jobMeta.syllabus || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-•]\s*)/, '').trim())
    .filter(Boolean);

  const syllabusUrl = String(jobMeta.syllabusUrl || '').trim();
  const syllabusTargetHref = syllabusUrl || (syllabusList.length ? `/post/${encodeURIComponent(post.slug)}/syllabus` : '');
  const isExternalSyllabus = /^https?:\/\//i.test(syllabusUrl);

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
            ${post.last_date ? `<span class="pill-chip chip-pink">Last Date: ${escapeHtml(formatLastDateDMY(post.last_date))}</span>` : ''}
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

        ${hasAgeLimit ? `<section class="structured-box" aria-labelledby="age-limit-heading">
          <h2 id="age-limit-heading" class="structured-head head-yellow">Age Limit &amp; Eligibility</h2>
          <div class="structured-pad-body">
            <p class="age-calc-cta-row"><a href="${escapeHtml(ageCalcHref)}" class="age-calc-link">🧮 Age Calculator — Apni Age Check Karein →</a></p>
            <ul class="portal-bullet-list">
              ${jobMeta.ageAsOn ? `<li><strong>Age as on :</strong> ${escapeHtml(formatLastDateDMY(jobMeta.ageAsOn))}</li>` : ''}
              ${jobMeta.minAge ? `<li><strong>Minimum Age:</strong> ${escapeHtml(jobMeta.minAge)}</li>` : ''}
              ${jobMeta.maxAge ? `<li><strong>Maximum Age:</strong> <span class="text-danger-strong">${escapeHtml(jobMeta.maxAge)}</span></li>` : ''}
              ${jobMeta.ageNote ? `<li>${escapeHtml(jobMeta.ageNote)}</li>` : ''}
            </ul>
          </div>
        </section>` : ''}

        ${docsList.length ? `<section class="structured-box" aria-labelledby="docs-req-heading">
          <h2 id="docs-req-heading" class="structured-head head-green">Documents Required</h2>
          <div class="structured-pad-body">
            <ol class="portal-bullet-list portal-num-list">
              ${docsList.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
            </ol>
          </div>
        </section>` : ''}

        ${syllabusTargetHref ? `<section class="structured-box" aria-labelledby="syllabus-heading">
          <h2 id="syllabus-heading" class="structured-head head-pink">Syllabus &amp; Exam Pattern</h2>
          <div class="structured-pad-body" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.75rem;">
            <p style="margin:0;">Complete subject-wise syllabus, marks aur exam pattern dekhne ke liye click karein.</p>
            <a href="${escapeHtml(syllabusTargetHref)}"${isExternalSyllabus ? ' target="_blank" rel="noopener noreferrer"' : ''} class="btn-pill btn-orange btn-sm">Click Here — View Syllabus →</a>
          </div>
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
