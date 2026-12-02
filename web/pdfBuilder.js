/**
 * A4 Layout Preview & PDF Generator using pdf-lib.
 * Uses exact print points: 1 cm = 28.3464567 pt; A4 = 595.28 x 841.89 pt.
 * Standard ISO ID-1 Card (Aadhaar/PAN/DL/Voter) = 8.6 cm x 5.4 cm.
 */

export const CM_TO_PT = 72 / 2.54; // 28.3464566929
export const A4_WIDTH_PT = 21.0 * CM_TO_PT;  // ~595.28 pt
export const A4_HEIGHT_PT = 29.7 * CM_TO_PT; // ~841.89 pt

export const CARD_DIMENSIONS_CM = {
  actual: { w: 9.4, h: 5.8 },
  large: { w: 9.4, h: 5.8 }
};

export const PASSPORT_CM = { w: 3.5, h: 4.5 };

/**
 * Computes exact placement boxes in top-down A4 points (origin top-left)
 * so both the HTML Canvas A4 preview and pdf-lib output match identically.
 */
export function computeA4Layout({ docType, sizeMode = 'actual', photoLayout = 'passport_6', hasBack = false }) {
  const boxes = [];

  if (docType === 'single_page') {
    const margin = 1.2 * CM_TO_PT;
    boxes.push({
      side: 'front',
      x: margin,
      y: margin,
      w: A4_WIDTH_PT - margin * 2,
      h: A4_HEIGHT_PT - margin * 2,
      fit: 'contain'
    });
    return boxes;
  }

  if (docType === 'photo') {
    if (photoLayout === 'full_a4') {
      const margin = 1.2 * CM_TO_PT;
      boxes.push({
        side: 'front',
        x: margin,
        y: margin,
        w: A4_WIDTH_PT - margin * 2,
        h: A4_HEIGHT_PT - margin * 2,
        fit: 'contain'
      });
      return boxes;
    }

    const pW = PASSPORT_CM.w * CM_TO_PT;
    const pH = PASSPORT_CM.h * CM_TO_PT;

    if (photoLayout === 'passport_1') {
      boxes.push({
        side: 'front',
        x: (A4_WIDTH_PT - pW) / 2,
        y: 3.0 * CM_TO_PT,
        w: pW,
        h: pH,
        fit: 'cover'
      });
      return boxes;
    }

    // 6 Passport photos: 3 columns x 2 rows near top
    const cols = 3;
    const rows = 2;
    const gapX = 1.0 * CM_TO_PT;
    const gapY = 1.0 * CM_TO_PT;
    const totalW = cols * pW + (cols - 1) * gapX;
    const startX = (A4_WIDTH_PT - totalW) / 2;
    const startY = 2.5 * CM_TO_PT;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        boxes.push({
          side: 'front',
          x: startX + c * (pW + gapX),
          y: startY + r * (pH + gapY),
          w: pW,
          h: pH,
          fit: 'cover'
        });
      }
    }
    return boxes;
  }

  // ID Cards: Aadhaar, PAN, Driving Licence, Voter ID
  // Horizontal side-by-side (Front LEFT, Back RIGHT) near top of A4
  const dimCm = CARD_DIMENSIONS_CM[sizeMode] || CARD_DIMENSIONS_CM.actual;
  const cardW = dimCm.w * CM_TO_PT;
  const cardH = dimCm.h * CM_TO_PT;
  const topY = 1.4 * CM_TO_PT;

  if (hasBack) {
    const gapX = 0.3 * CM_TO_PT;
    const totalW = cardW * 2 + gapX;
    const startX = (A4_WIDTH_PT - totalW) / 2;
    boxes.push({ side: 'front', x: startX, y: topY, w: cardW, h: cardH, fit: 'fill' });
    boxes.push({ side: 'back', x: startX + cardW + gapX, y: topY, w: cardW, h: cardH, fit: 'fill' });
  } else {
    const x = (A4_WIDTH_PT - cardW) / 2;
    boxes.push({ side: 'front', x, y: topY, w: cardW, h: cardH, fit: 'fill' });
  }

  return boxes;
}

function drawFitted(ctx, imgCanvas, box) {
  const iw = imgCanvas.width;
  const ih = imgCanvas.height;

  if (box.fit === 'contain') {
    const scale = Math.min(box.w / iw, box.h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = box.x + (box.w - dw) / 2;
    const dy = box.y + (box.h - dh) / 2;
    ctx.drawImage(imgCanvas, dx, dy, dw, dh);
    return { x: dx, y: dy, w: dw, h: dh };
  }

  if (box.fit === 'cover') {
    const scale = Math.max(box.w / iw, box.h / ih);
    const sw = box.w / scale;
    const sh = box.h / scale;
    const sx = (iw - sw) / 2;
    const sy = (ih - sh) / 2;
    ctx.drawImage(imgCanvas, sx, sy, sw, sh, box.x, box.y, box.w, box.h);
    return { x: box.x, y: box.y, w: box.w, h: box.h };
  }

  ctx.drawImage(imgCanvas, box.x, box.y, box.w, box.h);
  return { x: box.x, y: box.y, w: box.w, h: box.h };
}

/**
 * Renders the visual A4 preview onto a canvas (supports custom width for high-DPI printing).
 */
export function renderA4Preview(previewCanvas, sides, options, targetWidth = 630) {
  const previewW = Math.max(300, Math.round(Number(targetWidth) || 630));
  const previewH = Math.round(previewW * (29.7 / 21.0));
  const lineScale = previewW / 630;
  previewCanvas.width = previewW;
  previewCanvas.height = previewH;

  const ctx = previewCanvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, previewW, previewH);

  const ptScale = previewW / A4_WIDTH_PT;
  const boxes = computeA4Layout({
    docType: options.docType,
    sizeMode: options.sizeMode,
    photoLayout: options.photoLayout,
    hasBack: Boolean(sides.back)
  });

  ctx.save();
  if (options.colorMode === 'bw') {
    ctx.filter = 'grayscale(100%) contrast(1.05)';
  }

  for (const box of boxes) {
    const imgCanvas = sides[box.side];
    if (!imgCanvas) continue;
    const scaled = {
      x: box.x * ptScale,
      y: box.y * ptScale,
      w: box.w * ptScale,
      h: box.h * ptScale,
      fit: box.fit
    };
    const placed = drawFitted(ctx, imgCanvas, scaled);

    // Crisp border around each card
    if (options.docType !== 'single_page') {
      ctx.save();
      ctx.filter = 'none';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1.2, 1.2 * lineScale);
      ctx.strokeRect(placed.x, placed.y, placed.w, placed.h);
      ctx.restore();
    }
  }

  // Center single dashed fold-cut line between Front (left) and Back (right)
  if (boxes.length === 2 && options.docType !== 'single_page' && options.docType !== 'photo') {
    const b0 = boxes[0];
    const b1 = boxes[1];
    const midX = ((b0.x + b0.w + b1.x) / 2) * ptScale;
    const yTop = b0.y * ptScale;
    const yBot = (b0.y + b0.h) * ptScale;
    ctx.save();
    ctx.filter = 'none';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = Math.max(1, 1 * lineScale);
    ctx.setLineDash([4 * lineScale, 3 * lineScale]);
    ctx.beginPath();
    ctx.moveTo(midX, yTop);
    ctx.lineTo(midX, yBot);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function canvasToJpegBytes(canvas, grayscale = false, quality = 0.92) {
  return new Promise((resolve, reject) => {
    let target = canvas;
    if (grayscale) {
      target = document.createElement('canvas');
      target.width = canvas.width;
      target.height = canvas.height;
      const gCtx = target.getContext('2d');
      gCtx.filter = 'grayscale(100%) contrast(1.05)';
      gCtx.drawImage(canvas, 0, 0);
    }
    target.toBlob(async (blob) => {
      if (!blob) return reject(new Error('Failed to encode image'));
      const buf = await blob.arrayBuffer();
      resolve(new Uint8Array(buf));
    }, 'image/jpeg', quality);
  });
}

/**
 * Generates an exact white-background A4 PDF Blob using pdf-lib.
 */
export async function buildA4PdfBlob(sides, options) {
  if (!window.PDFLib) {
    throw new Error('PDF library is still loading. Please try again in a second.');
  }

  const { PDFDocument, rgb } = window.PDFLib;
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);

  // White background rectangle
  page.drawRectangle({
    x: 0,
    y: 0,
    width: A4_WIDTH_PT,
    height: A4_HEIGHT_PT,
    color: rgb(1, 1, 1)
  });

  const isBw = options.colorMode === 'bw';
  const embedded = {};
  if (sides.front) {
    embedded.front = await pdfDoc.embedJpg(await canvasToJpegBytes(sides.front, isBw));
  }
  if (sides.back) {
    embedded.back = await pdfDoc.embedJpg(await canvasToJpegBytes(sides.back, isBw));
  }

  const boxes = computeA4Layout({
    docType: options.docType,
    sizeMode: options.sizeMode,
    photoLayout: options.photoLayout,
    hasBack: Boolean(sides.back)
  });

  for (const box of boxes) {
    const img = embedded[box.side];
    if (!img) continue;

    let drawW = box.w;
    let drawH = box.h;
    let drawX = box.x;
    let topY = box.y;

    if (box.fit === 'contain') {
      const scale = Math.min(box.w / img.width, box.h / img.height);
      drawW = img.width * scale;
      drawH = img.height * scale;
      drawX = box.x + (box.w - drawW) / 2;
      topY = box.y + (box.h - drawH) / 2;
    }

    // pdf-lib origin is bottom-left
    const pdfY = A4_HEIGHT_PT - topY - drawH;

    page.drawImage(img, {
      x: drawX,
      y: pdfY,
      width: drawW,
      height: drawH
    });
  }

  const pdfBytes = await pdfDoc.save();
  return new Blob([pdfBytes], { type: 'application/pdf' });
}
