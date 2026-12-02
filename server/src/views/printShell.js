import { escapeHtml } from './layout.js';

/**
 * Renders the self-service cyber-cafe print wizard (/print) wrapped cleanly
 * inside the unified Sonu Net Point layout/header/footer.
 */
export function renderPrintPageBody({ siteSettings }) {
  return `<section class="page-shell print-portal-wrap">
    <div id="live-announcer" class="visually-hidden" aria-live="polite" aria-atomic="true"></div>

    <div class="print-hero-strip">
      <div>
        <span class="pill-chip chip-yellow">🖨️ Self-Service Smart Print</span>
        <h1 class="print-hero-heading">Mobile Se Scan Karein &amp; Instant Print Nikaalein</h1>
        <p class="print-hero-sub" id="cafe-name-label">${escapeHtml(siteSettings.cafeName)} — ${escapeHtml(siteSettings.contactAddress)}</p>
      </div>
      <div class="privacy-chip-badge" role="note">
        <span aria-hidden="true">🛡️</span>
        <span><strong>100% Private:</strong> Print hone ke baad aapka document turant delete ho jata hai.</span>
      </div>
    </div>

    <div class="app-main print-wizard-shell">
      <nav aria-label="Print Progress" class="stepper-nav">
        <ol class="stepper" id="stepper">
          <li data-step="1" aria-current="step"><span class="step-num">1</span><span class="step-txt">Doc</span></li>
          <li data-step="2"><span class="step-num">2</span><span class="step-txt">Scan</span></li>
          <li data-step="3"><span class="step-num">3</span><span class="step-txt">A4 &amp; Price</span></li>
          <li data-step="4"><span class="step-num">4</span><span class="step-txt">Pay &amp; Print</span></li>
        </ol>
      </nav>

      <!-- STEP 1: Choose Document Type -->
      <section id="step-1" class="card-section" aria-labelledby="step-1-heading">
        <h2 id="step-1-heading" tabindex="-1">Kaunsa Document Print Karna Hai?</h2>
        <p class="section-sub">Choose document type to begin</p>

        <fieldset class="doc-fieldset">
          <legend class="visually-hidden">Document Type Options</legend>
          <div class="doc-grid" id="doc-type-grid">
            <label class="doc-option">
              <input type="radio" name="docType" value="aadhaar" checked class="visually-hidden">
              <span class="doc-card">
                <span class="doc-icon" aria-hidden="true">🪪</span>
                <span class="doc-title">Aadhaar Card</span>
                <span class="doc-desc">Front + Back (1 A4 page par)</span>
              </span>
            </label>

            <label class="doc-option">
              <input type="radio" name="docType" value="single_page" class="visually-hidden">
              <span class="doc-card">
                <span class="doc-icon" aria-hidden="true">📄</span>
                <span class="doc-title">PDF &amp; Single Image Page</span>
                <span class="doc-desc">PDF file ya 1 Page Photo / Image</span>
              </span>
            </label>

            <label class="doc-option">
              <input type="radio" name="docType" value="pan" class="visually-hidden">
              <span class="doc-card">
                <span class="doc-icon" aria-hidden="true">💳</span>
                <span class="doc-title">PAN Card</span>
                <span class="doc-desc">Front ya Front + Back</span>
              </span>
            </label>

            <label class="doc-option">
              <input type="radio" name="docType" value="dl" class="visually-hidden">
              <span class="doc-card">
                <span class="doc-icon" aria-hidden="true">🚗</span>
                <span class="doc-title">Driving Licence</span>
                <span class="doc-desc">Front + Back (1 A4 page par)</span>
              </span>
            </label>

            <label class="doc-option">
              <input type="radio" name="docType" value="voter_id" class="visually-hidden">
              <span class="doc-card">
                <span class="doc-icon" aria-hidden="true">🗳️</span>
                <span class="doc-title">Voter ID</span>
                <span class="doc-desc">Front + Back (1 A4 page par)</span>
              </span>
            </label>

            <label class="doc-option">
              <input type="radio" name="docType" value="photo" class="visually-hidden">
              <span class="doc-card">
                <span class="doc-icon" aria-hidden="true">🤳</span>
                <span class="doc-title">Photo Print</span>
                <span class="doc-desc">1 / 6 / 12 / 30 Pics • Colour ₹60</span>
              </span>
            </label>
          </div>
        </fieldset>

        <div id="pan-side-option" class="inline-option" hidden>
          <label class="checkbox-row" for="pan-include-back">
            <input type="checkbox" id="pan-include-back" name="panIncludeBack">
            <span>PAN Back side bhi print karna hai (Front + Back)</span>
          </label>
        </div>

        <div class="action-bar">
          <button type="button" id="btn-start-scan" class="btn btn-primary btn-full">
            Aage Badhein / Next →
          </button>
        </div>
      </section>

      <!-- STEP 2: Capture & Auto-Crop -->
      <section id="step-2" class="card-section" aria-labelledby="step-2-heading" hidden>
        <div class="section-top-row">
          <button type="button" id="btn-back-to-1" class="btn btn-ghost btn-sm">← Back</button>
          <div class="side-pills" id="side-pills" role="group" aria-label="Document sides"></div>
        </div>

        <h2 id="step-2-heading" tabindex="-1">Front Side Scan Karein</h2>

        <div id="capture-picker" class="capture-box">
          <p id="step-2-sub" class="section-sub">💡 Saaf roshni mein seedhi jagah rakh kar photo khinchein ya gallery se chunein.</p>

          <div class="capture-actions">
            <button type="button" id="btn-camera-capture" class="btn btn-primary btn-lg">
              <span aria-hidden="true">📷</span>
              <span>Camera se click karo</span>
            </button>

            <button type="button" id="btn-gallery-pick" class="btn btn-secondary btn-lg">
              <span aria-hidden="true">🖼️</span>
              <span>Gallery se chuno</span>
            </button>
          </div>

          <input type="file" id="input-camera" accept="image/*" capture="environment" class="visually-hidden" tabindex="-1">
          <input type="file" id="input-gallery" accept="image/*" class="visually-hidden" tabindex="-1">
        </div>

        <div id="crop-editor" class="crop-editor" hidden>
          <div class="editor-status-bar">
            <span id="cv-status-badge" class="status-pill">Auto-detecting corners...</span>
            <div class="editor-mini-tools">
              <button type="button" id="btn-rotate-img" class="btn btn-ghost btn-sm" aria-label="Rotate image 90 degrees">↻ Rotate</button>
              <button type="button" id="btn-reset-corners" class="btn btn-ghost btn-sm">Reset</button>
            </div>
          </div>

          <div class="canvas-stage" id="canvas-stage">
            <canvas id="crop-canvas" aria-label="Document corner adjustment area"></canvas>
          </div>

          <p class="helper-hint">4 corners ko kheench kar document ke konon par set karein.</p>

          <details class="corner-nudge-details">
            <summary>Keyboard / Button se corner set karein</summary>
            <div class="nudge-controls">
              <div class="nudge-corner-select" role="group" aria-label="Select corner">
                <button type="button" class="btn btn-sm corner-tab active" data-corner="0">Top-Left</button>
                <button type="button" class="btn btn-sm corner-tab" data-corner="1">Top-Right</button>
                <button type="button" class="btn btn-sm corner-tab" data-corner="2">Bottom-Right</button>
                <button type="button" class="btn btn-sm corner-tab" data-corner="3">Bottom-Left</button>
              </div>
              <div class="nudge-arrows" role="group" aria-label="Move selected corner">
                <button type="button" class="btn btn-sm" data-dx="0" data-dy="-12" aria-label="Move corner up">↑</button>
                <button type="button" class="btn btn-sm" data-dx="-12" data-dy="0" aria-label="Move corner left">←</button>
                <button type="button" class="btn btn-sm" data-dx="12" data-dy="0" aria-label="Move corner right">→</button>
                <button type="button" class="btn btn-sm" data-dx="0" data-dy="12" aria-label="Move corner down">↓</button>
              </div>
            </div>
          </details>

          <div class="dual-actions">
            <button type="button" id="btn-retake-from-crop" class="btn btn-secondary">🔄 Retake</button>
            <button type="button" id="btn-apply-crop" class="btn btn-primary">✂️ Crop Preview</button>
          </div>
        </div>

        <div id="crop-preview" class="crop-preview" hidden>
          <div class="preview-frame">
            <img id="cropped-preview-img" src="" alt="Cropped document preview">
          </div>

          <div class="filter-toggle-row" role="group" aria-label="Scan clarity options">
            <button type="button" id="btn-filter-original" class="btn btn-sm active" aria-pressed="true">Original Colour</button>
            <button type="button" id="btn-filter-enhance" class="btn btn-sm" aria-pressed="false">✨ Clear Scan</button>
            <button type="button" id="btn-readjust-corners" class="btn btn-sm">✏️ Corners Fix</button>
          </div>

          <div class="dual-actions">
            <button type="button" id="btn-retake-from-preview" class="btn btn-secondary">🔄 Retake</button>
            <button type="button" id="btn-confirm-side" class="btn btn-success">✅ Confirm</button>
          </div>
        </div>
      </section>

      <!-- STEP 3: Final A4 Preview & Print Options -->
      <section id="step-3" class="card-section" aria-labelledby="step-3-heading" hidden>
        <div class="section-top-row">
          <button type="button" id="btn-back-to-2" class="btn btn-ghost btn-sm">← Sides Badlein / Retake</button>
        </div>

        <h2 id="step-3-heading" tabindex="-1">Final A4 Preview &amp; Print Settings</h2>
        <p class="section-sub">Check karein — A4 white paper par bilkul aisa print niklega</p>

        <div id="a4-preview-wrapper" class="a4-preview-wrapper">
          <div class="a4-sheet" id="a4-sheet">
            <canvas id="a4-preview-canvas" aria-label="Final A4 print layout preview"></canvas>
          </div>
          <div id="pdf-direct-card" class="pdf-direct-card" hidden>
            <span class="pdf-badge" aria-hidden="true">📄 PDF</span>
            <p id="pdf-direct-name" class="pdf-name">document.pdf</p>
            <p id="pdf-direct-meta" class="pdf-meta"></p>
          </div>
        </div>

        <fieldset id="card-size-fieldset" class="option-fieldset">
          <legend>Card Size on A4</legend>
          <div class="pill-group">
            <label class="pill-option">
              <input type="radio" name="sizeMode" value="actual" checked class="visually-hidden">
              <span>Standard Card Size (9.4 × 5.8 cm)</span>
            </label>
          </div>
        </fieldset>

        <fieldset id="photo-layout-fieldset" class="option-fieldset" hidden>
          <legend>Photo Count &amp; Size (1-Click Set on A4)</legend>
          <div class="photo-pill-grid">
            <label class="pill-option photo-pill-option">
              <input type="radio" name="photoLayout" value="passport_1" class="visually-hidden">
              <span>1 Pic</span>
            </label>
            <label class="pill-option photo-pill-option">
              <input type="radio" name="photoLayout" value="passport_2" class="visually-hidden">
              <span>2 Pics</span>
            </label>
            <label class="pill-option photo-pill-option">
              <input type="radio" name="photoLayout" value="passport_4" class="visually-hidden">
              <span>4 Pics</span>
            </label>
            <label class="pill-option photo-pill-option">
              <input type="radio" name="photoLayout" value="passport_6" checked class="visually-hidden">
              <span>6 Pics</span>
            </label>
            <label class="pill-option photo-pill-option">
              <input type="radio" name="photoLayout" value="passport_8" class="visually-hidden">
              <span>8 Pics</span>
            </label>
            <label class="pill-option photo-pill-option">
              <input type="radio" name="photoLayout" value="passport_12" class="visually-hidden">
              <span>12 Pics</span>
            </label>
            <label class="pill-option photo-pill-option">
              <input type="radio" name="photoLayout" value="passport_16" class="visually-hidden">
              <span>16 Pics</span>
            </label>
            <label class="pill-option photo-pill-option">
              <input type="radio" name="photoLayout" value="passport_20" class="visually-hidden">
              <span>20 Pics</span>
            </label>
            <label class="pill-option photo-pill-option">
              <input type="radio" name="photoLayout" value="passport_24" class="visually-hidden">
              <span>24 Pics</span>
            </label>
            <label class="pill-option photo-pill-option">
              <input type="radio" name="photoLayout" value="passport_30" class="visually-hidden">
              <span>30 Pics</span>
            </label>
            <label class="pill-option photo-pill-option">
              <input type="radio" name="photoLayout" value="postcard_1" class="visually-hidden">
              <span>4×6" (1)</span>
            </label>
            <label class="pill-option photo-pill-option">
              <input type="radio" name="photoLayout" value="postcard_2" class="visually-hidden">
              <span>4×6" (2)</span>
            </label>
            <label class="pill-option photo-pill-option">
              <input type="radio" name="photoLayout" value="full_a4" class="visually-hidden">
              <span>Full A4</span>
            </label>
          </div>
        </fieldset>

        <fieldset class="option-fieldset">
          <legend>Kitni Copies Chahiye? (Copies: 1–5)</legend>
          <div class="copies-group" id="copies-group">
            <label class="copy-pill"><input type="radio" name="copies" value="1" checked class="visually-hidden"><span>1</span></label>
            <label class="copy-pill"><input type="radio" name="copies" value="2" class="visually-hidden"><span>2</span></label>
            <label class="copy-pill"><input type="radio" name="copies" value="3" class="visually-hidden"><span>3</span></label>
            <label class="copy-pill"><input type="radio" name="copies" value="4" class="visually-hidden"><span>4</span></label>
            <label class="copy-pill"><input type="radio" name="copies" value="5" class="visually-hidden"><span>5</span></label>
          </div>
        </fieldset>

        <fieldset id="color-mode-fieldset" class="option-fieldset">
          <legend>Print Type (B/W ya Colour)</legend>
          <div class="pill-group">
            <label class="pill-option">
              <input type="radio" name="colorMode" value="bw" checked class="visually-hidden">
              <span>⚫ Black &amp; White (<span id="rate-bw-label">₹10</span>/copy)</span>
            </label>
            <label class="pill-option">
              <input type="radio" name="colorMode" value="color" class="visually-hidden">
              <span>🌈 Colour (<span id="rate-color-label">₹15</span>/copy)</span>
            </label>
          </div>
        </fieldset>

        <div id="photo-color-lock-note" class="photo-color-lock-note" hidden>
          🌈 <strong>Photo Print (Fixed):</strong> Hamesha full <strong>Colour</strong> mein print hoga (<strong><span id="rate-photo-label">₹60</span> / sheet</strong>)
        </div>

        <div class="price-summary" aria-live="polite">
          <div>
            <span class="price-label">Total Payable Amount</span>
            <span class="price-breakdown" id="price-breakdown">1 copy × ₹5 (B/W)</span>
          </div>
          <strong class="price-total" id="price-total">₹5</strong>
        </div>

        <div id="upload-error" class="inline-error" role="alert" hidden></div>

        <div class="action-bar">
          <button type="button" id="btn-pay-print" class="btn btn-primary btn-full btn-lg">
            💳 Pay &amp; Print — ₹5
          </button>
        </div>
      </section>

      <!-- STEP 4: Payment & Live Status -->
      <section id="step-4" class="card-section" aria-labelledby="step-4-heading" hidden>
        <h2 id="step-4-heading" tabindex="-1">UPI Payment &amp; Live Print Status</h2>
        <p class="order-id-pill">Order ID: <code id="order-id-display">-</code></p>

        <div id="payment-panel" class="payment-panel">
          <div class="pay-amount-box">
            <span>Payable Amount</span>
            <strong id="pay-amount-display">₹10.00</strong>
          </div>

          <div class="pay-buttons">
            <button type="button" id="btn-razorpay-open" class="btn btn-primary btn-full btn-lg">
              💳 Pay via Razorpay UPI / QR
            </button>
          </div>

          <p id="waiting-note" class="waiting-note">💳 Razorpay UPI App / QR Scan window khulega...</p>
        </div>

        <div id="printable-doc-panel" class="printable-doc-panel" hidden aria-live="polite">
          <div class="printable-doc-toolbar no-print">
            <div>
              <strong>✅ Payment Verified — Document Ready for Print</strong>
              <p class="printable-doc-sub">Neeche aapka original A4 print layout hai.</p>
            </div>
            <button type="button" id="btn-print-document" class="btn btn-primary btn-sm">
              🖨️ Print Document Again
            </button>
          </div>
          <div id="printable-doc-pages" class="printable-doc-pages"></div>
        </div>

        <div id="live-status-panel" class="live-status-panel" hidden>
          <ol class="status-timeline" id="status-timeline">
            <li data-state="paid">
              <span class="dot" aria-hidden="true"></span>
              <div>
                <strong>Paid / Payment Verified</strong>
                <p>Payment mil gaya, print job queue mein hai</p>
              </div>
            </li>
            <li data-state="printing">
              <span class="dot" aria-hidden="true"></span>
              <div>
                <strong>Printing / Print Ho Raha Hai</strong>
                <p>Cafe printer par document print ho raha hai...</p>
              </div>
            </li>
            <li data-state="printed">
              <span class="dot" aria-hidden="true"></span>
              <div>
                <strong>Printed / Print Complete</strong>
                <p>Apna printout counter/printer tray se lein</p>
              </div>
            </li>
            <li data-state="deleted">
              <span class="dot" aria-hidden="true"></span>
              <div>
                <strong>Data Deleted / Document Deleted</strong>
                <p>Aapka PDF aur saari photos server se turant delete ho gayi hain.</p>
              </div>
            </li>
          </ol>

          <div id="terminal-message" class="terminal-banner" hidden></div>

          <button type="button" id="btn-new-print" class="btn btn-secondary btn-full" hidden>
            🖨️ Naya Document Print Karein
          </button>
        </div>
      </section>
    </div>

  </section>`;
}
