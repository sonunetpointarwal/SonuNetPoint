import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from '../server/node_modules/qrcode/lib/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function loadRootEnv() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    out[k] = v;
  }
  return out;
}

const fileEnv = loadRootEnv();
const argUrl = process.argv.find((a) => a.startsWith('--url='))?.slice(6) || process.argv[2];
const basePublicUrl = (process.env.PUBLIC_URL || fileEnv.PUBLIC_URL || 'http://localhost:3000').replace(/\/+$/, '');
const targetUrl = (argUrl || `${basePublicUrl}/print`).trim();
const cafeName = (process.env.CAFE_NAME || fileEnv.CAFE_NAME || 'Sonu Net Point').trim();

const qrPngPath = path.join(__dirname, 'qr-code.png');
const qrSvgPath = path.join(__dirname, 'qr-code.svg');
const posterPath = path.join(__dirname, 'poster-a5.html');

await QRCode.toFile(qrPngPath, targetUrl, { width: 600, margin: 2 });
const qrSvg = await QRCode.toString(targetUrl, { type: 'svg', margin: 2 });
fs.writeFileSync(qrSvgPath, qrSvg, 'utf8');

function escapeHtml(val) {
  return String(val).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

const posterHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>A5 Counter Poster | ${escapeHtml(cafeName)}</title>
  <style>
    @page {
      size: A5 portrait;
      margin: 0;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      background: #e2e8f0;
      display: flex;
      justify-content: center;
      padding: 16px;
    }
    .poster {
      width: 148mm;
      height: 210mm;
      background: #ffffff;
      border-radius: 12px;
      padding: 10mm 10mm 8mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      text-align: center;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16);
      border: 2px solid #1d4ed8;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .poster { box-shadow: none; border-radius: 0; width: 100%; height: 100vh; }
      .no-print { display: none; }
    }
    .header-tag {
      display: inline-block;
      background: #1d4ed8;
      color: #ffffff;
      font-weight: 800;
      font-size: 11pt;
      padding: 4px 14px;
      border-radius: 999px;
      letter-spacing: 0.5px;
    }
    h1 {
      margin: 6px 0 4px;
      font-size: 20pt;
      color: #0f172a;
    }
    .sub {
      margin: 0;
      font-size: 11pt;
      color: #334155;
      font-weight: 600;
    }
    .qr-box {
      margin: 8px auto;
      padding: 8px;
      border: 3px solid #0f172a;
      border-radius: 14px;
      width: 66mm;
      height: 66mm;
      display: grid;
      place-items: center;
      background: #ffffff;
    }
    .qr-box svg {
      width: 100%;
      height: 100%;
      display: block;
    }
    .steps {
      text-align: left;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 8px 12px;
      font-size: 10pt;
      color: #1e293b;
    }
    .steps ol {
      margin: 4px 0 0;
      padding-left: 18px;
    }
    .steps li {
      margin-bottom: 3px;
    }
    .privacy {
      background: #ecfdf5;
      border: 1px solid #6ee7b7;
      color: #064e3b;
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 9.5pt;
      font-weight: 700;
    }
    .url {
      font-size: 8.5pt;
      color: #475569;
      word-break: break-all;
    }
  </style>
</head>
<body>
  <main class="poster">
    <div>
      <span class="header-tag">${escapeHtml(cafeName.toUpperCase())}</span>
      <h1>QR Scan Karein &amp; Print Nikalein!</h1>
      <p class="sub">Aadhaar • PAN • Licence • Voter ID • Photo • PDF</p>
    </div>

    <div class="qr-box" aria-label="QR Code for self-service printing">
      ${qrSvg}
    </div>

    <div class="steps">
      <strong>Kaise Print Karein (3 Aasan Steps):</strong>
      <ol>
        <li>Phone ke camera se QR scan karein</li>
        <li>Document photo click karein (Auto-crop + A4 preview)</li>
        <li>UPI se pay karein — Print apne aap nikal aayega!</li>
      </ol>
    </div>

    <div class="privacy">
      🔒 100% Safe: Print hone ke baad aapka document turant delete ho jata hai.
    </div>

    <div class="url">
      ${escapeHtml(targetUrl)}
    </div>
  </main>
</body>
</html>
`;

fs.writeFileSync(posterPath, posterHtml, 'utf8');
console.log(`QR generated for: ${targetUrl}`);
console.log(`- PNG: ${qrPngPath}`);
console.log(`- SVG: ${qrSvgPath}`);
console.log(`- A5 Poster: ${posterPath}`);
