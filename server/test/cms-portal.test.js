import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { seedAdminFromConfig } from '../src/scripts/seed-admin.js';
import { AD_SLOT_DEFINITIONS } from '../src/services/adSlots.js';
import { runCleanupPass } from '../src/services/cleanup.js';

function makeTinyPngBuffer() {
  // Valid 1x1 PNG header + bytes for magic-byte upload validation
  return Buffer.from(
    '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de' +
    '0000000c49444154789c63f8cf0000000300015e0a2f5b0000000049454e44ae426082',
    'hex'
  );
}

test('Public portal empty-state UI, hidden admin isolation, CMS workflow, XSS sanitization, schema.org JobPosting, and AdSlot toggles', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cms-portal-test-'));
  const config = getConfig({
    NODE_ENV: 'test',
    PUBLIC_URL: 'https://sonunetpoint.example',
    DB_PATH: path.join(tmpRoot, 'test.sqlite'),
    UPLOAD_TMP_DIR: path.join(tmpRoot, 'tmp_uploads'),
    PUBLIC_UPLOADS_DIR: path.join(tmpRoot, 'public_uploads'),
    ADMIN_PATH: '/sn-secret-cms-42',
    ADMIN_USERNAME: 'cmsadmin',
    ADMIN_PASSWORD: 'StrongCmsPassword!2026',
    ADMIN_SESSION_SECRET: 'cms-session-secret-0123456789abcdef',
    PAYMENT_MODE: 'mock'
  });

  const { app, db } = createApp(config);
  await seedAdminFromConfig(db, config);

  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const adminApi = `${baseUrl}${config.adminApiPath}`;

  try {
    // 1. Fresh homepage is data-driven EMPTY ("Abhi koi update nahi"), no fake posts, no ads, no admin links
    const homeRes = await fetch(`${baseUrl}/`);
    assert.equal(homeRes.status, 200);
    const homeHtml = await homeRes.text();
    assert.ok(homeHtml.includes('Sonu Net Point'));
    assert.ok(homeHtml.includes('sonunetpoint'));
    assert.ok(homeHtml.includes('LocalBusiness'));
    assert.ok(homeHtml.includes('FAQPage'));
    assert.ok(homeHtml.includes('index, follow'));
    assert.ok(homeHtml.includes('Abhi koi update nahi'));
    assert.ok(homeHtml.includes('/print'));
    assert.equal(homeHtml.includes(config.adminPath), false, 'Public HTML must NEVER leak secret admin path');
    assert.equal(homeHtml.includes('ad-slot-shell'), false, 'Disabled/empty AdSlots must stay hidden from DOM');
    assert.ok(homeHtml.includes('rel="manifest" href="/manifest.webmanifest"'));
    assert.ok(homeHtml.includes('data-install-app'));

    // 1b. PWA manifest and service worker endpoints
    const manifestRes = await fetch(`${baseUrl}/manifest.webmanifest`);
    assert.equal(manifestRes.status, 200);
    const manifestJson = await manifestRes.json();
    assert.equal(manifestJson.display, 'standalone');
    assert.equal(manifestJson.icons.length, 2);

    const swRes = await fetch(`${baseUrl}/sw.js`);
    assert.equal(swRes.status, 200);
    assert.equal(swRes.headers.get('service-worker-allowed'), '/');

    // 2. /print mounts cleanly inside shared layout without ads and with OpenCV WASM CSP
    const printRes = await fetch(`${baseUrl}/print`);
    assert.equal(printRes.status, 200);
    const printCsp = printRes.headers.get('content-security-policy') || '';
    assert.match(printCsp, /wasm-unsafe-eval/);
    const printHtml = await printRes.text();
    assert.ok(printHtml.includes('/print/app.js'));
    assert.ok(printHtml.includes('/print/vendor/opencv.js'));
    assert.ok(printHtml.includes('Kaunsa Document Print Karna Hai?'));

    // 3. Login to hidden admin API
    const loginRes = await fetch(`${adminApi}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: config.adminUsername, password: config.adminPassword })
    });
    assert.equal(loginRes.status, 200);
    const { csrfToken } = await loginRes.json();
    const cookieHeader = loginRes.headers.get('set-cookie').split(';')[0];
    const headers = {
      'Content-Type': 'application/json',
      Cookie: cookieHeader,
      'X-CSRF-Token': csrfToken
    };

    // 4. Image upload rejects spoofed non-image and accepts valid PNG
    const badForm = new FormData();
    badForm.append('image', new Blob(['<script>alert(1)</script>'], { type: 'image/png' }), 'evil.png');
    const badUpload = await fetch(`${adminApi}/uploads/image`, {
      method: 'POST',
      headers: { Cookie: cookieHeader, 'X-CSRF-Token': csrfToken },
      body: badForm
    });
    assert.equal(badUpload.status, 400);

    const goodForm = new FormData();
    goodForm.append('image', new Blob([makeTinyPngBuffer()], { type: 'image/png' }), 'thumb.png');
    const goodUpload = await fetch(`${adminApi}/uploads/image`, {
      method: 'POST',
      headers: { Cookie: cookieHeader, 'X-CSRF-Token': csrfToken },
      body: goodForm
    });
    assert.equal(goodUpload.status, 201);
    const uploaded = await goodUpload.json();
    assert.ok(uploaded.url.startsWith('/uploads/'));

    // Fetch uploaded asset to ensure static /uploads works
    const uploadedAsset = await fetch(`${baseUrl}${uploaded.url}`);
    assert.equal(uploadedAsset.status, 200);

    // 5. Find 'Jobs' category and create a published post with XSS attempt + Important Dates & Links
    const catsData = await (await fetch(`${adminApi}/categories`, { headers: { Cookie: cookieHeader } })).json();
    const jobsCat = catsData.categories.find((c) => c.slug === 'jobs');
    assert.ok(jobsCat);

    const createPostRes = await fetch(`${adminApi}/posts`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: 'Bihar Police Constable Vacancy 2026',
        categoryId: jobsCat.id,
        shortDescription: 'Apply online for Bihar Police Constable posts.',
        richContent: '<h2>Vacancy Info</h2><p onclick="evil()">Details</p><script>alert(99)</script><a href="javascript:alert(1)">BadLink</a><p>Clean paragraph</p>',
        importantDates: [
          { label: 'Application Begin', value: '10 Jan 2026', highlight: false },
          { label: 'Last Date', value: '15 Feb 2026', highlight: true }
        ],
        links: [
          { label: 'Apply Online', url: 'https://csbc.bihar.gov.in', badge: 'Apply Now' },
          { label: 'Dangerous JS Link', url: 'javascript:alert(1)', badge: 'Blocked' }
        ],
        featuredImage: uploaded.url,
        lastDate: '2026-02-15',
        status: 'published',
        schemaType: 'JobPosting',
        jobMeta: { organization: 'CSBC Bihar', location: 'Arwal, Bihar', vacancies: '21391' }
      })
    });
    assert.equal(createPostRes.status, 201);
    const { post } = await createPostRes.json();
    assert.equal(post.slug, 'bihar-police-constable-vacancy-2026');
    assert.equal(post.rich_content.includes('<script>'), false);
    assert.equal(post.rich_content.includes('onclick'), false);
    assert.equal(post.rich_content.includes('javascript:'), false);
    assert.equal(post.links.length, 1, 'javascript: link must be stripped by sanitizer');

    // Create a draft post that must stay invisible publicly
    const draftRes = await fetch(`${adminApi}/posts`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: 'Secret Unfinished Draft Post',
        categoryId: jobsCat.id,
        status: 'draft'
      })
    });
    assert.equal(draftRes.status, 201);
    const draftPost = (await draftRes.json()).post;

    // 6. Verify public pages reflect published post + JobPosting schema + live search + sitemap (excluding drafts)
    const homeAfterHtml = await (await fetch(`${baseUrl}/`)).text();
    assert.ok(homeAfterHtml.includes('Bihar Police Constable Vacancy 2026'));
    assert.equal(homeAfterHtml.includes('Secret Unfinished Draft Post'), false);

    const catHtml = await (await fetch(`${baseUrl}/category/jobs`)).text();
    assert.ok(catHtml.includes('Bihar Police Constable Vacancy 2026'));

    const searchApi = await (await fetch(`${baseUrl}/api/public/search?q=Constable`)).json();
    assert.equal(searchApi.results.length, 1);
    assert.equal(searchApi.results[0].slug, post.slug);

    const postRes = await fetch(`${baseUrl}/post/${post.slug}`);
    assert.equal(postRes.status, 200);
    const postHtml = await postRes.text();
    assert.ok(postHtml.includes('"@type":"JobPosting"'));
    assert.ok(postHtml.includes('2026-02-15'));
    assert.ok(postHtml.includes('https://csbc.bihar.gov.in'));

    const draftFetch = await fetch(`${baseUrl}/post/${draftPost.slug}`);
    assert.equal(draftFetch.status, 404);

    const sitemapXml = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
    assert.ok(sitemapXml.includes(`/post/${post.slug}`));
    assert.equal(sitemapXml.includes(draftPost.slug), false);
    assert.equal(sitemapXml.includes(config.adminPath), false);

    // 7. Enable an AdSlot in Settings -> renders on public pages, NEVER on /print
    const adSlotsPatch = {};
    for (const def of AD_SLOT_DEFINITIONS) {
      adSlotsPatch[def.id] = { enabled: false, code: '' };
    }
    adSlotsPatch.ad_header_leaderboard = {
      enabled: true,
      code: '<div class="custom-sponsor-banner">Local Sponsor Banner</div>'
    };

    const settingsUpdate = await fetch(`${adminApi}/settings`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        contactPhone: '+91 9999900000',
        adSlots: adSlotsPatch
      })
    });
    assert.equal(settingsUpdate.status, 200);

    const homeWithAd = await (await fetch(`${baseUrl}/`)).text();
    assert.ok(homeWithAd.includes('Local Sponsor Banner'));
    assert.ok(homeWithAd.includes('+91 9999900000'));
    assert.ok(homeWithAd.includes('Connect, Follow &amp; Subscribe'));
    assert.ok(homeWithAd.includes('Subscribe YouTube'));

    const printWithAd = await (await fetch(`${baseUrl}/print`)).text();
    assert.equal(printWithAd.includes('Local Sponsor Banner'), false, '/print must stay ad-free for privacy & UPI UX');
    assert.ok(printWithAd.includes('Connect, Follow &amp; Subscribe'));

    // 7b. /ads.txt endpoint
    const adsTxtRes = await fetch(`${baseUrl}/ads.txt`);
    assert.equal(adsTxtRes.status, 200);
    assert.match(adsTxtRes.headers.get('content-type') || '', /text\/plain/i);
    assert.equal((await adsTxtRes.text()).trim(), 'google.com, pub-2234752745300360, DIRECT, f08c47fec0942fa0');

    // 8. Optional autoDeleteDate removes expired posts while keeping posts without autoDeleteDate
    const expiringPost = db.createPost({
      title: 'Expiring Test Form 2026',
      categoryId: jobsCat.id,
      status: 'published',
      autoDeleteDate: '2026-12-01'
    });
    const permanentPost = db.createPost({
      title: 'Permanent Test Form 2026',
      categoryId: jobsCat.id,
      status: 'published',
      autoDeleteDate: null
    });
    const cleanupRes = await runCleanupPass(db, { deleteFile: async () => {} }, config, Date.parse('2026-12-04T10:00:00Z'));
    assert.equal(cleanupRes.postsDeleted, 1);
    assert.equal(db.getPostById(expiringPost.id), null);
    assert.ok(db.getPostById(permanentPost.id));

    // 8b. Post with extended Quick Overview dates, Age Limit, Documents Required, Syllabus + /age-calculator page
    const richMetaPost = db.createPost({
      title: 'RRB CBT Exam 2026 Full Details',
      categoryId: jobsCat.id,
      status: 'published',
      lastDate: '2026-12-25',
      jobMeta: {
        organization: 'RRB',
        startDate: '2026-12-05',
        paymentLastDate: '2026-12-26',
        correctionDate: '28/12/2026',
        admitCardDate: '15/01/2027',
        resultDate: 'Notified Soon',
        ageAsOn: '2026-07-01',
        minAge: '21 Years',
        maxAge: '28 Years',
        ageNote: 'For Age Relaxation See Notification.',
        documentsRequired: '1. Recent Color Photo\n2. Signature Scan',
        syllabus: 'CBT 100 Questions 100 Marks\nGeneral Awareness 25 Qs'
      }
    });
    const richPostHtml = await (await fetch(`${baseUrl}/post/${richMetaPost.slug}`)).text();
    assert.ok(richPostHtml.includes('Form Start Date'));
    assert.ok(richPostHtml.includes('05/12/2026'));
    assert.ok(richPostHtml.includes('Payment Last Date'));
    assert.ok(richPostHtml.includes('Admit Card Release Date'));
    assert.ok(richPostHtml.includes('Result Date'));
    assert.ok(richPostHtml.includes('Age Limit &amp; Eligibility'));
    assert.ok(richPostHtml.includes('/age-calculator?asOn=2026-07-01&amp;min=21&amp;max=28'));
    assert.ok(richPostHtml.includes('Documents Required'));
    assert.ok(richPostHtml.includes('Recent Color Photo'));
    assert.ok(richPostHtml.includes('Syllabus &amp; Exam Pattern'));
    assert.ok(richPostHtml.includes(`/post/${richMetaPost.slug}/syllabus`));
    assert.equal(richPostHtml.includes('CBT 100 Questions 100 Marks'), false, 'Syllabus details should live on separate /syllabus page');

    const syllabusRes = await fetch(`${baseUrl}/post/${richMetaPost.slug}/syllabus`);
    assert.equal(syllabusRes.status, 200);
    const syllabusHtml = await syllabusRes.text();
    assert.ok(syllabusHtml.includes('CBT 100 Questions 100 Marks'));
    assert.ok(syllabusHtml.includes(`/post/${richMetaPost.slug}`));

    const ageCalcRes = await fetch(`${baseUrl}/age-calculator?asOn=2026-07-01&min=21&max=28`);
    assert.equal(ageCalcRes.status, 200);
    const ageCalcHtml = await ageCalcRes.text();
    assert.ok(ageCalcHtml.includes('/web/assets/age-calculator.js'));
    assert.ok(ageCalcHtml.includes('value="2026-07-01"'));
    assert.ok(ageCalcHtml.includes('value="21"'));
    assert.ok(ageCalcHtml.includes('value="28"'));

    // 9. Non-empty category cannot be deleted
    const delNonEmptyCat = await fetch(`${adminApi}/categories/${jobsCat.id}`, {
      method: 'DELETE',
      headers
    });
    assert.equal(delNonEmptyCat.status, 409);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('AdSense Auto Ads head script, responsive display ad slots, and ads.txt activate when ADSENSE_CLIENT_ID and ADSENSE_SLOT_ID are set', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'adsense-test-'));
  const config = getConfig({
    NODE_ENV: 'test',
    PUBLIC_URL: 'https://sonunetpoint.example',
    DB_PATH: path.join(tmpRoot, 'test.sqlite'),
    UPLOAD_TMP_DIR: path.join(tmpRoot, 'tmp_uploads'),
    PUBLIC_UPLOADS_DIR: path.join(tmpRoot, 'public_uploads'),
    ADMIN_PATH: '/sn-secret-cms-42',
    ADMIN_USERNAME: 'cmsadmin',
    ADMIN_PASSWORD: 'StrongCmsPassword!2026',
    ADMIN_SESSION_SECRET: 'cms-session-secret-0123456789abcdef',
    PAYMENT_MODE: 'mock',
    ADSENSE_CLIENT_ID: 'ca-pub-1234567890123456',
    ADSENSE_SLOT_ID: '9876543210'
  });

  const { app, db } = createApp(config);
  await seedAdminFromConfig(db, config);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const homeHtml = await (await fetch(`${baseUrl}/`)).text();
    assert.ok(homeHtml.includes('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890123456'));
    assert.ok(homeHtml.includes('data-ad-client="ca-pub-1234567890123456"'));
    assert.ok(homeHtml.includes('data-ad-slot="9876543210"'));
    assert.ok(homeHtml.includes('adsense-display-unit'));

    const printHtml = await (await fetch(`${baseUrl}/print`)).text();
    assert.equal(printHtml.includes('adsbygoogle.js'), false, '/print must stay ad-free even when AdSense env vars are set');

    const adsTxt = await (await fetch(`${baseUrl}/ads.txt`)).text();
    assert.equal(adsTxt.trim(), 'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0');
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
