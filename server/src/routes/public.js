import express from 'express';
import { renderDocument } from '../views/layout.js';
import { renderHomePage } from '../views/homeView.js';
import { renderCategoryOrSearchPage } from '../views/categoryView.js';
import { renderPostDetailPage } from '../views/postView.js';
import { renderNotFoundPage } from '../views/notFoundView.js';
import { renderAgeCalculatorPage } from '../views/ageCalculatorView.js';
import { renderPostSyllabusPage } from '../views/syllabusView.js';

function xmlEscape(val) {
  return String(val ?? '').replace(/[<>&'"]/g, (ch) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    "'": '&apos;',
    '"': '&quot;'
  }[ch]));
}

export function createPublicRoutes({ db, config }) {
  const router = express.Router();

  const buildNavData = () => {
    const siteSettings = db.getSiteSettings();
    if (config.adsenseClientId && !siteSettings.adsenseClientId) {
      siteSettings.adsenseClientId = config.adsenseClientId;
    }
    if (config.adsenseSlotId && !siteSettings.adsenseSlotId) {
      siteSettings.adsenseSlotId = config.adsenseSlotId;
    }
    const allCats = db.listCategories({ includeCounts: true });
    const navCategories = allCats.filter((c) => c.show_in_nav === 1);
    return { siteSettings, allCats, navCategories };
  };

  // ads.txt for Google AdSense publisher verification
  router.get('/ads.txt', (req, res) => {
    res.type('text/plain; charset=utf-8');
    const clientId = String(config.adsenseClientId || '').trim();
    if (/^ca-pub-\d{10,}$/.test(clientId)) {
      const pubId = clientId.replace(/^ca-/, '');
      return res.send(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`);
    }
    return res.send('# Configure ADSENSE_CLIENT_ID=ca-pub-XXXXXXXX in environment variables\n');
  });

  // JSON live-search API for homepage autocomplete
  router.get('/api/public/search', (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 80);
    if (!q || q.length < 2) {
      return res.json({ results: [] });
    }
    const { posts } = db.listPublicPosts({ q, limit: 8, offset: 0 });
    return res.json({
      results: posts.map((p) => ({
        title: p.title,
        slug: p.slug,
        category_name: p.category_name,
        category_slug: p.category_slug,
        publish_date: p.publish_date
      }))
    });
  });

  // robots.txt (strictly disallows secret admin path & APIs)
  router.get('/robots.txt', (req, res) => {
    res.type('text/plain; charset=utf-8');
    const lines = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      `Disallow: ${config.adminPath}`,
      `Disallow: ${config.adminApiPath}`,
      'Disallow: /api/',
      '',
      `Sitemap: ${config.publicUrl}/sitemap.xml`
    ];
    res.send(lines.join('\n'));
  });

  // Dynamic XML Sitemap (only public published content + categories + /print)
  router.get('/sitemap.xml', (req, res) => {
    const { categories, posts } = db.listPublishedSitemapEntries();
    const urls = [
      { loc: `${config.publicUrl}/`, changefreq: 'daily', priority: '1.0' },
      { loc: `${config.publicUrl}/print`, changefreq: 'weekly', priority: '0.9' },
      { loc: `${config.publicUrl}/age-calculator`, changefreq: 'monthly', priority: '0.8' },
      ...categories.map((c) => ({
        loc: `${config.publicUrl}/category/${encodeURIComponent(c.slug)}`,
        lastmod: c.updated_at,
        changefreq: 'daily',
        priority: '0.8'
      })),
      ...posts.map((p) => ({
        loc: `${config.publicUrl}/post/${encodeURIComponent(p.slug)}`,
        lastmod: p.updated_at || p.publish_date,
        changefreq: 'weekly',
        priority: '0.7'
      }))
    ];

    res.type('application/xml; charset=utf-8');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url>
    <loc>${xmlEscape(u.loc)}</loc>
    ${u.lastmod ? `<lastmod>${xmlEscape(String(u.lastmod).slice(0, 10))}</lastmod>` : ''}
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>`);
  });

  // Homepage
  router.get('/', (req, res) => {
    const { siteSettings, allCats, navCategories } = buildNavData();
    const categoryFeeds = db.getHomeCategoryFeeds(12);
    const bodyHtml = renderHomePage({
      siteSettings,
      categoryFeeds,
      tilesCategories: allCats
    });

    const logoUrl = `${config.publicUrl}/web/assets/logo.png`;
    const html = renderDocument({
      title: 'Sonu Net Point Kinjer Arwal (sonunetpoint) — Sarkari Update, Job Vacancy, JEE, Admission & Online Print',
      description: `${siteSettings.cafeName} (sonunetpoint, sonunetpointkinger), Kinjer / Kinger, Arwal, Bihar — Sarkari update, job information, latest vacancy, JEE exam & college admission information, admit card, result, online cyber cafe work & instant QR print.`,
      keywords: `sonunetpoint, sonu net point, sonu net point kinjer, sonu net point kinger arwal, sonunetpointkinger arwal, ${siteSettings.contactAddress}, cyber cafe kinjer arwal, sarkari update, job information, vacancy, jee exam information, admission form, admit card, result, online print`,
      canonicalUrl: `${config.publicUrl}/`,
      defaultOgImage: logoUrl,
      googleSiteVerification: config.googleSiteVerification,
      schemaJsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: siteSettings.cafeName,
          alternateName: [
            'sonunetpoint',
            'SonuNetPoint',
            'sonunetpointkinger',
            'Sonu Net Point Kinjer Arwal',
            'Sonu Net Point Kinger Arwal',
            'sonunetpointkinger arwal'
          ],
          url: `${config.publicUrl}/`,
          potentialAction: {
            '@type': 'SearchAction',
            target: `${config.publicUrl}/search?q={search_term_string}`,
            'query-input': 'required name=search_term_string'
          }
        },
        {
          '@context': 'https://schema.org',
          '@type': 'LocalBusiness',
          name: siteSettings.cafeName,
          alternateName: ['sonunetpoint', 'sonunetpointkinger', 'Sonu Net Point Kinger Arwal'],
          description: 'Cyber cafe in Kinjer (Kinger), Arwal, Bihar for Sarkari Update, Job Information, Vacancy, JEE & Entrance Exam Information, Admission Online Form, Admit Card, Result, and Self-Service Document Print.',
          url: `${config.publicUrl}/`,
          image: logoUrl,
          telephone: siteSettings.contactPhone ? `+91${String(siteSettings.contactPhone).replace(/\D/g, '').slice(-10)}` : undefined,
          email: siteSettings.contactEmail || undefined,
          priceRange: '₹10 - ₹120',
          areaServed: ['Kinjer', 'Kinger', 'Arwal', 'Bihar'],
          knowsAbout: [
            'Sarkari Update',
            'Job Information',
            'Government Vacancy',
            'JEE Exam Information',
            'College Admission Form',
            'Admit Card',
            'Exam Result',
            'Cyber Cafe Services',
            'Document Print'
          ],
          address: {
            '@type': 'PostalAddress',
            streetAddress: 'Kinjer (Kinger)',
            addressLocality: 'Arwal',
            addressRegion: 'Bihar',
            addressCountry: 'IN'
          },
          geo: {
            '@type': 'GeoCoordinates',
            latitude: 25.2173215,
            longitude: 84.8373856
          },
          sameAs: [
            'https://www.youtube.com/channel/UC6dlHHOX3yoROZIhzdH6uVA',
            'https://www.facebook.com/profile.php?id=61596862773651'
          ]
        },
        {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: 'Mobile se self-service printout kaise nikaalein?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Print Service button par click karein, document scan ya upload karein, layout dekh kar UPI se payment karein. Counter printer par printout apne aap nikal jayega.'
              }
            },
            {
              '@type': 'Question',
              name: 'Kya print hone ke baad mera document save rehta hai?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Nahi. Print complete hote hi PDF aur uploaded photos server aur local PC se permanently delete ho jati hain.'
              }
            },
            {
              '@type': 'Question',
              name: 'Sonu Net Point Kinjer (Kinger), Arwal par kaun-kaun si cyber cafe services milti hain?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Yahan Sarkari Update, Job Information, Vacancy forms, JEE aur entrance exam information, College Admission online forms, Admit Card, Result, PAN/Aadhaar print aur instant QR printout milta hai.'
              }
            }
          ]
        }
      ],
      siteSettings,
      navCategories,
      footerCategories: allCats,
      activePath: '/',
      showAds: true,
      bodyHtml
    });
    res.type('text/html; charset=utf-8').send(html);
  });

  // Dedicated Age Calculator Page
  router.get('/age-calculator', (req, res) => {
    const { siteSettings, allCats, navCategories } = buildNavData();
    const rawAsOn = String(req.query.asOn || '').trim();
    let initialAsOn = '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawAsOn)) {
      initialAsOn = rawAsOn;
    } else if (/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.test(rawAsOn)) {
      const m = rawAsOn.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
      initialAsOn = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    const initialMinAge = String(req.query.min || '').replace(/\D/g, '').slice(0, 3);
    const initialMaxAge = String(req.query.max || '').replace(/\D/g, '').slice(0, 3);

    const bodyHtml = renderAgeCalculatorPage({
      siteSettings,
      initialAsOn,
      initialMinAge,
      initialMaxAge
    });

    const html = renderDocument({
      title: 'Age Calculator — Sarkari Form Age Limit Check',
      description: `Free online Age Calculator by ${siteSettings.cafeName}. Check exact age in years, months, days and Sarkari job / admission form age eligibility.`,
      keywords: 'age calculator, sarkari form age calculator, dob calculator, sonu net point age calculator',
      canonicalUrl: `${config.publicUrl}/age-calculator`,
      googleSiteVerification: config.googleSiteVerification,
      siteSettings,
      navCategories,
      footerCategories: allCats,
      activePath: '/age-calculator',
      showAds: true,
      bodyHtml,
      extraFooterScripts: '<script defer src="/web/assets/age-calculator.js"></script>'
    });
    res.type('text/html; charset=utf-8').send(html);
  });

  // Category Archive Page
  router.get('/category/:slug', (req, res) => {
    const { siteSettings, allCats, navCategories } = buildNavData();
    const category = db.getCategoryBySlug(req.params.slug);
    if (!category) {
      return res.status(404).type('text/html; charset=utf-8').send(renderDocument({
        title: '404 Not Found',
        siteSettings,
        navCategories,
        footerCategories: allCats,
        activePath: req.path,
        showAds: false,
        bodyHtml: renderNotFoundPage({ siteSettings, pathLabel: req.path })
      }));
    }

    const perPage = 15;
    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const offset = (page - 1) * perPage;
    const { total, posts } = db.listPublicPosts({ categoryId: category.id, limit: perPage, offset });
    const recentPosts = db.listRecentPublishedPosts(8);

    const canonicalUrl = page > 1
      ? `${config.publicUrl}/category/${encodeURIComponent(category.slug)}?page=${page}`
      : `${config.publicUrl}/category/${encodeURIComponent(category.slug)}`;

    const html = renderDocument({
      title: category.name,
      description: category.description || `Latest ${category.name} updates at ${siteSettings.cafeName}`,
      canonicalUrl,
      schemaJsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${config.publicUrl}/` },
            { '@type': 'ListItem', position: 2, name: category.name, item: canonicalUrl }
          ]
        }
      ],
      siteSettings,
      navCategories,
      footerCategories: allCats,
      activePath: `/category/${category.slug}`,
      showAds: true,
      bodyHtml: renderCategoryOrSearchPage({
        siteSettings,
        category,
        posts,
        total,
        page,
        perPage,
        recentPosts
      })
    });
    return res.type('text/html; charset=utf-8').send(html);
  });

  // Search Page
  router.get('/search', (req, res) => {
    const { siteSettings, allCats, navCategories } = buildNavData();
    const q = String(req.query.q || '').trim().slice(0, 80);
    const perPage = 15;
    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const offset = (page - 1) * perPage;
    const { total, posts } = db.listPublicPosts({ q, limit: perPage, offset });
    const recentPosts = db.listRecentPublishedPosts(8);

    const html = renderDocument({
      title: q ? `Search: ${q}` : 'All Updates',
      description: q ? `Search results for ${q} at ${siteSettings.cafeName}` : `Browse all latest updates at ${siteSettings.cafeName}`,
      canonicalUrl: `${config.publicUrl}/search`,
      siteSettings,
      navCategories,
      footerCategories: allCats,
      activePath: '/search',
      showAds: true,
      bodyHtml: renderCategoryOrSearchPage({
        siteSettings,
        category: null,
        searchQuery: q,
        posts,
        total,
        page,
        perPage,
        recentPosts
      })
    });
    return res.type('text/html; charset=utf-8').send(html);
  });

  // Post Syllabus Detail Page (separate page for clean UX & AdSense pageviews)
  router.get('/post/:slug/syllabus', (req, res) => {
    const { siteSettings, allCats, navCategories } = buildNavData();
    const post = db.getPublishedPostBySlug(req.params.slug);
    if (!post || !String(post.jobMeta?.syllabus || '').trim()) {
      return res.status(404).type('text/html; charset=utf-8').send(renderDocument({
        title: 'Syllabus Not Found',
        siteSettings,
        navCategories,
        footerCategories: allCats,
        activePath: req.path,
        showAds: false,
        bodyHtml: renderNotFoundPage({ siteSettings, pathLabel: req.path })
      }));
    }

    const recentPosts = db.listRecentPublishedPosts(8, post.id);
    const canonicalUrl = `${config.publicUrl}/post/${encodeURIComponent(post.slug)}/syllabus`;
    const html = renderDocument({
      title: `${post.title} — Syllabus & Exam Pattern`,
      description: `Complete Syllabus and Exam Pattern for ${post.title} at ${siteSettings.cafeName}.`,
      canonicalUrl,
      googleSiteVerification: config.googleSiteVerification,
      siteSettings,
      navCategories,
      footerCategories: allCats,
      activePath: `/post/${post.slug}/syllabus`,
      showAds: true,
      bodyHtml: renderPostSyllabusPage({ siteSettings, post, recentPosts })
    });
    return res.type('text/html; charset=utf-8').send(html);
  });

  // Post Detail Page
  router.get('/post/:slug', (req, res) => {
    const { siteSettings, allCats, navCategories } = buildNavData();
    const post = db.getPublishedPostBySlug(req.params.slug);
    if (!post) {
      return res.status(404).type('text/html; charset=utf-8').send(renderDocument({
        title: 'Post Not Found',
        siteSettings,
        navCategories,
        footerCategories: allCats,
        activePath: req.path,
        showAds: false,
        bodyHtml: renderNotFoundPage({ siteSettings, pathLabel: req.path })
      }));
    }

    db.incrementPostViews(post.id);
    const recentPosts = db.listRecentPublishedPosts(8, post.id);
    const canonicalUrl = `${config.publicUrl}/post/${encodeURIComponent(post.slug)}`;
    const ogImage = post.featured_image
      ? (post.featured_image.startsWith('http') ? post.featured_image : `${config.publicUrl}${post.featured_image}`)
      : '';

    const schemas = [
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${config.publicUrl}/` },
          { '@type': 'ListItem', position: 2, name: post.category_name, item: `${config.publicUrl}/category/${encodeURIComponent(post.category_slug)}` },
          { '@type': 'ListItem', position: 3, name: post.title, item: canonicalUrl }
        ]
      }
    ];

    if (post.schema_type === 'JobPosting' || post.category_slug === 'jobs') {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'JobPosting',
        title: post.title,
        description: post.short_description || post.title,
        datePosted: (post.publish_date || post.created_at || '').slice(0, 10),
        ...(post.last_date ? { validThrough: post.last_date } : {}),
        employmentType: 'FULL_TIME',
        hiringOrganization: {
          '@type': 'Organization',
          name: post.jobMeta?.organization || siteSettings.cafeName
        },
        jobLocation: {
          '@type': 'Place',
          address: {
            '@type': 'PostalAddress',
            addressLocality: post.jobMeta?.location || siteSettings.contactAddress,
            addressCountry: 'IN'
          }
        }
      });
    } else {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: post.title,
        description: post.short_description || post.title,
        datePublished: post.publish_date || post.created_at,
        dateModified: post.updated_at,
        ...(ogImage ? { image: [ogImage] } : {}),
        publisher: {
          '@type': 'Organization',
          name: siteSettings.cafeName
        }
      });
    }

    const html = renderDocument({
      title: post.title,
      description: post.short_description || `${post.title} — ${siteSettings.cafeName}`,
      canonicalUrl,
      ogType: 'article',
      ogImage,
      schemaJsonLd: schemas,
      siteSettings,
      navCategories,
      footerCategories: allCats,
      activePath: `/category/${post.category_slug}`,
      showAds: true,
      bodyHtml: renderPostDetailPage({ siteSettings, post, recentPosts })
    });
    return res.type('text/html; charset=utf-8').send(html);
  });

  return { router, buildNavData };
}
