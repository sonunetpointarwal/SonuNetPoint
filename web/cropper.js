/**
 * Document edge detection + perspective correction using OpenCV.js
 * with pure-JS projective homography fallback and interactive 4-corner dragging.
 */

let cvReadyPromise = null;

/**
 * Waits for OpenCV.js WASM runtime to initialize, resolving true if ready or false on timeout/unavailable.
 */
export function waitForOpenCv(timeoutMs = 12000) {
  if (cvReadyPromise) return cvReadyPromise;

  cvReadyPromise = new Promise((resolve) => {
    const start = Date.now();

    const checkCv = () => {
      const g = window.cv;
      if (g && typeof g.Mat === 'function' && typeof g.getPerspectiveTransform === 'function') {
        resolve(true);
        return true;
      }
      if (g && typeof g.then === 'function') {
        g.then((resolvedCv) => {
          window.cv = resolvedCv;
          resolve(Boolean(resolvedCv && typeof resolvedCv.Mat === 'function'));
        }).catch(() => resolve(false));
        return true;
      }
      return false;
    };

    if (checkCv()) return;

    const timer = setInterval(() => {
      if (checkCv()) {
        clearInterval(timer);
        return;
      }
      if (window.cv && window.cv.onRuntimeInitialized === undefined) {
        window.cv.onRuntimeInitialized = () => {
          clearInterval(timer);
          resolve(typeof window.cv?.Mat === 'function');
        };
      }
      if (Date.now() - start > timeoutMs) {
        clearInterval(timer);
        resolve(false);
      }
    }, 80);
  });

  return cvReadyPromise;
}

/**
 * Loads an image Blob/File into an orientation-corrected canvas scaled to maxDim.
 */
export async function loadImageToCanvas(fileOrBlob, maxDim = 1800) {
  let bitmap = null;
  let width = 0;
  let height = 0;

  if (typeof createImageBitmap === 'function') {
    try {
      bitmap = await createImageBitmap(fileOrBlob, { imageOrientation: 'from-image' });
      width = bitmap.width;
      height = bitmap.height;
    } catch {
      bitmap = null;
    }
  }

  let imgEl = null;
  if (!bitmap) {
    const url = URL.createObjectURL(fileOrBlob);
    try {
      imgEl = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = url;
      });
      width = imgEl.naturalWidth || imgEl.width;
      height = imgEl.naturalHeight || imgEl.height;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const scale = Math.min(1, maxDim / Math.max(width, height));
  const outW = Math.max(1, Math.round(width * scale));
  const outH = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap || imgEl, 0, 0, outW, outH);
  if (bitmap && typeof bitmap.close === 'function') {
    bitmap.close();
  }
  return canvas;
}

/**
 * Rotates a canvas 90 degrees clockwise.
 */
export function rotateCanvas90(sourceCanvas) {
  const out = document.createElement('canvas');
  out.width = sourceCanvas.height;
  out.height = sourceCanvas.width;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(sourceCanvas, -sourceCanvas.width / 2, -sourceCanvas.height / 2);
  return out;
}

/**
 * Orders 4 arbitrary points as [topLeft, topRight, bottomRight, bottomLeft].
 */
export function orderCorners(pts) {
  const sortedBySum = [...pts].sort((a, b) => (a.x + a.y) - (b.x + b.y));
  const tl = sortedBySum[0];
  const br = sortedBySum[3];
  const remaining = [sortedBySum[1], sortedBySum[2]].sort((a, b) => (a.y - a.x) - (b.y - b.x));
  const tr = remaining[0];
  const bl = remaining[1];
  return [
    { x: tl.x, y: tl.y },
    { x: tr.x, y: tr.y },
    { x: br.x, y: br.y },
    { x: bl.x, y: bl.y }
  ];
}

export function defaultInsetCorners(w, h, insetRatio = 0.08) {
  const dx = Math.round(w * insetRatio);
  const dy = Math.round(h * insetRatio);
  return [
    { x: dx, y: dy },
    { x: w - dx, y: dy },
    { x: w - dx, y: h - dy },
    { x: dx, y: h - dy }
  ];
}

/**
 * Auto-detects 4 document corners on a source canvas using OpenCV.js.
 * Returns { corners: [{x,y}x4], detected: boolean, engine: 'opencv' | 'fallback' }.
 */
export async function detectDocumentCorners(sourceCanvas) {
  const ready = await waitForOpenCv(5000);
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;

  if (!ready || !window.cv) {
    return { corners: defaultInsetCorners(w, h), detected: false, engine: 'fallback' };
  }

  const cv = window.cv;
  const detectWidth = Math.min(520, w);
  const ratio = detectWidth / w;
  const detectHeight = Math.max(1, Math.round(h * ratio));

  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = detectWidth;
  smallCanvas.height = detectHeight;
  smallCanvas.getContext('2d').drawImage(sourceCanvas, 0, 0, detectWidth, detectHeight);

  const mats = [];
  const track = (m) => { mats.push(m); return m; };

  try {
    const src = track(cv.imread(smallCanvas));
    const gray = track(new cv.Mat());
    const blurred = track(new cv.Mat());
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);

    const imgArea = detectWidth * detectHeight;
    const kernel = track(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5)));

    const candidatePipelines = [
      () => {
        const edges = track(new cv.Mat());
        cv.Canny(blurred, edges, 45, 140);
        cv.dilate(edges, edges, kernel);
        return edges;
      },
      () => {
        const thresh = track(new cv.Mat());
        cv.adaptiveThreshold(blurred, thresh, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, 15, 4);
        cv.morphologyEx(thresh, thresh, cv.MORPH_CLOSE, kernel);
        return thresh;
      }
    ];

    let bestCorners = null;
    let bestArea = 0;

    for (const buildBinary of candidatePipelines) {
      const bin = buildBinary();
      const contours = track(new cv.MatVector());
      const hierarchy = track(new cv.Mat());
      cv.findContours(bin, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

      const count = contours.size();
      const areas = [];
      for (let i = 0; i < count; i++) {
        const c = contours.get(i);
        const area = cv.contourArea(c);
        c.delete();
        areas.push({ i, area });
      }
      areas.sort((a, b) => b.area - a.area);

      for (const item of areas.slice(0, 6)) {
        if (item.area < imgArea * 0.12 || item.area > imgArea * 0.98) continue;
        const c = contours.get(item.i);
        const peri = cv.arcLength(c, true);
        let found = false;

        for (const epsFactor of [0.02, 0.03, 0.045]) {
          const approx = new cv.Mat();
          try {
            cv.approxPolyDP(c, approx, epsFactor * peri, true);
            if (approx.rows === 4 && cv.isContourConvex(approx)) {
              const pts = [];
              for (let r = 0; r < 4; r++) {
                pts.push({
                  x: Math.round(approx.data32S[r * 2] / ratio),
                  y: Math.round(approx.data32S[r * 2 + 1] / ratio)
                });
              }
              if (item.area > bestArea) {
                bestArea = item.area;
                bestCorners = orderCorners(pts);
              }
              found = true;
              break;
            }
          } finally {
            approx.delete();
          }
        }
        c.delete();
        if (found && bestArea > imgArea * 0.25) break;
      }
      if (bestCorners) break;
    }

    if (bestCorners) {
      return {
        corners: bestCorners.map((p) => ({
          x: Math.max(0, Math.min(w, p.x)),
          y: Math.max(0, Math.min(h, p.y))
        })),
        detected: true,
        engine: 'opencv'
      };
    }
    return { corners: defaultInsetCorners(w, h), detected: false, engine: 'opencv' };
  } catch {
    return { corners: defaultInsetCorners(w, h), detected: false, engine: 'fallback' };
  } finally {
    for (const m of mats) {
      try { m.delete(); } catch {}
    }
  }
}

/**
 * Solves 8x8 linear system for projective homography H mapping dst(u,v) -> src(x,y)
 * as a zero-dependency fallback if OpenCV WASM isn't available.
 */
function solveHomography(srcPts, dstPts) {
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const x = dstPts[i].x;
    const y = dstPts[i].y;
    const u = srcPts[i].x;
    const v = srcPts[i].y;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) pivot = row;
    }
    [A[col], A[pivot]] = [A[pivot], A[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];

    const div = A[col][col] || 1e-12;
    for (let j = col; j < n; j++) A[col][j] /= div;
    b[col] /= div;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      for (let j = col; j < n; j++) A[row][j] -= factor * A[col][j];
      b[row] -= factor * b[col];
    }
  }
  return [b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 1];
}

function warpPerspectiveFallback(sourceCanvas, ordered, outW, outH) {
  const dstPts = [
    { x: 0, y: 0 },
    { x: outW, y: 0 },
    { x: outW, y: outH },
    { x: 0, y: outH }
  ];
  const H = solveHomography(ordered, dstPts);

  const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  const srcImg = srcCtx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
  const sData = srcImg.data;
  const sW = sourceCanvas.width;
  const sH = sourceCanvas.height;

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const outCtx = out.getContext('2d');
  const outImg = outCtx.createImageData(outW, outH);
  const dData = outImg.data;

  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const denom = H[6] * x + H[7] * y + 1;
      const sx = (H[0] * x + H[1] * y + H[2]) / denom;
      const sy = (H[3] * x + H[4] * y + H[5]) / denom;
      const ix = Math.round(sx);
      const iy = Math.round(sy);
      const dIdx = (y * outW + x) * 4;
      if (ix >= 0 && ix < sW && iy >= 0 && iy < sH) {
        const sIdx = (iy * sW + ix) * 4;
        dData[dIdx] = sData[sIdx];
        dData[dIdx + 1] = sData[sIdx + 1];
        dData[dIdx + 2] = sData[sIdx + 2];
        dData[dIdx + 3] = 255;
      } else {
        dData[dIdx] = 255;
        dData[dIdx + 1] = 255;
        dData[dIdx + 2] = 255;
        dData[dIdx + 3] = 255;
      }
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return out;
}

/**
 * Applies 4-point perspective warp to straighten the document into a flat rectangle.
 * Uses OpenCV.js when loaded, falling back to JS homography warp if OpenCV is unavailable.
 */
export function warpPerspectiveCrop(sourceCanvas, corners, enhance = false) {
  const ordered = orderCorners(corners);
  const [tl, tr, br, bl] = ordered;

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const rawW = Math.round(Math.max(dist(tl, tr), dist(bl, br)));
  const rawH = Math.round(Math.max(dist(tl, bl), dist(tr, br)));
  const maxOut = 1600;
  const scale = Math.min(1, maxOut / Math.max(rawW, rawH, 1));
  const outW = Math.max(80, Math.round(rawW * scale));
  const outH = Math.max(80, Math.round(rawH * scale));

  let resultCanvas;
  const cv = window.cv;
  if (cv && typeof cv.Mat === 'function' && typeof cv.getPerspectiveTransform === 'function') {
    const mats = [];
    const track = (m) => { mats.push(m); return m; };
    try {
      const src = track(cv.imread(sourceCanvas));
      const dst = track(new cv.Mat());
      const srcTri = track(cv.matFromArray(4, 1, cv.CV_32FC2, [
        tl.x, tl.y,
        tr.x, tr.y,
        br.x, br.y,
        bl.x, bl.y
      ]));
      const dstTri = track(cv.matFromArray(4, 1, cv.CV_32FC2, [
        0, 0,
        outW, 0,
        outW, outH,
        0, outH
      ]));
      const M = track(cv.getPerspectiveTransform(srcTri, dstTri));
      cv.warpPerspective(src, dst, M, new cv.Size(outW, outH), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(255, 255, 255, 255));

      resultCanvas = document.createElement('canvas');
      resultCanvas.width = outW;
      resultCanvas.height = outH;
      cv.imshow(resultCanvas, dst);
    } catch {
      resultCanvas = warpPerspectiveFallback(sourceCanvas, ordered, outW, outH);
    } finally {
      for (const m of mats) {
        try { m.delete(); } catch {}
      }
    }
  } else {
    resultCanvas = warpPerspectiveFallback(sourceCanvas, ordered, outW, outH);
  }

  if (enhance) {
    return applyClearScanFilter(resultCanvas);
  }
  return resultCanvas;
}

/**
 * Mild contrast & white-point cleanup for legible Aadhaar/document text without destroying photos.
 */
export function applyClearScanFilter(canvas) {
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0);
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    // Boost contrast slightly while keeping color fidelity
    for (let c = 0; c < 3; c++) {
      let v = (d[i + c] - 128) * 1.18 + 136;
      d[i + c] = v < 0 ? 0 : (v > 255 ? 255 : v);
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

/**
 * Interactive 4-corner canvas editor controller with pointer capture + zoom loupe.
 */
export class CornerEditor {
  constructor(canvas, onCornerSelectChange) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onCornerSelectChange = onCornerSelectChange;
    this.sourceCanvas = null;
    this.corners = [];
    this.scale = 1;
    this.activeIdx = -1;
    this.selectedCorner = 0;
    this._bindEvents();
  }

  setImage(sourceCanvas, corners) {
    this.sourceCanvas = sourceCanvas;
    const maxDisplayW = Math.min(560, Math.max(280, (this.canvas.parentElement?.clientWidth || 360) - 12));
    const maxDisplayH = Math.round(window.innerHeight * 0.56);
    this.scale = Math.min(maxDisplayW / sourceCanvas.width, maxDisplayH / sourceCanvas.height, 1);

    this.canvas.width = Math.max(100, Math.round(sourceCanvas.width * this.scale));
    this.canvas.height = Math.max(100, Math.round(sourceCanvas.height * this.scale));
    this.corners = corners.map((c) => ({ x: c.x, y: c.y }));
    this.render();
  }

  getCorners() {
    return this.corners.map((c) => ({ x: c.x, y: c.y }));
  }

  selectCorner(idx) {
    this.selectedCorner = idx;
    this.render();
    if (this.onCornerSelectChange) this.onCornerSelectChange(idx);
  }

  nudgeSelected(dx, dy) {
    if (!this.sourceCanvas) return;
    const c = this.corners[this.selectedCorner];
    if (!c) return;
    c.x = Math.max(0, Math.min(this.sourceCanvas.width, c.x + dx));
    c.y = Math.max(0, Math.min(this.sourceCanvas.height, c.y + dy));
    this.render();
  }

  _canvasPointFromEvent(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * this.canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * this.canvas.height;
    return {
      dispX: x,
      dispY: y,
      srcX: x / this.scale,
      srcY: y / this.scale
    };
  }

  _bindEvents() {
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (!this.sourceCanvas) return;
      const pt = this._canvasPointFromEvent(e);
      let nearest = -1;
      let minDist = 36 / this.scale; // generous 36px touch radius

      this.corners.forEach((c, idx) => {
        const d = Math.hypot(c.x - pt.srcX, c.y - pt.srcY);
        if (d < minDist) {
          minDist = d;
          nearest = idx;
        }
      });

      if (nearest !== -1) {
        this.activeIdx = nearest;
        this.selectedCorner = nearest;
        if (this.onCornerSelectChange) this.onCornerSelectChange(nearest);
        try { this.canvas.setPointerCapture(e.pointerId); } catch {}
        this.render(true);
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.activeIdx === -1 || !this.sourceCanvas) return;
      const pt = this._canvasPointFromEvent(e);
      this.corners[this.activeIdx] = {
        x: Math.max(0, Math.min(this.sourceCanvas.width, pt.srcX)),
        y: Math.max(0, Math.min(this.sourceCanvas.height, pt.srcY))
      };
      this.render(true);
    });

    const stopDrag = () => {
      if (this.activeIdx !== -1) {
        this.activeIdx = -1;
        this.render(false);
      }
    };
    this.canvas.addEventListener('pointerup', stopDrag);
    this.canvas.addEventListener('pointercancel', stopDrag);
    this.canvas.addEventListener('lostpointercapture', stopDrag);
  }

  render(showLoupe = false) {
    if (!this.sourceCanvas) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.sourceCanvas, 0, 0, w, h);

    const pts = this.corners.map((c) => ({ x: c.x * this.scale, y: c.y * this.scale }));

    // Darkened outside mask
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.closePath();
    ctx.fill('evenodd');
    ctx.restore();

    // Polygon outline
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.stroke();

    // Handles
    pts.forEach((p, idx) => {
      const isActive = idx === this.activeIdx || idx === this.selectedCorner;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isActive ? 13 : 10, 0, Math.PI * 2);
      ctx.fillStyle = isActive ? '#1d4ed8' : '#0284c7';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    });
    ctx.restore();

    // Magnifying loupe while dragging
    if (showLoupe && this.activeIdx !== -1) {
      const srcC = this.corners[this.activeIdx];
      const dispC = pts[this.activeIdx];
      const loupeR = 44;
      const loupeX = dispC.x < w / 2 ? w - loupeR - 12 : loupeR + 12;
      const loupeY = loupeR + 12;

      ctx.save();
      ctx.beginPath();
      ctx.arc(loupeX, loupeY, loupeR, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(loupeX - loupeR, loupeY - loupeR, loupeR * 2, loupeR * 2);
      const srcHalf = 45;
      ctx.drawImage(
        this.sourceCanvas,
        srcC.x - srcHalf,
        srcC.y - srcHalf,
        srcHalf * 2,
        srcHalf * 2,
        loupeX - loupeR,
        loupeY - loupeR,
        loupeR * 2,
        loupeR * 2
      );
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(loupeX - 12, loupeY);
      ctx.lineTo(loupeX + 12, loupeY);
      ctx.moveTo(loupeX, loupeY - 12);
      ctx.lineTo(loupeX, loupeY + 12);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(loupeX, loupeY, loupeR, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.restore();
    }
  }
}
