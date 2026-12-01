/**
 * Canonical registry of reusable <AdSlot> positions modeled after the reference portal layout.
 * All slots are DISABLED by default and render NOTHING in the DOM until enabled with non-empty code.
 */
export const AD_SLOT_DEFINITIONS = [
  {
    id: 'ad_header_leaderboard',
    label: 'Header Leaderboard (Below Header)',
    pages: 'Home, Category, Post, Search',
    desktopSize: '728x90 / 970x90',
    mobileSize: '320x100'
  },
  {
    id: 'ad_home_mid',
    label: 'Homepage Mid Banner (Below Print Banner)',
    pages: 'Home',
    desktopSize: '728x90 / Fluid',
    mobileSize: '320x100 / 300x250'
  },
  {
    id: 'ad_category_inline',
    label: 'Category & Search In-Feed (After 4th Post)',
    pages: 'Category, Search',
    desktopSize: 'Responsive In-Feed',
    mobileSize: '300x250'
  },
  {
    id: 'ad_post_top',
    label: 'Post Top (Below Title / Featured Image)',
    pages: 'Post Detail',
    desktopSize: '728x90 / 336x280',
    mobileSize: '300x250'
  },
  {
    id: 'ad_post_mid',
    label: 'Post In-Content (Before Important Dates & Links)',
    pages: 'Post Detail',
    desktopSize: '336x280 / 728x90',
    mobileSize: '300x250'
  },
  {
    id: 'ad_post_bottom',
    label: 'Post Bottom (After Important Links Box)',
    pages: 'Post Detail',
    desktopSize: '728x90 / 336x280',
    mobileSize: '300x250'
  },
  {
    id: 'ad_sidebar_top',
    label: 'Right Sidebar Top (320px Column)',
    pages: 'Category, Post Detail',
    desktopSize: '300x250',
    mobileSize: 'Hidden'
  },
  {
    id: 'ad_sidebar_sticky',
    label: 'Right Sidebar Bottom Sticky (320px Column)',
    pages: 'Category, Post Detail',
    desktopSize: '300x600 / 300x250',
    mobileSize: 'Hidden'
  },
  {
    id: 'ad_footer_top',
    label: 'Above Footer Banner (Excluded on /print)',
    pages: 'Home, Category, Post, Search',
    desktopSize: '728x90',
    mobileSize: '320x100'
  },
  {
    id: 'ad_mobile_sticky',
    label: 'Mobile Sticky Bottom Bar (Excluded on /print)',
    pages: 'Home, Category, Post, Search',
    desktopSize: 'Hidden',
    mobileSize: '320x50'
  }
];

export function createDefaultAdSlotsMap() {
  const out = {};
  for (const def of AD_SLOT_DEFINITIONS) {
    out[def.id] = { enabled: false, code: '' };
  }
  return out;
}

export function normalizeAdSlotsMap(raw) {
  const out = createDefaultAdSlotsMap();
  if (!raw || typeof raw !== 'object') return out;
  for (const def of AD_SLOT_DEFINITIONS) {
    const entry = raw[def.id];
    if (entry && typeof entry === 'object') {
      out[def.id] = {
        enabled: Boolean(entry.enabled),
        code: typeof entry.code === 'string' ? entry.code.trim().slice(0, 12000) : ''
      };
    }
  }
  return out;
}
