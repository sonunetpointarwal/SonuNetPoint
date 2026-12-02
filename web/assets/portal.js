// Logo image fallback handler (no inline HTML event attributes for CSP hygiene)
document.querySelectorAll('img[data-logo-img]').forEach((img) => {
  const wrap = img.closest('.brand-logo-wrap');
  const markFallback = () => {
    if (wrap) wrap.classList.add('is-fallback');
  };
  if (img.complete && img.naturalWidth === 0) {
    markFallback();
  } else {
    img.addEventListener('error', markFallback, { once: true });
  }
});

// Accessible Scroll-Snap Navigation Drawer
(function initDrawer() {
  const drawer = document.getElementById('site-drawer');
  const openBtn = document.getElementById('drawer-open');
  const closeBtn = document.getElementById('drawer-close');
  if (!drawer || !openBtn || !closeBtn) return;

  const scroller = drawer.querySelector('.Drawer-scroller');
  const sheet = drawer.querySelector('.Drawer-sheet');
  if (!scroller || !sheet) return;

  const openDrawer = async () => {
    if (typeof drawer.showModal !== 'function') {
      drawer.setAttribute('open', '');
      openBtn.setAttribute('aria-expanded', 'true');
      return;
    }
    drawer.showModal();
    if (!CSS.supports('scroll-initial-target', 'nearest')) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    scroller.scrollTo({ left: 0, behavior: 'auto' });
  };

  const closeDrawer = () => {
    if (typeof drawer.close !== 'function' || !CSS.supports('scroll-snap-type', 'x mandatory')) {
      drawer.close?.();
      openBtn.setAttribute('aria-expanded', 'false');
      return;
    }
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });
  };

  if (!CSS.supports('animation-timeline: scroll()')) {
    scroller.addEventListener('scroll', () => {
      const ratio = sheet.offsetWidth > 0 ? Math.max(0, Math.min(1, 1 - scroller.scrollLeft / sheet.offsetWidth)) : 0;
      drawer.style.setProperty('--drawer-backdrop', String(ratio));
    });
  }

  const visibleThreshold = 1 / Math.max(320, window.innerWidth);
  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries.at(-1);
      if (!entry) return;
      if (entry.intersectionRatio < visibleThreshold && drawer.open) {
        drawer.close();
        openBtn.setAttribute('aria-expanded', 'false');
      } else if (entry.intersectionRatio >= 0.99 && drawer.open) {
        openBtn.setAttribute('aria-expanded', 'true');
      }
    },
    { root: drawer, threshold: [visibleThreshold, 1] }
  );
  observer.observe(sheet);

  openBtn.addEventListener('click', openDrawer);
  closeBtn.addEventListener('click', closeDrawer);
  drawer.addEventListener('click', (event) => {
    if (!sheet.contains(event.target)) closeDrawer();
  });
  drawer.addEventListener('cancel', (event) => {
    if (event.cancelable) {
      event.preventDefault();
      closeDrawer();
    }
  });
})();

// Live search suggestions on Homepage hero search
(function initLiveSearch() {
  const wrap = document.querySelector('[data-live-search]');
  if (!wrap) return;
  const input = wrap.querySelector('input[type="search"]');
  const resultsBox = wrap.querySelector('.live-search-dropdown');
  if (!input || !resultsBox) return;

  let timer = null;
  let controller = null;

  const hideBox = () => {
    resultsBox.hidden = true;
    resultsBox.innerHTML = '';
  };

  const renderItems = (query, items) => {
    resultsBox.innerHTML = '';
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'live-search-empty';
      empty.textContent = `Abhi "${query}" ke liye koi update nahi mila.`;
      resultsBox.appendChild(empty);
      resultsBox.hidden = false;
      return;
    }
    items.forEach((item) => {
      const a = document.createElement('a');
      a.className = 'live-search-item';
      a.href = `/post/${encodeURIComponent(item.slug)}`;

      const title = document.createElement('strong');
      title.textContent = item.title;
      const cat = document.createElement('span');
      cat.className = 'cat-badge chip-yellow';
      cat.textContent = item.category_name;

      a.append(title, cat);
      resultsBox.appendChild(a);
    });
    resultsBox.hidden = false;
  };

  input.addEventListener('input', () => {
    const q = input.value.trim();
    clearTimeout(timer);
    if (controller) controller.abort();

    if (q.length < 2) {
      hideBox();
      return;
    }

    timer = setTimeout(async () => {
      try {
        controller = new AbortController();
        const res = await fetch(`/api/public/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        if (!res.ok) return;
        const data = await res.json();
        if (input.value.trim() === q) {
          renderItems(q, data.results || []);
        }
      } catch {}
    }, 220);
  });

  document.addEventListener('click', (event) => {
    if (!wrap.contains(event.target)) hideBox();
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hideBox();
  });
})();

// Mobile sticky ad close button
document.querySelectorAll('[data-close-sticky-ad]').forEach((btn) => {
  btn.addEventListener('click', () => {
    btn.closest('[data-ad-slot]')?.remove();
  });
});

// PWA Service Worker registration & Add-to-Home / Install App prompt
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  });
}

(function initPwaInstall() {
  const installBtns = Array.from(document.querySelectorAll('[data-install-app]'));
  const installWraps = Array.from(document.querySelectorAll('[data-install-wrap]'));
  const iosDialog = document.getElementById('pwa-ios-dialog');
  const iosCloseBtn = document.getElementById('pwa-ios-close');
  if (!installBtns.length) return;

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  if (isStandalone) return;

  const ua = window.navigator.userAgent || '';
  const isIos = /iphone|ipad|ipod/i.test(ua) && !window.MSStream;
  let deferredPrompt = null;

  function showInstallControls() {
    installBtns.forEach((btn) => { btn.hidden = false; });
    installWraps.forEach((el) => { el.hidden = false; });
  }

  function hideInstallControls() {
    installBtns.forEach((btn) => { btn.hidden = true; });
    installWraps.forEach((el) => { el.hidden = true; });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    showInstallControls();
  });

  if (isIos) {
    showInstallControls();
  }

  installBtns.forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice.catch(() => null);
        deferredPrompt = null;
        if (choice && choice.outcome === 'accepted') {
          hideInstallControls();
        }
        return;
      }
      if (isIos && iosDialog && typeof iosDialog.showModal === 'function') {
        iosDialog.showModal();
      }
    });
  });

  if (iosCloseBtn && iosDialog) {
    iosCloseBtn.addEventListener('click', () => iosDialog.close());
    iosDialog.addEventListener('click', (e) => {
      if (e.target === iosDialog) iosDialog.close();
    });
  }

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    hideInstallControls();
  });
})();
