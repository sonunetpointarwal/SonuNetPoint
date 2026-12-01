import { PDFDocument, rgb } from 'pdf-lib';

const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;

export function detectFileType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8) return null;

  // PDF: %PDF-
  if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46 && buffer[4] === 0x2d) {
    return 'pdf';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }
  return null;
}

/**
 * Validates an uploaded PDF or converts a validated JPEG/PNG into a centered white A4 PDF.
 * Returns { pdfBuffer: Buffer, pageCount: number }.
 */
export async function normalizeUploadToPdf(buffer) {
  const kind = detectFileType(buffer);
  if (!kind) {
    throw new Error('Unsupported file format. Only valid PDF, JPEG, or PNG files are accepted.');
  }

  if (kind === 'pdf') {
    const doc = await PDFDocument.load(buffer, { ignoreEncryption: false });
    const pageCount = doc.getPageCount();
    if (pageCount < 1 || pageCount > 50) {
      throw new Error('PDF must have between 1 and 50 pages.');
    }
    return { pdfBuffer: Buffer.from(buffer), pageCount };
  }

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
  page.drawRectangle({
    x: 0,
    y: 0,
    width: A4_WIDTH_PT,
    height: A4_HEIGHT_PT,
    color: rgb(1, 1, 1)
  });

  const img = kind === 'jpeg'
    ? await pdfDoc.embedJpg(buffer)
    : await pdfDoc.embedPng(buffer);

  const margin = 34; // ~1.2 cm
  const maxW = A4_WIDTH_PT - margin * 2;
  const maxH = A4_HEIGHT_PT - margin * 2;
  const scale = Math.min(maxW / img.width, maxH / img.height);
  const drawW = img.width * scale;
  const drawH = img.height * scale;

  page.drawImage(img, {
    x: (A4_WIDTH_PT - drawW) / 2,
    y: (A4_HEIGHT_PT - drawH) / 2,
    width: drawW,
    height: drawH
  });

  const outBytes = await pdfDoc.save();
  return { pdfBuffer: Buffer.from(outBytes), pageCount: 1 };
}
