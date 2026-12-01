import sanitizeHtml from 'sanitize-html';

const ALLOWED_TAGS = [
  'h2', 'h3', 'h4', 'p', 'br', 'hr',
  'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'small', 'sub', 'sup', 'code', 'pre',
  'ul', 'ol', 'li', 'blockquote',
  'a', 'img',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
  'div', 'span'
];

export function sanitizePostHtml(dirtyHtml) {
  if (!dirtyHtml || typeof dirtyHtml !== 'string') return '';
  return sanitizeHtml(dirtyHtml, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
      th: ['colspan', 'rowspan', 'scope'],
      td: ['colspan', 'rowspan'],
      div: ['class'],
      span: ['class'],
      table: ['class'],
      '*': ['id']
    },
    allowedSchemes: ['http', 'https'],
    allowedSchemesByTag: {
      a: ['http', 'https', 'mailto', 'tel'],
      img: ['http', 'https']
    },
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        const href = String(attribs.href || '').trim();
        const isExternal = /^https?:\/\//i.test(href);
        return {
          tagName,
          attribs: {
            ...attribs,
            href: sanitizeSafeUrl(href, '#'),
            ...(isExternal ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {})
          }
        };
      }
    }
  }).trim();
}

export function sanitizeSafeUrl(raw, fallback = '') {
  const val = String(raw || '').trim();
  if (!val) return fallback;
  if (val.startsWith('/') && !val.startsWith('//')) return val;
  try {
    const parsed = new URL(val);
    if (['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol)) {
      return parsed.toString();
    }
  } catch {}
  return fallback;
}

export function normalizeSlug(raw, fallback = 'item') {
  const cleaned = String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
  // Prefer ASCII slug fallback if input was purely non-Latin punctuation
  const ascii = cleaned.replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
  return ascii || `${fallback}-${Date.now().toString(36)}`;
}

export function normalizeImportantDates(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .map((item) => ({
      label: String(item?.label || '').trim().slice(0, 120),
      value: String(item?.value || '').trim().slice(0, 120),
      highlight: Boolean(item?.highlight)
    }))
    .filter((item) => item.label && item.value)
    .slice(0, 30);
}

export function normalizeImportantLinks(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .map((item) => {
      const label = String(item?.label || '').trim().slice(0, 120);
      const url = sanitizeSafeUrl(item?.url, '');
      const badge = String(item?.badge || 'Click Here').trim().slice(0, 40) || 'Click Here';
      return { label, url, badge };
    })
    .filter((item) => item.label && item.url)
    .slice(0, 30);
}
