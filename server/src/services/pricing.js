export const VALID_DOC_TYPES = new Set([
  'aadhaar',
  'pan',
  'dl',
  'voter_id',
  'single_page',
  'photo'
]);

export const VALID_COLOR_MODES = new Set(['bw', 'color']);
export const VALID_SIZE_MODES = new Set(['actual', 'large']);

export function calculateOrderAmountPaise({
  docType = '',
  copies,
  pages = 1,
  colorMode,
  bwPricePaise,
  colorPricePaise,
  photoPricePaise = 6000
}) {
  const cleanCopies = Number.parseInt(copies, 10);
  const cleanPages = Number.parseInt(pages, 10);
  if (!Number.isInteger(cleanCopies) || cleanCopies < 1 || cleanCopies > 5) {
    throw new Error('Copies must be between 1 and 5.');
  }
  if (!Number.isInteger(cleanPages) || cleanPages < 1 || cleanPages > 50) {
    throw new Error('Document pages must be between 1 and 50.');
  }
  if (!VALID_COLOR_MODES.has(colorMode)) {
    throw new Error('Invalid color mode. Must be "bw" or "color".');
  }

  let unitPrice;
  if (docType === 'photo') {
    unitPrice = Number(photoPricePaise) || 6000;
  } else {
    unitPrice = colorMode === 'color' ? Number(colorPricePaise) : Number(bwPricePaise);
  }
  if (!Number.isInteger(unitPrice) || unitPrice < 100) {
    throw new Error('Invalid configured print price.');
  }

  return cleanCopies * cleanPages * unitPrice;
}

export function paiseToRupeesString(paise) {
  return (Number(paise) / 100).toFixed(2);
}
