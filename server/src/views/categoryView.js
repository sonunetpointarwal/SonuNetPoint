import {
  escapeHtml,
  formatDisplayDate,
  getCategoryIconSvg,
  renderAdSlot,
  renderSidebar
} from './layout.js';

export function renderCategoryOrSearchPage({
  siteSettings,
  category = null,
  searchQuery = '',
  posts = [],
  total = 0,
  page = 1,
  perPage = 15,
  recentPosts = []
}) {
  const isSearch = !category;
  const pageTitle = isSearch
    ? (searchQuery ? `Search: "${searchQuery}"` : 'All Published Updates')
    : category.name;
  const pageDesc = isSearch
    ? (searchQuery ? `${total} matching updates found` : 'Latest updates from all categories')
    : (category.description || `Latest ${category.name} updates`);
  const headColor = category?.color_token || 'orange';

  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const baseQueryUrl = isSearch
    ? `/search?q=${encodeURIComponent(searchQuery)}`
    : `/category/${encodeURIComponent(category.slug)}`;
  const pageHref = (p) => (isSearch ? `${baseQueryUrl}&page=${p}` : `${baseQueryUrl}?page=${p}`);

  const buildPostCard = (post) => `<article class="archive-post-card">
    <a href="/post/${escapeHtml(post.slug)}" class="archive-thumb-link">
      ${post.featured_image
        ? `<img src="${escapeHtml(post.featured_image)}" alt="${escapeHtml(post.title)}" width="160" height="100" loading="lazy">`
        : `<span class="archive-thumb-fallback tile-${escapeHtml(post.category_color || headColor)}">${getCategoryIconSvg('briefcase')}</span>`}
    </a>
    <div class="archive-post-body">
      <div class="archive-post-meta">
        <a href="/category/${escapeHtml(post.category_slug)}" class="cat-badge tile-${escapeHtml(post.category_color || 'yellow')}">${escapeHtml(post.category_name)}</a>
        <span class="meta-date">${escapeHtml(formatDisplayDate(post.publish_date || post.created_at))}</span>
        ${post.last_date ? `<span class="meta-last-date">Last Date: ${escapeHtml(post.last_date)}</span>` : ''}
      </div>
      <h2 class="archive-post-title">
        <a href="/post/${escapeHtml(post.slug)}">${escapeHtml(post.title)}</a>
      </h2>
      ${post.short_description ? `<p class="archive-post-excerpt">${escapeHtml(post.short_description)}</p>` : ''}
      <div class="archive-post-foot">
        <a href="/post/${escapeHtml(post.slug)}" class="read-more-pill">Read More →</a>
      </div>
    </div>
  </article>`;

  const postsMarkup = posts.length
    ? posts.map((post, idx) => {
        const card = buildPostCard(post);
        // Mirror reference archive mid-list ad slot cleanly after 4th card when enabled
        if (idx === 3) {
          return `${card}\n${renderAdSlot('ad_category_inline', siteSettings, 'ad-inline-archive')}`;
        }
        return card;
      }).join('\n')
    : `<div class="empty-state-card">
        <p class="empty-title">Abhi koi update nahi</p>
        <p class="empty-sub">${isSearch && searchQuery
          ? `"${escapeHtml(searchQuery)}" ke liye koi post nahi mili.`
          : 'Is category mein abhi koi post publish nahi hui hai.'}</p>
        <div class="empty-actions">
          <a href="/" class="btn-pill btn-white">← Back to Home</a>
          <a href="/print" class="btn-pill btn-orange">Open Print Service</a>
        </div>
      </div>`;

  const paginationMarkup = totalPages > 1
    ? `<nav class="pagination-nav" aria-label="Pagination">
        ${page > 1 ? `<a href="${pageHref(page - 1)}" class="page-pill">← Prev</a>` : ''}
        <span class="page-status">Page ${page} of ${totalPages}</span>
        ${page < totalPages ? `<a href="${pageHref(page + 1)}" class="page-pill">Next →</a>` : ''}
      </nav>`
    : '';

  return `<div class="page-shell">
    <nav class="breadcrumb-nav" aria-label="Breadcrumb">
      <a href="/">Home</a>
      <span aria-hidden="true">/</span>
      <span aria-current="page">${escapeHtml(pageTitle)}</span>
    </nav>

    <div class="two-col-portal">
      <section class="portal-main-col" aria-labelledby="archive-heading">
        <div class="archive-header-card head-${escapeHtml(headColor)}">
          <div>
            <h1 id="archive-heading">${escapeHtml(pageTitle)}</h1>
            <p>${escapeHtml(pageDesc)}</p>
          </div>
          <span class="pill-chip chip-white">${total} ${total === 1 ? 'Post' : 'Posts'}</span>
        </div>

        ${isSearch ? `<div class="inline-search-panel">
          <search>
            <form action="/search" method="GET" class="hero-search-form" role="search">
              <label for="archive-search-input" class="visually-hidden">Search posts</label>
              <input id="archive-search-input" type="search" name="q" value="${escapeHtml(searchQuery)}" placeholder="Search jobs, admit cards, results..." enterkeyhint="search">
              <button type="submit" class="btn-pill btn-orange">Search</button>
            </form>
          </search>
        </div>` : ''}

        <div class="archive-list">
          ${postsMarkup}
        </div>

        ${paginationMarkup}
      </section>

      ${renderSidebar({ siteSettings, recentPosts })}
    </div>
  </div>`;
}
