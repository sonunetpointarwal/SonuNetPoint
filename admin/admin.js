const API_BASE = document.querySelector('meta[name="sn-admin-api"]')?.content || '/api/sn-panel-x7k2';

const state = {
  csrfToken: '',
  username: '',
  categories: [],
  adSlotDefs: [],
  settings: null,
  activeTab: 'posts',
  htmlSourceMode: false,
  slugManuallyEdited: false,
  confirmResolve: null
};

const el = {
  announcer: document.getElementById('live-announcer'),
  cafeNameHeader: document.getElementById('admin-cafe-name'),
  headerActions: document.getElementById('header-actions'),
  btnLogout: document.getElementById('btn-logout'),
  loginSection: document.getElementById('login-section'),
  loginForm: document.getElementById('login-form'),
  loginHeading: document.getElementById('login-heading'),
  usernameInput: document.getElementById('admin-username'),
  passwordInput: document.getElementById('admin-password'),
  btnTogglePassword: document.getElementById('btn-toggle-password'),
  loginServerError: document.getElementById('login-server-error'),
  dashboardSection: document.getElementById('dashboard-section'),

  statTotalPosts: document.getElementById('stat-total-posts'),
  statDraftPosts: document.getElementById('stat-draft-posts'),
  statPublishedPosts: document.getElementById('stat-published-posts'),
  statTotalViews: document.getElementById('stat-total-views'),

  tabButtons: Array.from(document.querySelectorAll('.tab-pill')),
  tabPanels: {
    posts: document.getElementById('panel-posts'),
    editor: document.getElementById('panel-editor'),
    categories: document.getElementById('panel-categories'),
    print: document.getElementById('panel-print'),
    settings: document.getElementById('panel-settings')
  },

  btnNewPostTop: document.getElementById('btn-new-post-top'),
  btnCreatePostTab: document.getElementById('btn-create-post-tab'),
  postsSearch: document.getElementById('posts-search'),
  postsCatFilter: document.getElementById('posts-cat-filter'),
  postsStatusFilter: document.getElementById('posts-status-filter'),
  btnPostsRefresh: document.getElementById('btn-posts-refresh'),
  postsTbody: document.getElementById('posts-tbody'),

  editorHeading: document.getElementById('editor-heading'),
  btnEditorReset: document.getElementById('btn-editor-reset'),
  postForm: document.getElementById('post-form'),
  postId: document.getElementById('post-id'),
  postTitle: document.getElementById('post-title'),
  postSlug: document.getElementById('post-slug'),
  postCategory: document.getElementById('post-category'),
  postStatus: document.getElementById('post-status'),
  postSchema: document.getElementById('post-schema'),
  postLastDate: document.getElementById('post-last-date'),
  postAutoDeleteDate: document.getElementById('post-auto-delete-date'),
  postShortDesc: document.getElementById('post-short-desc'),
  jobOrg: document.getElementById('job-org'),
  jobVacancies: document.getElementById('job-vacancies'),
  jobQual: document.getElementById('job-qual'),
  jobLoc: document.getElementById('job-loc'),
  jobStartDate: document.getElementById('job-start-date'),
  jobPaymentLastDate: document.getElementById('job-payment-last-date'),
  jobCorrectionDate: document.getElementById('job-correction-date'),
  jobAdmitDate: document.getElementById('job-admit-date'),
  jobResultDate: document.getElementById('job-result-date'),
  jobAgeAsOn: document.getElementById('job-age-as-on'),
  jobMinAge: document.getElementById('job-min-age'),
  jobMaxAge: document.getElementById('job-max-age'),
  jobAgeNote: document.getElementById('job-age-note'),
  jobDocsRequired: document.getElementById('job-docs-required'),
  jobSyllabusUrl: document.getElementById('job-syllabus-url'),
  jobSyllabus: document.getElementById('job-syllabus'),
  postImageUrl: document.getElementById('post-image-url'),
  postImageFile: document.getElementById('post-image-file'),
  btnClearImage: document.getElementById('btn-clear-image'),
  postImagePreviewWrap: document.getElementById('post-image-preview-wrap'),
  postImagePreview: document.getElementById('post-image-preview'),
  btnToggleHtmlMode: document.getElementById('btn-toggle-html-mode'),
  richToolbar: document.getElementById('rich-toolbar'),
  postRichVisual: document.getElementById('post-rich-visual'),
  postRichSource: document.getElementById('post-rich-source'),
  datesRepeater: document.getElementById('dates-repeater'),
  linksRepeater: document.getElementById('links-repeater'),
  btnAddDateRow: document.getElementById('btn-add-date-row'),
  btnAddLinkRow: document.getElementById('btn-add-link-row'),
  postSaveMsg: document.getElementById('post-save-msg'),
  postSaveErr: document.getElementById('post-save-err'),

  catForm: document.getElementById('category-form'),
  btnCatReset: document.getElementById('btn-cat-reset'),
  catId: document.getElementById('cat-id'),
  catName: document.getElementById('cat-name'),
  catSlug: document.getElementById('cat-slug'),
  catSort: document.getElementById('cat-sort'),
  catColor: document.getElementById('cat-color'),
  catIcon: document.getElementById('cat-icon'),
  catDesc: document.getElementById('cat-desc'),
  catNav: document.getElementById('cat-nav'),
  catHome: document.getElementById('cat-home'),
  catSaveMsg: document.getElementById('cat-save-msg'),
  categoriesTbody: document.getElementById('categories-tbody'),

  alertsSection: document.getElementById('alerts-section'),
  alertsList: document.getElementById('alerts-list'),
  statTodayOrders: document.getElementById('stat-today-orders'),
  statTodayEarnings: document.getElementById('stat-today-earnings'),
  statActiveJobs: document.getElementById('stat-active-jobs'),
  statFailedJobs: document.getElementById('stat-failed-jobs'),
  pricesForm: document.getElementById('prices-form'),
  inputCafeName: document.getElementById('input-cafe-name'),
  inputBwPrice: document.getElementById('input-bw-price'),
  inputColorPrice: document.getElementById('input-color-price'),
  priceSaveStatus: document.getElementById('price-save-status'),
  earningsTbody: document.getElementById('earnings-tbody'),
  filterStatus: document.getElementById('filter-status'),
  btnRefresh: document.getElementById('btn-refresh'),
  btnRunCleanup: document.getElementById('btn-run-cleanup'),
  ordersTbody: document.getElementById('orders-tbody'),

  settingsForm: document.getElementById('settings-form'),
  setCafeName: document.getElementById('set-cafe-name'),
  setTagline: document.getElementById('set-tagline'),
  setAddress: document.getElementById('set-address'),
  setPhone: document.getElementById('set-phone'),
  setWhatsapp: document.getElementById('set-whatsapp'),
  setEmail: document.getElementById('set-email'),
  socWa: document.getElementById('soc-wa'),
  socTg: document.getElementById('soc-tg'),
  socYt: document.getElementById('soc-yt'),
  socFb: document.getElementById('soc-fb'),
  socIg: document.getElementById('soc-ig'),
  setAdsHead: document.getElementById('set-ads-head'),
  adSlotsGrid: document.getElementById('ad-slots-grid'),
  settingsSaveMsg: document.getElementById('settings-save-msg'),

  confirmDialog: document.getElementById('confirm-dialog'),
  confirmDialogTitle: document.getElementById('confirm-dialog-title'),
  confirmDialogDesc: document.getElementById('confirm-dialog-desc')
};

function announce(msg) {
  el.announcer.textContent = '';
  setTimeout(() => { el.announcer.textContent = msg; }, 40);
}

async function apiFetch(subpath, opts = {}) {
  const method = (opts.method || 'GET').toUpperCase();
  const headers = new Headers(opts.headers || {});
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && state.csrfToken) {
    headers.set('X-CSRF-Token', state.csrfToken);
  }
  const res = await fetch(`${API_BASE}${subpath}`, { ...opts, headers });
  if (res.status === 401 && subpath !== '/login') {
    setLoggedIn(false);
  }
  return res;
}

function askConfirm(title, desc) {
  el.confirmDialogTitle.textContent = title;
  el.confirmDialogDesc.textContent = desc;
  return new Promise((resolve) => {
    state.confirmResolve = resolve;
    el.confirmDialog.showModal();
  });
}

el.confirmDialog.addEventListener('close', () => {
  const val = el.confirmDialog.returnValue === 'confirm';
  el.confirmDialog.returnValue = '';
  if (state.confirmResolve) {
    state.confirmResolve(val);
    state.confirmResolve = null;
  }
});

function setLoggedIn(authenticated) {
  el.loginSection.hidden = authenticated;
  el.dashboardSection.hidden = !authenticated;
  el.headerActions.hidden = !authenticated;
  if (!authenticated) {
    state.csrfToken = '';
    el.loginHeading.focus();
  }
}

function switchTab(tabName) {
  state.activeTab = tabName;
  el.tabButtons.forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  Object.entries(el.tabPanels).forEach(([k, panel]) => {
    panel.hidden = k !== tabName;
  });
}

el.tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

el.btnTogglePassword.addEventListener('click', () => {
  const hiddenPass = el.passwordInput.type === 'password';
  el.passwordInput.type = hiddenPass ? 'text' : 'password';
  el.btnTogglePassword.setAttribute('aria-pressed', String(hiddenPass));
  el.btnTogglePassword.setAttribute('aria-label', hiddenPass ? 'Hide password' : 'Show password');
  el.btnTogglePassword.textContent = hiddenPass ? 'Hide' : 'Show';
});

el.loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  el.loginServerError.hidden = true;
  if (!el.loginForm.checkValidity()) {
    el.usernameInput.classList.add('user-invalid-fallback');
    el.passwordInput.classList.add('user-invalid-fallback');
    return;
  }

  const res = await apiFetch('/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: el.usernameInput.value.trim(),
      password: el.passwordInput.value
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    el.loginServerError.hidden = false;
    el.loginServerError.textContent = data.error || 'Login failed';
    return;
  }

  state.csrfToken = data.csrfToken || '';
  state.username = data.username || '';
  el.passwordInput.value = '';
  setLoggedIn(true);
  await loadAllDashboardData();
});

el.btnLogout.addEventListener('click', async () => {
  await apiFetch('/logout', { method: 'POST' });
  setLoggedIn(false);
});

// ==================== Load All Dashboard Data ====================
async function loadAllDashboardData() {
  await Promise.all([
    loadOverview(),
    loadCategories(),
    loadPosts(),
    loadPrintDashboard(),
    loadSiteSettings()
  ]);
}

async function loadOverview() {
  const res = await apiFetch('/overview');
  if (!res.ok) return;
  const data = await res.json();
  el.statTotalPosts.textContent = data.cms.totalPosts;
  el.statDraftPosts.textContent = data.cms.draftPosts;
  el.statPublishedPosts.textContent = data.cms.publishedPosts;
  el.statTotalViews.textContent = data.cms.totalViews;
}

// ==================== Categories ====================
async function loadCategories() {
  const res = await apiFetch('/categories');
  if (!res.ok) return;
  const data = await res.json();
  state.categories = data.categories || [];
  renderCategorySelects();
  renderCategoriesTable();
}

function renderCategorySelects() {
  const prevFilter = el.postsCatFilter.value;
  el.postsCatFilter.innerHTML = '<option value="">All Categories</option>';
  el.postCategory.innerHTML = '';

  state.categories.forEach((cat) => {
    const optF = document.createElement('option');
    optF.value = String(cat.id);
    optF.textContent = cat.name;
    el.postsCatFilter.appendChild(optF);

    const optE = document.createElement('option');
    optE.value = String(cat.id);
    optE.textContent = cat.name;
    optE.dataset.slug = cat.slug;
    optE.dataset.name = cat.name;
    el.postCategory.appendChild(optE);
  });

  if (prevFilter) el.postsCatFilter.value = prevFilter;
  if (typeof updateGeminiPromptForCategory === 'function') updateGeminiPromptForCategory();
}

function renderCategoriesTable() {
  el.categoriesTbody.innerHTML = '';
  state.categories.forEach((cat) => {
    const tr = document.createElement('tr');

    const th = document.createElement('th');
    th.scope = 'row';
    const badge = document.createElement('span');
    badge.className = `badge tile-${cat.color_token}`;
    badge.textContent = cat.name;
    const slugEl = document.createElement('div');
    slugEl.className = 'muted';
    slugEl.textContent = `/${cat.slug}`;
    th.append(badge, slugEl);

    const tdOrder = document.createElement('td');
    tdOrder.textContent = String(cat.sort_order);

    const tdCnt = document.createElement('td');
    tdCnt.textContent = `${cat.published_count}/${cat.total_count}`;

    const tdAct = document.createElement('td');
    tdAct.className = 'action-cell';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn-white btn-sm';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', () => {
      el.catId.value = String(cat.id);
      el.catName.value = cat.name;
      el.catSlug.value = cat.slug;
      el.catSort.value = String(cat.sort_order);
      el.catColor.value = cat.color_token;
      el.catIcon.value = cat.icon;
      el.catDesc.value = cat.description || '';
      el.catNav.checked = Boolean(cat.show_in_nav);
      el.catHome.checked = Boolean(cat.show_on_home);
      el.catSaveMsg.textContent = '';
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-pink btn-sm';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', async () => {
      const ok = await askConfirm('Delete Category?', `Delete category "${cat.name}"? Only empty categories can be deleted.`);
      if (!ok) return;
      const res = await apiFetch(`/categories/${cat.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || 'Could not delete category');
        return;
      }
      await loadCategories();
    });

    tdAct.append(editBtn, delBtn);
    tr.append(th, tdOrder, tdCnt, tdAct);
    el.categoriesTbody.appendChild(tr);
  });
}

function resetCategoryForm() {
  el.catId.value = '';
  el.catForm.reset();
  el.catSort.value = '10';
  el.catNav.checked = true;
  el.catHome.checked = true;
  el.catSaveMsg.textContent = '';
}

el.btnCatReset.addEventListener('click', resetCategoryForm);

el.catForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  el.catSaveMsg.textContent = '';
  const id = el.catId.value;
  const payload = {
    name: el.catName.value.trim(),
    slug: el.catSlug.value.trim(),
    sortOrder: Number(el.catSort.value) || 0,
    colorToken: el.catColor.value,
    icon: el.catIcon.value,
    description: el.catDesc.value.trim(),
    showInNav: el.catNav.checked,
    showOnHome: el.catHome.checked
  };

  const res = await apiFetch(id ? `/categories/${id}` : '/categories', {
    method: id ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    alert(data.error || 'Failed to save category');
    return;
  }
  el.catSaveMsg.textContent = '✓ Category saved!';
  resetCategoryForm();
  await loadCategories();
});

// ==================== Posts Library ====================
async function loadPosts() {
  const params = new URLSearchParams();
  if (el.postsSearch.value.trim()) params.set('q', el.postsSearch.value.trim());
  if (el.postsCatFilter.value) params.set('categoryId', el.postsCatFilter.value);
  if (el.postsStatusFilter.value) params.set('status', el.postsStatusFilter.value);

  const res = await apiFetch(`/posts?${params.toString()}`);
  if (!res.ok) return;
  const data = await res.json();
  renderPostsTable(data.posts || []);
}

function renderPostsTable(posts) {
  el.postsTbody.innerHTML = '';
  if (!posts.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.textContent = 'No posts found yet. Click "+ New Post" to publish your first update.';
    tr.appendChild(td);
    el.postsTbody.appendChild(tr);
    return;
  }

  posts.forEach((p) => {
    const tr = document.createElement('tr');

    const thTitle = document.createElement('th');
    thTitle.scope = 'row';
    const titleStrong = document.createElement('strong');
    titleStrong.textContent = p.title;
    const slugMeta = document.createElement('div');
    slugMeta.className = 'muted';
    slugMeta.textContent = `/post/${p.slug}`;
    thTitle.append(titleStrong, slugMeta);

    const tdCat = document.createElement('td');
    const catBadge = document.createElement('span');
    catBadge.className = `badge tile-${p.category_color || 'yellow'}`;
    catBadge.textContent = p.category_name;
    tdCat.appendChild(catBadge);

    const tdStatus = document.createElement('td');
    const stBadge = document.createElement('span');
    stBadge.className = `badge badge-${p.status}`;
    stBadge.textContent = p.status;
    tdStatus.appendChild(stBadge);

    const tdLast = document.createElement('td');
    tdLast.textContent = p.last_date || '—';

    const tdViews = document.createElement('td');
    tdViews.textContent = String(p.views || 0);

    const tdAct = document.createElement('td');
    tdAct.className = 'action-cell';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn-yellow btn-sm';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', () => loadPostIntoEditor(p.id));

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'btn btn-white btn-sm';
    toggleBtn.textContent = p.status === 'published' ? 'Unpublish' : 'Publish';
    toggleBtn.addEventListener('click', async () => {
      const nextStatus = p.status === 'published' ? 'draft' : 'published';
      await apiFetch(`/posts/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus })
      });
      await Promise.all([loadPosts(), loadOverview(), loadCategories()]);
    });

    tdAct.append(editBtn, toggleBtn);

    if (p.status === 'published') {
      const viewLink = document.createElement('a');
      viewLink.href = `/post/${encodeURIComponent(p.slug)}`;
      viewLink.target = '_blank';
      viewLink.rel = 'noopener noreferrer';
      viewLink.className = 'btn btn-white btn-sm';
      viewLink.textContent = 'View ↗';
      tdAct.appendChild(viewLink);
    }

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-pink btn-sm';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', async () => {
      const ok = await askConfirm('Delete Post?', `Permanently delete "${p.title}"?`);
      if (!ok) return;
      await apiFetch(`/posts/${p.id}`, { method: 'DELETE' });
      await Promise.all([loadPosts(), loadOverview(), loadCategories()]);
    });
    tdAct.appendChild(delBtn);

    tr.append(thTitle, tdCat, tdStatus, tdLast, tdViews, tdAct);
    el.postsTbody.appendChild(tr);
  });
}

let searchDebounce = null;
el.postsSearch.addEventListener('input', () => {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(loadPosts, 240);
});
el.postsCatFilter.addEventListener('change', loadPosts);
el.postsStatusFilter.addEventListener('change', loadPosts);
el.btnPostsRefresh.addEventListener('click', loadPosts);

// ==================== Post Editor & Rich Text ====================
function makeDateRow(item = {}) {
  const row = document.createElement('div');
  row.className = 'repeater-row';

  const inpLabel = document.createElement('input');
  inpLabel.type = 'text';
  inpLabel.placeholder = 'Label (e.g. Application Start)';
  inpLabel.value = item.label || '';

  const inpValue = document.createElement('input');
  inpValue.type = 'text';
  inpValue.placeholder = 'Date / Value (e.g. 15 Jan 2026)';
  inpValue.value = item.value || '';

  const chkLabel = document.createElement('label');
  chkLabel.className = 'checkbox-inline';
  const chk = document.createElement('input');
  chk.type = 'checkbox';
  chk.checked = Boolean(item.highlight);
  chkLabel.append(chk, document.createTextNode('Highlight'));

  const rmBtn = document.createElement('button');
  rmBtn.type = 'button';
  rmBtn.className = 'btn btn-pink btn-sm';
  rmBtn.textContent = '✕';
  rmBtn.setAttribute('aria-label', 'Remove date row');
  rmBtn.addEventListener('click', () => row.remove());

  row.append(inpLabel, inpValue, chkLabel, rmBtn);
  return row;
}

function makeLinkRow(item = {}) {
  const row = document.createElement('div');
  row.className = 'repeater-row';

  const inpLabel = document.createElement('input');
  inpLabel.type = 'text';
  inpLabel.placeholder = 'Action (e.g. Apply Online)';
  inpLabel.value = item.label || '';

  const inpUrl = document.createElement('input');
  inpUrl.type = 'url';
  inpUrl.placeholder = 'https://...';
  inpUrl.value = item.url || '';

  const inpBadge = document.createElement('input');
  inpBadge.type = 'text';
  inpBadge.placeholder = 'Button Text (Click Here)';
  inpBadge.value = item.badge || 'Click Here';

  const rmBtn = document.createElement('button');
  rmBtn.type = 'button';
  rmBtn.className = 'btn btn-pink btn-sm';
  rmBtn.textContent = '✕';
  rmBtn.setAttribute('aria-label', 'Remove link row');
  rmBtn.addEventListener('click', () => row.remove());

  row.append(inpLabel, inpUrl, inpBadge, rmBtn);
  return row;
}

el.btnAddDateRow.addEventListener('click', () => el.datesRepeater.appendChild(makeDateRow()));
el.btnAddLinkRow.addEventListener('click', () => el.linksRepeater.appendChild(makeLinkRow()));

function syncImagePreview() {
  const url = el.postImageUrl.value.trim();
  if (url) {
    el.postImagePreview.src = url;
    el.postImagePreviewWrap.hidden = false;
  } else {
    el.postImagePreview.removeAttribute('src');
    el.postImagePreviewWrap.hidden = true;
  }
}

el.postImageUrl.addEventListener('input', syncImagePreview);
el.btnClearImage.addEventListener('click', () => {
  el.postImageUrl.value = '';
  el.postImageFile.value = '';
  syncImagePreview();
});

el.postImageFile.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const fd = new FormData();
  fd.append('image', file);
  const res = await apiFetch('/uploads/image', { method: 'POST', body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    alert(data.error || 'Image upload failed');
    return;
  }
  el.postImageUrl.value = data.url;
  syncImagePreview();
  announce('Featured image uploaded');
});

let richHistory = [''];
let richHistoryIdx = 0;
const btnRtUndo = document.getElementById('btn-rt-undo');
const btnRtRedo = document.getElementById('btn-rt-redo');

function updateUndoRedoButtons() {
  if (btnRtUndo) btnRtUndo.disabled = richHistoryIdx <= 0;
  if (btnRtRedo) btnRtRedo.disabled = richHistoryIdx >= richHistory.length - 1;
}

function resetRichHistory(initialHtml = '') {
  richHistory = [String(initialHtml || '')];
  richHistoryIdx = 0;
  updateUndoRedoButtons();
}

function syncRichFromVisual({ skipHistory = false } = {}) {
  const html = el.postRichVisual.innerHTML;
  el.postRichSource.value = html;
  if (!skipHistory && html !== richHistory[richHistoryIdx]) {
    richHistory = richHistory.slice(0, richHistoryIdx + 1);
    richHistory.push(html);
    if (richHistory.length > 60) {
      richHistory.shift();
    }
    richHistoryIdx = richHistory.length - 1;
    updateUndoRedoButtons();
  }
}

function undoRich() {
  if (richHistoryIdx <= 0) return;
  richHistoryIdx -= 1;
  const html = richHistory[richHistoryIdx] ?? '';
  el.postRichVisual.innerHTML = html;
  el.postRichSource.value = html;
  updateUndoRedoButtons();
}

function redoRich() {
  if (richHistoryIdx >= richHistory.length - 1) return;
  richHistoryIdx += 1;
  const html = richHistory[richHistoryIdx] ?? '';
  el.postRichVisual.innerHTML = html;
  el.postRichSource.value = html;
  updateUndoRedoButtons();
}

if (btnRtUndo) btnRtUndo.addEventListener('click', undoRich);
if (btnRtRedo) btnRtRedo.addEventListener('click', redoRich);
updateUndoRedoButtons();

const CATEGORY_PROMPT_TEMPLATES = {
  'latest-update': {
    schema: 'Article',
    fields: [
      '- Post Title',
      '- Start Date (YYYY-MM-DD, if any)',
      '- Last Date (YYYY-MM-DD, if any)',
      '- Short Description (1-2 crisp lines)',
      '- Organization / Department',
      '- Important Dates Table Rows (Label | Value)',
      '- Important Links Table Rows (Action | Official URL | Button Text)'
    ],
    htmlGuide: '<h2>Short Update</h2><p>...</p><h3>Key Highlights</h3><ul><li>...</li></ul><table><thead><tr><th>Detail</th><th>Information</th></tr></thead><tbody>...</tbody></table>'
  },
  jobs: {
    schema: 'JobPosting',
    fields: [
      '- Post Title',
      '- Schema Type: JobPosting',
      '- Start Date (YYYY-MM-DD)',
      '- Last Date (YYYY-MM-DD)',
      '- Short Description (1-2 crisp lines)',
      '- Organization / Board',
      '- Total Vacancies',
      '- Qualification',
      '- Job Location',
      '- Payment Last Date (YYYY-MM-DD)',
      '- Correction / Edit Date',
      '- Admit Card Release Date',
      '- Result Date',
      '- Age Limit As On Date (YYYY-MM-DD)',
      '- Minimum Age & Maximum Age & Age Relaxation Note',
      '- Documents Required (1 item per line)',
      '- Syllabus & Exam Pattern (ONLY if exam pattern is given; 1 point per line — otherwise write Not Mentioned)',
      '- Important Dates Table Rows (Label | Value)',
      '- Important Links Table Rows (Apply Online, Official Notification PDF, Official Website)'
    ],
    htmlGuide: '<h2>Short Information</h2><p>...</p><h3>Application Fee</h3><table><thead><tr><th>Category</th><th>Fee (₹)</th></tr></thead><tbody>...</tbody></table><h3>Vacancy &amp; Eligibility Details</h3><table><thead><tr><th>Post Name</th><th>Total Posts</th><th>Qualification</th></tr></thead><tbody>...</tbody></table><h3>Selection Process</h3><ul><li>...</li></ul>'
  },
  'admit-card': {
    schema: 'Article',
    fields: [
      '- Post Title (with Exam Name + Admit Card)',
      '- Short Description (1-2 crisp lines)',
      '- Organization / Board',
      '- Exam Date & Admit Card Release Date',
      '- Documents / ID Proof to carry to Exam Center (1 item per line)',
      '- Important Dates Table Rows (Exam Date, Admit Card Date)',
      '- Important Links Table Rows (Download Admit Card, Official Website)'
    ],
    htmlGuide: '<h2>Admit Card Overview</h2><p>...</p><h3>Exam Details</h3><table><thead><tr><th>Particulars</th><th>Details</th></tr></thead><tbody>...</tbody></table><h3>How to Download Admit Card</h3><ol><li>...</li></ol>'
  },
  result: {
    schema: 'Article',
    fields: [
      '- Post Title (with Exam Name + Result)',
      '- Short Description (1-2 crisp lines)',
      '- Organization / Board',
      '- Result Date',
      '- Important Dates Table Rows (Exam Date, Result Date)',
      '- Important Links Table Rows (Download Result / Merit List / Scorecard, Official Website)'
    ],
    htmlGuide: '<h2>Result Information</h2><p>...</p><h3>Result &amp; Cut-Off Summary</h3><table><thead><tr><th>Detail</th><th>Status / Information</th></tr></thead><tbody>...</tbody></table><h3>How to Check Result</h3><ol><li>...</li></ol>'
  },
  'answer-key': {
    schema: 'Article',
    fields: [
      '- Post Title (with Exam Name + Answer Key)',
      '- Last Date (Objection Last Date in YYYY-MM-DD, if mentioned)',
      '- Short Description (1-2 crisp lines)',
      '- Organization / Board',
      '- Important Dates Table Rows (Exam Date, Answer Key Release Date, Objection Last Date)',
      '- Important Links Table Rows (Download Answer Key, Raise Objection, Official Website)'
    ],
    htmlGuide: '<h2>Answer Key Notice</h2><p>...</p><h3>Exam &amp; Objection Details</h3><table><thead><tr><th>Detail</th><th>Information</th></tr></thead><tbody>...</tbody></table><h3>How to Download &amp; Challenge Answer Key</h3><ol><li>...</li></ol>'
  },
  syllabus: {
    schema: 'Article',
    fields: [
      '- Post Title (with Exam Name + Syllabus & Exam Pattern)',
      '- Short Description (1-2 crisp lines)',
      '- Organization / Board',
      '- Qualification (if mentioned)',
      '- Syllabus & Exam Pattern (Subject-wise points, 1 per line)',
      '- Important Links Table Rows (Download Official Syllabus PDF, Official Website)'
    ],
    htmlGuide: '<h2>Exam Pattern Overview</h2><p>...</p><table><thead><tr><th>Subject</th><th>Questions</th><th>Marks</th><th>Duration</th></tr></thead><tbody>...</tbody></table><h3>Topic-Wise Syllabus</h3><ul><li>...</li></ul>'
  },
  admission: {
    schema: 'Article',
    fields: [
      '- Post Title',
      '- Start Date (YYYY-MM-DD)',
      '- Last Date (YYYY-MM-DD)',
      '- Short Description (1-2 crisp lines)',
      '- University / Board / Institute',
      '- Eligibility / Qualification',
      '- Payment Last Date (YYYY-MM-DD), Correction Date, Entrance Exam / Merit List Date',
      '- Age Limit (ONLY if mentioned)',
      '- Documents Required (1 item per line)',
      '- Important Dates Table Rows',
      '- Important Links Table Rows (Apply Online, Download Prospectus / Notice, Official Website)'
    ],
    htmlGuide: '<h2>Admission Overview</h2><p>...</p><h3>Application Fee</h3><table><thead><tr><th>Category</th><th>Fee (₹)</th></tr></thead><tbody>...</tbody></table><h3>Courses &amp; Eligibility</h3><table><thead><tr><th>Course / Stream</th><th>Eligibility</th></tr></thead><tbody>...</tbody></table><h3>How to Apply</h3><ol><li>...</li></ol>'
  },
  'sarkari-yojana': {
    schema: 'Article',
    fields: [
      '- Post Title (Yojana Name)',
      '- Start Date / Last Date (YYYY-MM-DD, if applicable)',
      '- Short Description (1-2 crisp lines)',
      '- Department / Ministry',
      '- Eligibility (Who can apply)',
      '- Documents Required (1 item per line)',
      '- Important Dates Table Rows (if any)',
      '- Important Links Table Rows (Online Apply Link, Official Portal, Notification)'
    ],
    htmlGuide: '<h2>Yojana Kya Hai?</h2><p>...</p><h3>Benefits &amp; Eligibility</h3><table><thead><tr><th>Point</th><th>Details</th></tr></thead><tbody>...</tbody></table><h3>Online Apply Kaise Karein</h3><ol><li>...</li></ol>'
  },
  scholarship: {
    schema: 'Article',
    fields: [
      '- Post Title (Scholarship Name)',
      '- Start Date (YYYY-MM-DD)',
      '- Last Date (YYYY-MM-DD)',
      '- Short Description (1-2 crisp lines)',
      '- Department / Portal (e.g. Medhasoft / NSP / Post Matric Bihar)',
      '- Eligibility & Family Income Limit',
      '- Documents Required (1 item per line)',
      '- Important Dates Table Rows',
      '- Important Links Table Rows (Apply Online, Student Login, Check Status, Official Portal)'
    ],
    htmlGuide: '<h2>Scholarship Overview</h2><p>...</p><h3>Scholarship Amount &amp; Eligibility</h3><table><thead><tr><th>Class / Category</th><th>Amount / Eligibility</th></tr></thead><tbody>...</tbody></table><h3>Apply &amp; Status Check Process</h3><ol><li>...</li></ol>'
  },
  'bihar-rtps-online-services': {
    schema: 'Article',
    fields: [
      '- Post Title (e.g. Bihar Jati / Aawasiya / Aay / NCL / EWS Online Apply)',
      '- Short Description (1-2 crisp lines)',
      '- Department: ServicePlus / RTPS Bihar',
      '- Documents Required (1 item per line)',
      '- Important Links Table Rows (Apply Online, Download Certificate, Track Application Status, Official RTPS Portal)'
    ],
    htmlGuide: '<h2>Service Overview</h2><p>...</p><h3>Service Details (Time &amp; Fee)</h3><table><thead><tr><th>Particulars</th><th>Details</th></tr></thead><tbody><tr><td>Application Fee</td><td>Free (₹0)</td></tr><tr><td>Delivery Time</td><td>10 Working Days</td></tr></tbody></table><h3>Online Apply &amp; Download Kaise Karein</h3><ol><li>...</li></ol>'
  }
};

function buildCategoryGeminiPrompt(catName, catSlug) {
  const tpl = CATEGORY_PROMPT_TEMPLATES[catSlug] || CATEGORY_PROMPT_TEMPLATES['latest-update'];
  return [
    `You are preparing a "${catName}" post for "Sonu Net Point" (Bihar cyber cafe & sarkari update portal).`,
    `Read the webpage / notification / PDF I am currently viewing and extract ONLY real facts present on this page.`,
    ``,
    `STRICT RULES:`,
    `1. NEVER invent or guess dates, fees, vacancies, or URLs. If something is not on the page, skip it or write "Not Mentioned".`,
    `2. Category: ${catName} | Schema Type: ${tpl.schema}`,
    `3. Write clear Hinglish / simple English easy for students & citizens in Bihar.`,
    `4. Put the Full Content inside ONE \`\`\`html code block using ONLY <h2>, <h3>, <p>, <ul>, <ol>, <li>, <table>, <thead>, <tbody>, <tr>, <th>, <td>, <strong>, <a> (NO <html>, <body>, <style>, <script>).`,
    ``,
    `GIVE ONLY THESE FIELDS FOR "${catName.toUpperCase()}":`,
    ...tpl.fields,
    ``,
    `FULL CONTENT HTML STRUCTURE (Paste in Admin -> "HTML Code Mode"):`,
    '```html',
    tpl.htmlGuide,
    '```'
  ].join('\n');
}

function updateGeminiPromptForCategory() {
  const boxTitle = document.getElementById('gemini-prompt-title');
  const boxText = document.getElementById('gemini-prompt-text');
  if (!boxTitle || !boxText || !el.postCategory) return;
  const opt = el.postCategory.options[el.postCategory.selectedIndex];
  const catName = opt?.dataset?.name || opt?.textContent || 'Latest Update';
  const catSlug = opt?.dataset?.slug || 'latest-update';
  boxTitle.textContent = `🤖 Ask Gemini Prompt (${catName})`;
  boxText.value = buildCategoryGeminiPrompt(catName, catSlug);
}

el.postCategory.addEventListener('change', updateGeminiPromptForCategory);

const btnCopyGeminiPrompt = document.getElementById('btn-copy-gemini-prompt');
if (btnCopyGeminiPrompt) {
  btnCopyGeminiPrompt.addEventListener('click', async () => {
    const boxText = document.getElementById('gemini-prompt-text');
    if (!boxText) return;
    try {
      await navigator.clipboard.writeText(boxText.value);
    } catch {
      boxText.select();
      document.execCommand('copy');
    }
    const prev = btnCopyGeminiPrompt.textContent;
    btnCopyGeminiPrompt.textContent = '✅ Copied!';
    setTimeout(() => {
      btnCopyGeminiPrompt.textContent = prev;
    }, 1800);
  });
}

function setHtmlSourceMode(enabled) {
  state.htmlSourceMode = enabled;
  if (enabled) {
    syncRichFromVisual();
    el.postRichVisual.hidden = true;
    el.postRichSource.hidden = false;
    el.richToolbar.hidden = true;
  } else {
    el.postRichVisual.innerHTML = el.postRichSource.value;
    el.postRichSource.hidden = true;
    el.postRichVisual.hidden = false;
    el.richToolbar.hidden = false;
  }
  el.btnToggleHtmlMode.setAttribute('aria-pressed', String(enabled));
  el.btnToggleHtmlMode.textContent = enabled ? 'Visual Editor Mode' : 'HTML Code Mode';
}

el.btnToggleHtmlMode.addEventListener('click', () => setHtmlSourceMode(!state.htmlSourceMode));

el.richToolbar.querySelectorAll('[data-cmd]').forEach((btn) => {
  btn.addEventListener('click', () => {
    el.postRichVisual.focus();
    document.execCommand(btn.dataset.cmd, false, null);
    syncRichFromVisual();
  });
});

el.richToolbar.querySelectorAll('[data-block]').forEach((btn) => {
  btn.addEventListener('click', () => {
    el.postRichVisual.focus();
    document.execCommand('formatBlock', false, `<${btn.dataset.block}>`);
    syncRichFromVisual();
  });
});

document.getElementById('btn-rt-link').addEventListener('click', () => {
  const url = prompt('Enter URL (https://...):', 'https://');
  if (!url) return;
  el.postRichVisual.focus();
  document.execCommand('createLink', false, url.trim());
  syncRichFromVisual();
});

document.getElementById('btn-rt-table').addEventListener('click', () => {
  el.postRichVisual.focus();
  document.execCommand('insertHTML', false, '<table><thead><tr><th>Detail</th><th>Information</th></tr></thead><tbody><tr><td>Post Name</td><td>Update here</td></tr><tr><td>Eligibility</td><td>Update here</td></tr></tbody></table><p><br></p>');
  syncRichFromVisual();
});

document.getElementById('btn-rt-fee-table').addEventListener('click', () => {
  el.postRichVisual.focus();
  document.execCommand(
    'insertHTML',
    false,
    '<h3>Application Fee</h3><table><thead><tr><th>Category</th><th>Fee (₹)</th></tr></thead><tbody><tr><td>General / OBC / EWS</td><td>₹ 500/-</td></tr><tr><td>SC / ST / PH / Female</td><td>₹ 250/-</td></tr><tr><td>Payment Mode</td><td>Debit Card, Credit Card, Net Banking, UPI</td></tr></tbody></table><p><br></p>'
  );
  syncRichFromVisual();
});

document.getElementById('btn-rt-vacancy-table').addEventListener('click', () => {
  el.postRichVisual.focus();
  document.execCommand(
    'insertHTML',
    false,
    '<h3>Vacancy Details</h3><table><thead><tr><th>Post Name</th><th>Total Posts</th><th>Eligibility / Qualification</th></tr></thead><tbody><tr><td>Post 1</td><td>100</td><td>12th Pass / Graduate</td></tr></tbody></table><p><br></p>'
  );
  syncRichFromVisual();
});

document.getElementById('btn-rt-add-row').addEventListener('click', () => {
  const sel = window.getSelection();
  let node = sel?.anchorNode || null;
  let table = null;
  while (node && node !== el.postRichVisual) {
    if (node.nodeName === 'TABLE') {
      table = node;
      break;
    }
    node = node.parentNode;
  }
  if (!table) {
    const tables = el.postRichVisual.querySelectorAll('table');
    table = tables[tables.length - 1] || null;
  }
  if (!table) {
    alert('Pehle koi Table insert karein ya table par click karein.');
    return;
  }
  const tbody = table.querySelector('tbody') || table;
  const refRow = table.querySelector('tr');
  const colCount = refRow ? refRow.children.length : 2;
  const tr = document.createElement('tr');
  for (let i = 0; i < colCount; i++) {
    const td = document.createElement('td');
    td.textContent = 'Update here';
    tr.appendChild(td);
  }
  tbody.appendChild(tr);
  syncRichFromVisual();
});

document.getElementById('btn-rt-job-template').addEventListener('click', () => {
  el.postRichVisual.focus();
  document.execCommand(
    'insertHTML',
    false,
    '<h2>Short Information</h2><p>Board / Department ke dwara nayi bharti / exam notification jari kiya gaya hai. Interested candidates apply karne se pehle official notification zaroor padhein.</p>' +
    '<h3>Application Fee</h3><table><thead><tr><th>Category</th><th>Fee (₹)</th></tr></thead><tbody><tr><td>General / OBC / EWS</td><td>₹ 500/-</td></tr><tr><td>SC / ST / PH</td><td>₹ 250/-</td></tr></tbody></table>' +
    '<h3>Vacancy &amp; Eligibility</h3><table><thead><tr><th>Post Name</th><th>Total Posts</th><th>Qualification</th></tr></thead><tbody><tr><td>Post Name</td><td>100</td><td>10th / 12th / Graduate</td></tr></tbody></table>' +
    '<h3>Selection Process</h3><ul><li>Written Exam / CBT</li><li>Document Verification &amp; Medical</li></ul><p><br></p>'
  );
  syncRichFromVisual();
});

el.postRichVisual.addEventListener('input', syncRichFromVisual);

el.postSlug.addEventListener('input', () => {
  state.slugManuallyEdited = Boolean(el.postSlug.value.trim());
});

el.postTitle.addEventListener('input', () => {
  if (state.slugManuallyEdited || el.postId.value) return;
  el.postSlug.value = el.postTitle.value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
});

function resetPostEditor() {
  el.postId.value = '';
  el.editorHeading.textContent = 'Create New Post';
  el.postForm.reset();
  state.slugManuallyEdited = false;
  el.jobLoc.value = 'Bihar';
  el.postRichVisual.innerHTML = '';
  el.postRichSource.value = '';
  resetRichHistory('');
  setHtmlSourceMode(false);
  el.datesRepeater.innerHTML = '';
  el.linksRepeater.innerHTML = '';
  el.postImageUrl.value = '';
  syncImagePreview();
  el.postSaveMsg.textContent = '';
  el.postSaveErr.hidden = true;
  updateGeminiPromptForCategory();
}

el.btnEditorReset.addEventListener('click', resetPostEditor);
el.btnNewPostTop.addEventListener('click', () => {
  resetPostEditor();
  switchTab('editor');
  el.postTitle.focus();
});
el.btnCreatePostTab.addEventListener('click', () => {
  resetPostEditor();
  switchTab('editor');
  el.postTitle.focus();
});

async function loadPostIntoEditor(postId) {
  const res = await apiFetch(`/posts/${postId}`);
  if (!res.ok) return;
  const { post } = await res.json();
  resetPostEditor();

  el.postId.value = String(post.id);
  el.editorHeading.textContent = `Edit Post #${post.id}`;
  el.postTitle.value = post.title;
  el.postSlug.value = post.slug;
  state.slugManuallyEdited = true;
  el.postCategory.value = String(post.category_id);
  updateGeminiPromptForCategory();
  el.postStatus.value = post.status;
  el.postSchema.value = post.schema_type || 'Article';
  el.postLastDate.value = post.last_date || '';
  el.postAutoDeleteDate.value = post.auto_delete_date || '';
  el.postShortDesc.value = post.short_description || '';

  const jm = post.jobMeta || {};
  el.jobOrg.value = jm.organization || '';
  el.jobVacancies.value = jm.vacancies || '';
  el.jobQual.value = jm.qualification || '';
  el.jobLoc.value = jm.location || 'Bihar';
  el.jobStartDate.value = jm.startDate || '';
  el.jobPaymentLastDate.value = jm.paymentLastDate || '';
  el.jobCorrectionDate.value = jm.correctionDate || '';
  el.jobAdmitDate.value = jm.admitCardDate || '';
  el.jobResultDate.value = jm.resultDate || '';
  el.jobAgeAsOn.value = jm.ageAsOn || '';
  el.jobMinAge.value = jm.minAge || '';
  el.jobMaxAge.value = jm.maxAge || '';
  el.jobAgeNote.value = jm.ageNote || '';
  el.jobDocsRequired.value = jm.documentsRequired || '';
  el.jobSyllabusUrl.value = jm.syllabusUrl || '';
  el.jobSyllabus.value = jm.syllabus || '';

  el.postImageUrl.value = post.featured_image || '';
  syncImagePreview();

  el.postRichVisual.innerHTML = post.rich_content || '';
  el.postRichSource.value = post.rich_content || '';
  resetRichHistory(post.rich_content || '');

  (post.importantDates || []).forEach((d) => el.datesRepeater.appendChild(makeDateRow(d)));
  (post.links || []).forEach((l) => el.linksRepeater.appendChild(makeLinkRow(l)));

  switchTab('editor');
}

el.postForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  el.postSaveMsg.textContent = '';
  el.postSaveErr.hidden = true;

  const submitterStatus = e.submitter?.dataset?.submitStatus;
  const finalStatus = submitterStatus || el.postStatus.value || 'draft';

  const richContent = state.htmlSourceMode ? el.postRichSource.value : el.postRichVisual.innerHTML;

  const importantDates = Array.from(el.datesRepeater.querySelectorAll('.repeater-row')).map((row) => {
    const inputs = row.querySelectorAll('input');
    return {
      label: inputs[0].value.trim(),
      value: inputs[1].value.trim(),
      highlight: inputs[2].checked
    };
  }).filter((d) => d.label && d.value);

  const links = Array.from(el.linksRepeater.querySelectorAll('.repeater-row')).map((row) => {
    const inputs = row.querySelectorAll('input');
    return {
      label: inputs[0].value.trim(),
      url: inputs[1].value.trim(),
      badge: inputs[2].value.trim() || 'Click Here'
    };
  }).filter((l) => l.label && l.url);

  const payload = {
    title: el.postTitle.value.trim(),
    slug: el.postSlug.value.trim(),
    categoryId: Number(el.postCategory.value),
    status: finalStatus,
    schemaType: el.postSchema.value,
    lastDate: el.postLastDate.value || null,
    autoDeleteDate: el.postAutoDeleteDate.value || null,
    shortDescription: el.postShortDesc.value.trim(),
    featuredImage: el.postImageUrl.value.trim(),
    richContent,
    importantDates,
    links,
    jobMeta: {
      organization: el.jobOrg.value.trim(),
      vacancies: el.jobVacancies.value.trim(),
      qualification: el.jobQual.value.trim(),
      location: el.jobLoc.value.trim(),
      startDate: el.jobStartDate.value.trim(),
      paymentLastDate: el.jobPaymentLastDate.value.trim(),
      correctionDate: el.jobCorrectionDate.value.trim(),
      admitCardDate: el.jobAdmitDate.value.trim(),
      resultDate: el.jobResultDate.value.trim(),
      ageAsOn: el.jobAgeAsOn.value.trim(),
      minAge: el.jobMinAge.value.trim(),
      maxAge: el.jobMaxAge.value.trim(),
      ageNote: el.jobAgeNote.value.trim(),
      documentsRequired: el.jobDocsRequired.value.trim(),
      syllabusUrl: el.jobSyllabusUrl.value.trim(),
      syllabus: el.jobSyllabus.value.trim()
    }
  };

  if (!payload.title) {
    el.postSaveErr.hidden = false;
    el.postSaveErr.textContent = 'Post title is required.';
    el.postTitle.focus();
    return;
  }

  const existingId = el.postId.value;
  const res = await apiFetch(existingId ? `/posts/${existingId}` : '/posts', {
    method: existingId ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    el.postSaveErr.hidden = false;
    el.postSaveErr.textContent = data.error || 'Failed to save post';
    return;
  }

  el.postId.value = String(data.post.id);
  el.postSlug.value = data.post.slug;
  el.postStatus.value = data.post.status;
  el.editorHeading.textContent = `Edit Post #${data.post.id}`;
  el.postSaveMsg.textContent = `✓ Post ${data.post.status === 'published' ? 'published' : 'saved as draft'}!`;
  announce('Post saved');
  await Promise.all([loadPosts(), loadOverview(), loadCategories()]);
});

// ==================== Print Counter Operations (Preserved) ====================
async function loadPrintDashboard() {
  const statusQuery = el.filterStatus.value ? `?status=${encodeURIComponent(el.filterStatus.value)}` : '';
  const [earnRes, ordersRes] = await Promise.all([
    apiFetch('/earnings'),
    apiFetch(`/orders${statusQuery}`)
  ]);
  if (!earnRes.ok || !ordersRes.ok) return;

  const earnData = await earnRes.json();
  const ordersData = await ordersRes.json();

  el.cafeNameHeader.textContent = `${earnData.prices.cafeName} — Panel`;
  el.inputCafeName.value = earnData.prices.cafeName;
  el.inputBwPrice.value = earnData.prices.bwPriceInr;
  el.inputColorPrice.value = earnData.prices.colorPriceInr;

  el.statTodayOrders.textContent = earnData.summary.todayOrders;
  el.statTodayEarnings.textContent = `₹${earnData.summary.todayEarningsInr}`;
  el.statActiveJobs.textContent = earnData.summary.queuedJobs + earnData.summary.printingJobs;
  el.statFailedJobs.textContent = earnData.summary.failedJobs;

  renderAlerts(ordersData.alerts || []);
  renderEarnings(earnData.daily || []);
  renderOrders(ordersData.orders || []);
}

function renderAlerts(alerts) {
  el.alertsList.innerHTML = '';
  if (!alerts.length) {
    el.alertsSection.hidden = true;
    return;
  }
  el.alertsSection.hidden = false;
  alerts.forEach((a) => {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = `[${a.type}] ${a.message}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-white btn-sm';
    btn.textContent = 'Dismiss';
    btn.addEventListener('click', async () => {
      await apiFetch(`/alerts/${a.id}/resolve`, { method: 'POST' });
      await loadPrintDashboard();
    });
    li.append(span, btn);
    el.alertsList.appendChild(li);
  });
}

function renderEarnings(daily) {
  el.earningsTbody.innerHTML = '';
  if (!daily.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 3;
    td.textContent = 'No paid orders recorded yet.';
    tr.appendChild(td);
    el.earningsTbody.appendChild(tr);
    return;
  }
  daily.forEach((d) => {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = d.day;
    const tdCount = document.createElement('td');
    tdCount.textContent = String(d.orderCount);
    const tdTotal = document.createElement('td');
    tdTotal.textContent = `₹${d.totalInr}`;
    tr.append(th, tdCount, tdTotal);
    el.earningsTbody.appendChild(tr);
  });
}

function renderOrders(orders) {
  el.ordersTbody.innerHTML = '';
  if (!orders.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 7;
    td.textContent = 'No print orders found.';
    tr.appendChild(td);
    el.ordersTbody.appendChild(tr);
    return;
  }
  orders.forEach((o) => {
    const tr = document.createElement('tr');

    const thId = document.createElement('th');
    thId.scope = 'row';
    const code = document.createElement('code');
    code.textContent = o.orderId;
    thId.appendChild(code);

    const tdDoc = document.createElement('td');
    tdDoc.textContent = o.docType;

    const tdPrint = document.createElement('td');
    tdPrint.textContent = `${o.copies}× ${o.colorMode === 'color' ? 'Colour' : 'B/W'}`;

    const tdAmt = document.createElement('td');
    tdAmt.textContent = `₹${o.amountInr}`;

    const tdStatus = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `badge badge-${o.status}`;
    badge.textContent = o.refundedAt ? 'refunded' : (o.status === 'deleted' && o.printedAt ? 'printed & deleted' : o.status);
    tdStatus.appendChild(badge);
    if (o.failureReason) {
      const reasonEl = document.createElement('div');
      reasonEl.className = 'muted';
      reasonEl.textContent = o.failureReason;
      tdStatus.appendChild(reasonEl);
    }

    const tdTime = document.createElement('td');
    tdTime.textContent = new Date(o.createdAt).toLocaleString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: 'short'
    });

    const tdAct = document.createElement('td');
    tdAct.className = 'action-cell';

    if (o.status === 'failed' || o.status === 'printing') {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn btn-orange btn-sm';
      retryBtn.textContent = 'Retry';
      retryBtn.addEventListener('click', async () => {
        const res = await apiFetch(`/orders/${encodeURIComponent(o.orderId)}/retry`, { method: 'POST' });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          alert(d.error || 'Retry failed');
        }
        await loadPrintDashboard();
      });
      tdAct.appendChild(retryBtn);
    }

    if (o.status !== 'deleted') {
      const refundBtn = document.createElement('button');
      refundBtn.type = 'button';
      refundBtn.className = 'btn btn-pink btn-sm';
      refundBtn.textContent = 'Refund / Delete';
      refundBtn.addEventListener('click', async () => {
        const ok = await askConfirm('Refund & Delete Document?', `Mark ${o.orderId} refunded and delete its PDF file permanently?`);
        if (!ok) return;
        await apiFetch(`/orders/${encodeURIComponent(o.orderId)}/refund`, { method: 'POST' });
        await loadPrintDashboard();
      });
      tdAct.appendChild(refundBtn);
    } else {
      const span = document.createElement('span');
      span.className = 'muted';
      span.textContent = 'File wiped';
      tdAct.appendChild(span);
    }

    tr.append(thId, tdDoc, tdPrint, tdAmt, tdStatus, tdTime, tdAct);
    el.ordersTbody.appendChild(tr);
  });
}

el.pricesForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  el.priceSaveStatus.textContent = '';
  const res = await apiFetch('/prices', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cafeName: el.inputCafeName.value,
      bwPriceInr: Number(el.inputBwPrice.value),
      colorPriceInr: Number(el.inputColorPrice.value)
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    alert(data.error || 'Failed to update prices');
    return;
  }
  el.priceSaveStatus.textContent = '✓ Print rates updated!';
  await loadPrintDashboard();
});

el.filterStatus.addEventListener('change', loadPrintDashboard);
el.btnRefresh.addEventListener('click', loadPrintDashboard);
el.btnRunCleanup.addEventListener('click', async () => {
  await apiFetch('/cleanup', { method: 'POST' });
  announce('Cleanup completed');
  await loadPrintDashboard();
});

// ==================== Site Settings & AdSlots ====================
async function loadSiteSettings() {
  const res = await apiFetch('/settings');
  if (!res.ok) return;
  const data = await res.json();
  const s = data.settings;
  state.settings = s;
  state.adSlotDefs = data.adSlotDefinitions || [];

  el.setCafeName.value = s.cafeName || '';
  el.setTagline.value = s.siteTagline || '';
  el.setAddress.value = s.contactAddress || '';
  el.setPhone.value = s.contactPhone || '';
  el.setWhatsapp.value = s.contactWhatsapp || '';
  el.setEmail.value = s.contactEmail || '';
  el.socWa.value = s.socialLinks?.whatsappChannel || '';
  el.socTg.value = s.socialLinks?.telegram || '';
  el.socYt.value = s.socialLinks?.youtube || '';
  el.socFb.value = s.socialLinks?.facebook || '';
  el.socIg.value = s.socialLinks?.instagram || '';
  el.setAdsHead.value = s.adsGlobalHeadCode || '';

  renderAdSlotConfigs(s.adSlots || {});
}

function renderAdSlotConfigs(adSlots) {
  el.adSlotsGrid.innerHTML = '';
  state.adSlotDefs.forEach((def) => {
    const slotState = adSlots[def.id] || { enabled: false, code: '' };

    const card = document.createElement('div');
    card.className = 'ad-slot-card';
    card.dataset.slotId = def.id;

    const head = document.createElement('div');
    head.className = 'ad-slot-card-head';

    const titleWrap = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = def.label;
    const sub = document.createElement('div');
    sub.className = 'muted';
    sub.textContent = `${def.pages} • Desktop: ${def.desktopSize} • Mobile: ${def.mobileSize}`;
    titleWrap.append(title, sub);

    const toggleLbl = document.createElement('label');
    toggleLbl.className = 'checkbox-inline';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = Boolean(slotState.enabled);
    toggleLbl.append(chk, document.createTextNode('Enable'));

    head.append(titleWrap, toggleLbl);

    const ta = document.createElement('textarea');
    ta.placeholder = `Paste AdSense <ins> or banner HTML for ${def.id}...`;
    ta.value = slotState.code || '';

    card.append(head, ta);
    el.adSlotsGrid.appendChild(card);
  });
}

el.settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  el.settingsSaveMsg.textContent = '';

  const adSlots = {};
  el.adSlotsGrid.querySelectorAll('.ad-slot-card').forEach((card) => {
    const id = card.dataset.slotId;
    const enabled = card.querySelector('input[type="checkbox"]').checked;
    const code = card.querySelector('textarea').value;
    adSlots[id] = { enabled, code };
  });

  const payload = {
    cafeName: el.setCafeName.value.trim(),
    siteTagline: el.setTagline.value.trim(),
    contactAddress: el.setAddress.value.trim(),
    contactPhone: el.setPhone.value.trim(),
    contactWhatsapp: el.setWhatsapp.value.trim(),
    contactEmail: el.setEmail.value.trim(),
    socialLinks: {
      whatsappChannel: el.socWa.value.trim(),
      telegram: el.socTg.value.trim(),
      youtube: el.socYt.value.trim(),
      facebook: el.socFb.value.trim(),
      instagram: el.socIg.value.trim()
    },
    adsGlobalHeadCode: el.setAdsHead.value,
    adSlots
  };

  const res = await apiFetch('/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    alert(data.error || 'Failed to update settings');
    return;
  }
  el.settingsSaveMsg.textContent = '✓ Settings & Ad Slots saved!';
  announce('Settings saved');
  await loadPrintDashboard();
});

// Boot Session Check
(async () => {
  const res = await apiFetch('/session');
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.authenticated) {
    state.csrfToken = data.csrfToken || '';
    state.username = data.username || '';
    setLoggedIn(true);
    await loadAllDashboardData();
  } else {
    setLoggedIn(false);
  }
})();
