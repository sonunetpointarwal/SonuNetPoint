import { escapeHtml } from './layout.js';

export function renderAgeCalculatorPage({
  siteSettings,
  initialAsOn = '',
  initialMinAge = '',
  initialMaxAge = ''
}) {
  return `<div class="page-shell age-calc-wrap">
    <nav class="breadcrumb-nav" aria-label="Breadcrumb">
      <a href="/">Home</a>
      <span aria-hidden="true">/</span>
      <span aria-current="page">Age Calculator</span>
    </nav>

    <section class="age-calc-card" aria-labelledby="age-calc-title">
      <div class="age-calc-head">
        <span class="pill-chip chip-yellow">🧮 Sarkari Form Age Calculator</span>
        <h1 id="age-calc-title">Exact Age &amp; Eligibility Calculator</h1>
        <p>Apni Date of Birth (DOB) aur Exam / Form ki cut-off date daalkar exact age (Saal, Mahine, Din) aur eligibility turant check karein.</p>
      </div>

      <form id="age-calc-form" class="age-calc-form" novalidate>
        <div class="age-calc-grid">
          <div class="age-field">
            <label for="calc-dob">Date of Birth (Janam Tithi)</label>
            <input id="calc-dob" type="date" required>
          </div>
          <div class="age-field">
            <label for="calc-as-on">Age as on Date (Cut-off Date)</label>
            <input id="calc-as-on" type="date" value="${escapeHtml(initialAsOn)}" required>
          </div>
          <div class="age-field">
            <label for="calc-min-age">Minimum Age (Optional, Years)</label>
            <input id="calc-min-age" type="number" min="0" max="100" placeholder="e.g. 18" value="${escapeHtml(initialMinAge)}">
          </div>
          <div class="age-field">
            <label for="calc-max-age">Maximum Age (Optional, Years)</label>
            <input id="calc-max-age" type="number" min="0" max="100" placeholder="e.g. 28" value="${escapeHtml(initialMaxAge)}">
          </div>
        </div>

        <div class="age-calc-actions">
          <button type="submit" class="btn-pill btn-orange btn-lg">Calculate Age →</button>
          <button type="button" id="age-calc-reset" class="btn-pill btn-white">Reset</button>
        </div>
        <p id="age-calc-err" class="age-calc-err" hidden></p>
      </form>

      <div id="age-calc-result" class="age-calc-result" hidden aria-live="polite">
        <div class="age-result-main">
          <span class="age-result-label">Aapki Exact Age</span>
          <strong id="age-result-ymd" class="age-result-ymd">—</strong>
        </div>
        <div id="age-eligibility-badge" class="age-eligibility-badge" hidden></div>
        <div class="age-stats-grid">
          <div class="age-stat-box">
            <span>Total Months</span>
            <strong id="age-stat-months">—</strong>
          </div>
          <div class="age-stat-box">
            <span>Total Weeks</span>
            <strong id="age-stat-weeks">—</strong>
          </div>
          <div class="age-stat-box">
            <span>Total Days</span>
            <strong id="age-stat-days">—</strong>
          </div>
          <div class="age-stat-box">
            <span>Next Birthday</span>
            <strong id="age-stat-bday">—</strong>
          </div>
        </div>
      </div>

      <p class="age-calc-note">Powered by <strong>${escapeHtml(siteSettings.cafeName)}</strong> • Sabhi Sarkari Vacancy, JEE, aur Admission forms ke liye accurate calculation.</p>
    </section>
  </div>`;
}
