import {
  escapeHtml,
  formatDisplayDate,
  renderAdSlot,
  renderSidebar
} from './layout.js';

export function renderPostSyllabusPage({ siteSettings, post, recentPosts = [] }) {
  const syllabusList = String(post.jobMeta?.syllabus || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-•]\s*)/, '').trim())
    .filter(Boolean);

  const postHref = `/post/${encodeURIComponent(post.slug)}`;

  return `<div class="page-shell">
    <nav class="breadcrumb-nav" aria-label="Breadcrumb">
      <a href="/">Home</a>
      <span aria-hidden="true">/</span>
      <a href="/category/${escapeHtml(post.category_slug)}">${escapeHtml(post.category_name)}</a>
      <span aria-hidden="true">/</span>
      <a href="${postHref}">${escapeHtml(post.title)}</a>
      <span aria-hidden="true">/</span>
      <span aria-current="page">Syllabus &amp; Exam Pattern</span>
    </nav>

    <div class="two-col-portal">
      <article class="post-article-card" aria-labelledby="syllabus-page-h1">
        <header class="post-article-header">
          <div class="post-meta-pills">
            <a href="${postHref}" class="btn-pill btn-white btn-sm">← Back to Post Details</a>
            <span class="pill-chip chip-pink">Syllabus &amp; Exam Pattern</span>
            <span class="pill-chip chip-cream">${escapeHtml(formatDisplayDate(post.publish_date || post.created_at))}</span>
          </div>
          <h1 id="syllabus-page-h1" class="post-main-title">${escapeHtml(post.title)} — Syllabus &amp; Exam Pattern</h1>
          ${post.short_description ? `<p class="post-lead">${escapeHtml(post.short_description)}</p>` : ''}
        </header>

        ${renderAdSlot('ad_post_top', siteSettings, 'ad-in-article')}

        <section class="structured-box" aria-labelledby="syllabus-detail-heading">
          <h2 id="syllabus-detail-heading" class="structured-head head-pink">Complete Syllabus &amp; Exam Pattern</h2>
          <div class="structured-pad-body">
            ${syllabusList.length
              ? `<ul class="portal-bullet-list">${syllabusList.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
              : '<p>Is post ke liye syllabus jankari jald update ki jayegi.</p>'}
          </div>
        </section>

        ${renderAdSlot('ad_post_mid', siteSettings, 'ad-in-article')}

        <div class="empty-actions" style="margin: 1rem 0;">
          <a href="${postHref}" class="btn-pill btn-orange">← Back to ${escapeHtml(post.title)}</a>
          <a href="/category/${escapeHtml(post.category_slug)}" class="btn-pill btn-white">More ${escapeHtml(post.category_name)} Updates</a>
        </div>

        ${renderAdSlot('ad_post_bottom', siteSettings, 'ad-in-article')}
      </article>

      ${renderSidebar({ siteSettings, recentPosts })}
    </div>
  </div>`;
}
