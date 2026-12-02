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
export const VALID_PHOTO_LAYOUTS = new Set(['4r_6', '4r_12', '4r_full', 'full_a4']);

const DEFAULT_PHOTO_PRICES_PAISE = Object.freeze({
  '4r_6': 3000,
  '4r_12': 5000,
  '4r_full': 5000,
  'full_a4': 12000
});

export const MAX_COPIES = 50;

export function calculateOrderAmountPaise({
  docType = '',
  photoLayout = '4r_6',
  copies,
  pages = 1,
  colorMode,
  bwPricePaise,
  colorPricePaise,
  photoPricesPaise = DEFAULT_PHOTO_PRICES_PAISE
}) {
  const cleanCopies = Number.parseInt(copies, 10);
  const cleanPages = Number.parseInt(pages, 10);
  if (!Number.isInteger(cleanCopies) || cleanCopies < 1 || cleanCopies > MAX_COPIES) {
    throw new Error(`Copies must be between 1 and ${MAX_COPIES}.`);
  }
  if (!Number.isInteger(cleanPages) || cleanPages < 1 || cleanPages > 50) {
    throw new Error('Document pages must be between 1 and 50.');
  }
  if (!VALID_COLOR_MODES.has(colorMode)) {
    throw new Error('Invalid color mode. Must be "bw" or "color".');
  }

  let unitPrice;
  if (docType === 'photo') {
    const cleanLayout = VALID_PHOTO_LAYOUTS.has(photoLayout) ? photoLayout : '4r_6';
    unitPrice = Number(photoPricesPaise?.[cleanLayout] ?? DEFAULT_PHOTO_PRICES_PAISE[cleanLayout]);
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
