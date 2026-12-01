import { escapeHtml } from './layout.js';

export function renderNotFoundPage({ siteSettings, pathLabel = '' }) {
  return `<section class="page-shell not-found-wrap" aria-labelledby="nf-title">
    <div class="not-found-card">
      <span class="pill-chip chip-pink">404 • Page Not Found</span>
      <h1 id="nf-title">Yeh Page Nahi Mila</h1>
      <p>Maaf kijiye, <code>${escapeHtml(pathLabel)}</code> par koi jankari uplabdh nahi hai. Ho sakta hai link badal gaya ho ya hata diya gaya ho.</p>
      <div class="empty-actions">
        <a href="/" class="btn-pill btn-orange">← Back to ${escapeHtml(siteSettings.cafeName)} Home</a>
        <a href="/print" class="btn-pill btn-white">Open Print Service</a>
      </div>
    </div>
  </section>`;
}
