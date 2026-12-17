/* =====================================================================
   DentAI — app.js
   پوسته برنامه: راه‌انداز، مسیریابی هش‌محور، پوسته/تم، جستجوی سراسری،
   اعلان‌ها، منوی کاربر، نوار کناری واکنش‌گرا و میان‌برها.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  const ROUTES = {
    dashboard: 'dashboard',
    diagnose: 'diagnose',
    analysis: 'analysis',
    history: 'history',
    patients: 'patients',
    reports: 'reports',
    settings: 'settings',
    help: 'help',
  };

  /* ---------- state ---------- */
  let current = { view: null, key: null, cleanupFns: [], result: null };
  let renderSequence = 0;

  /* ---------- theme & density ---------- */
  D.setTheme = function (theme) {
    const t = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    const btn = document.getElementById('btn-theme');
    if (btn) btn.setAttribute('aria-label', t === 'dark' ? 'تغییر به پوسته روشن' : 'تغییر به پوسته تیره');
    if (D.store && D.store.data) D.store.updateSettings({ theme: t });
    setTimeout(() => D.charts.retheme(), 60);
  };
  D.setDensity = function (density) {
    document.documentElement.setAttribute('data-density', density === 'compact' ? 'compact' : 'comfortable');
  };

  /* ---------- sidebar ---------- */
  function isMobile() { return window.innerWidth <= 1024; }
  const setSidebarCollapsed = (v) => {
    document.getElementById('app').classList.toggle('sb-collapsed', !!v);
    const icon = document.querySelector('#btn-collapse .lucide, #btn-collapse [data-lucide]');
    const btn = document.getElementById('btn-collapse');
    if (btn) {
      btn.innerHTML = v ? '<i data-lucide="panel-right-open"></i>' : '<i data-lucide="panel-right-close"></i>';
      D.refreshIcons(btn);
    }
  };
  const openDrawer = (open) => {
    const app = document.getElementById('app');
    const overlay = document.getElementById('sb-overlay');
    app.classList.toggle('sb-open', open);
    overlay.hidden = !open;
    document.body.style.overflow = open ? 'hidden' : '';
  };

  /* ---------- global search ---------- */
  function searchAll(qRaw) {
    const q = D.toLatinDigits(qRaw || '').trim().toLowerCase();
    if (!q) return [];
    const out = [];
    const store = D.store;
    // patients
    store.patients().forEach((p) => {
      const hay = D.toLatinDigits([p.name, p.id, p.phone, p.note].join(' ')).toLowerCase();
      if (hay.includes(q)) out.push({ group: 'بیماران', icon: 'user-round', title: p.name, sub: `${p.id}${p.age ? ' · ' + D.faDigits(p.age) + ' سال' : ''}`, href: '#/patients/' + encodeURIComponent(p.id) });
    });
    // analyses
    store.analyses().forEach((rec) => {
      const a = D.analysisModel.hydrate(rec);
      const p = a.patientId ? store.patient(a.patientId) : null;
      const conds = (a.findings || []).map((f) => D.condName(f.conditionId)).join(' ');
      const hay = D.toLatinDigits([a.id, p ? p.name : '', p ? p.id : '', conds].join(' ')).toLowerCase();
      if (hay.includes(q)) out.push({ group: 'تحلیل‌ها', icon: 'scan-eye', title: `${a.id}${p ? ' — ' + p.name : ''}`, sub: D.fmtJalali(a.createdAt, { short: true }) + (conds ? ' · ' + conds.slice(0, 46) : ''), href: '#/analysis/' + encodeURIComponent(a.id) });
    });
    // conditions → diagnose page
    D.CONDITIONS.forEach((c) => {
      if ((c.fa + ' ' + c.en).toLowerCase().includes(qRaw.trim().toLowerCase()) || D.toLatinDigits(c.fa).includes(q)) {
        out.push({ group: 'بیماری‌ها', icon: c.icon, title: c.fa, sub: c.en + ' — مشاهده در تاریخچه', href: '#/history' });
      }
    });
    // pages
    [[ 'داشبورد', 'dashboard', 'layout-dashboard'], ['تشخیص هوشمند', 'diagnose', 'brain-circuit'], ['تحلیل تصاویر', 'analysis', 'scan-eye'], ['تاریخچه تشخیص‌ها', 'history', 'history'], ['بیماران', 'patients', 'users'], ['گزارش‌های پزشکی', 'reports', 'file-text'], ['تنظیمات', 'settings', 'settings'], ['راهنما', 'help', 'circle-help']]
      .forEach(([title, key, icon]) => { if (title.includes(qRaw.trim()) || key.includes(q)) out.push({ group: 'صفحه‌ها', icon, title, sub: 'رفتن به بخش', href: '#/' + key }); });
    return out.slice(0, 14);
  }

  function renderSearchPop(pop, input) {
    const q = input.value;
    if (!q.trim()) { pop.hidden = true; pop.innerHTML = ''; return; }
    const results = searchAll(q);
    if (!results.length) {
      pop.innerHTML = `<div class="sp-empty">نتیجه‌ای برای «${D.esc(q)}» پیدا نشد.</div>`;
      pop.hidden = false;
      return;
    }
    let html = '', lastGroup = '';
    results.forEach((r) => {
      if (r.group !== lastGroup) { html += `<div class="sp-group">${r.group}</div>`; lastGroup = r.group; }
      html += `<a class="sp-item" href="${r.href}" data-sp-link><i data-lucide="${r.icon}"></i><span class="sp-item-main"><strong>${D.esc(r.title)}</strong><small>${D.esc(r.sub)}</small></span><i data-lucide="arrow-up-right" style="opacity:.5"></i></a>`;
    });
    pop.innerHTML = html;
    pop.hidden = false;
    D.refreshIcons(pop);
    pop.querySelectorAll('[data-sp-link]').forEach((a) => a.addEventListener('click', () => { pop.hidden = true; input.value = ''; }));
  }

  /* ---------- notifications UI ---------- */
  function notifIcon(type) {
    return { analysis: { icon: 'scan-eye', cls: '' }, patients: { icon: 'user-plus', cls: 'is-success' }, system: { icon: 'info', cls: 'is-warn' } }[type] || { icon: 'bell', cls: '' };
  }
  function renderNotifPanel() {
    const panel = document.getElementById('notif-panel');
    const list = D.store.notifications();
    panel.innerHTML = `
      <div class="dd-head"><strong>اعلان‌ها</strong><button class="link-btn small" id="ntf-mark-all" type="button">خواندن همه</button></div>
      <div class="dd-list">
        ${list.length ? list.slice(0, 8).map((n) => {
          const ic = notifIcon(n.type);
          return `<button class="dd-item ${n.read ? '' : 'unread'}" type="button" data-notif="${D.esc(n.id)}">
            <span class="dd-item-icon ${ic.cls}"><i data-lucide="${ic.icon}"></i></span>
            <span class="dd-item-body"><strong>${D.esc(n.title)}</strong><small>${D.esc(n.body || '')} · ${D.relativeTime(n.at)}</small></span>
          </button>`;
        }).join('') : '<div class="dd-empty">اعلانی وجود ندارد.</div>'}
      </div>
      <div class="dd-foot"><a href="#/settings?tab=notifications" class="link-btn small">تنظیمات اعلان‌ها</a></div>`;
    D.refreshIcons(panel);
    const markAll = panel.querySelector('#ntf-mark-all');
    if (markAll) markAll.addEventListener('click', (e) => { e.stopPropagation(); D.store.markAllNotificationsRead(); D.app.refreshNotifUI(); renderNotifPanel(); });
    panel.querySelectorAll('[data-notif]').forEach((btn) => btn.addEventListener('click', () => {
      const n = D.store.notifications().find((x) => x.id === btn.dataset.notif);
      D.store.markNotificationRead(btn.dataset.notif);
      D.app.refreshNotifUI(); renderNotifPanel();
      document.getElementById('notif-panel').hidden = true;
      // smart action: jump to the analysis id inside title if present
      const m = n && /AN-[A-Z0-9]+/.exec(n.title || '');
      if (m && D.store.analysis(m[0])) D.navigate('#/analysis/' + encodeURIComponent(m[0]));
    }));
  }
  function renderUserPanel() {
    const panel = document.getElementById('user-panel');
    const s = D.store.settings().profile;
    panel.innerHTML = `
      <div class="up-head">
        <span class="avatar">${D.esc(D.initials(s.name))}</span>
        <span class="up-head-meta"><strong>${D.esc(s.name)}</strong><small>${D.esc(s.email || '')}</small></span>
      </div>
      <button class="up-item" type="button" data-u="profile"><i data-lucide="user-round"></i>پروفایل و تنظیمات</button>
      <button class="up-item" type="button" data-u="reports"><i data-lucide="file-text"></i>گزارش‌های من</button>
      <button class="up-item" type="button" data-u="theme"><i data-lucide="sun-moon"></i>تغییر پوسته</button>
      <div class="up-sep"></div>
      <button class="up-item danger" type="button" data-u="reset"><i data-lucide="rotate-ccw"></i>بازنشانی تنظیمات رابط</button>`;
    D.refreshIcons(panel);
    panel.querySelector('[data-u="profile"]').addEventListener('click', () => { panel.hidden = true; D.navigate('#/settings?tab=profile'); });
    panel.querySelector('[data-u="reports"]').addEventListener('click', () => { panel.hidden = true; D.navigate('#/reports'); });
    panel.querySelector('[data-u="theme"]').addEventListener('click', () => { D.setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); });
    panel.querySelector('[data-u="reset"]').addEventListener('click', () => {
      panel.hidden = true;
      D.confirm({ title: 'بازنشانی تنظیمات رابط', danger: true, message: 'تنظیمات ظاهری (پوسته، پروفایل، ترجیحات) به حالت پیش‌فرض برمی‌گردد. داده‌های آزمایشی بیماران و تحلیل‌ها در مرورگر دست‌نخورده می‌مانند. ادامه می‌دهید؟', confirmText: 'بازنشانی',
        onConfirm: async () => { const theme = D.store.settings().theme; D.store.resetPrefs(); D.state.history = null; D.state.patients = null; D.setTheme(theme); D.app.refreshUserUI(); D.setDensity(D.store.settings().density); D.navigate(location.hash || '#/dashboard', { force: true }); D.toast('تنظیمات رابط بازنشانی شد', { type: 'success' }); } });
    });
  }

  /* ---------- topbar date ---------- */
  function renderDate() {
    const el = document.getElementById('tb-date-text');
    if (el) el.textContent = D.fmtJalali(new Date(), {});
  }

  /* ---------- router ---------- */
  function parseHash() {
    let h = location.hash || '#/dashboard';
    if (!h.startsWith('#/')) h = '#/dashboard';
    const raw = h.slice(2);
    const [pathPart, queryPart] = raw.split('?');
    const parts = pathPart.split('/').filter(Boolean).map(decodeURIComponent);
    const query = {};
    (queryPart || '').split('&').filter(Boolean).forEach((kv) => { const [k, v] = kv.split('='); query[decodeURIComponent(k)] = decodeURIComponent((v || '').replace(/\+/g, ' ')); });
    return { parts, query };
  }

  function resolveView(parts) {
    const head = parts[0] || 'dashboard';
    if (head === 'patients' && parts[1]) return { name: 'patientProfile', key: 'patientProfile:' + parts[1], params: [parts[1]] };
    const viewName = ROUTES[head];
    if (!viewName) return { name: 'notFound', key: '404', params: parts };
    return { name: viewName, key: viewName + ':' + parts.slice(1).join('/'), params: parts.slice(1) };
  }

  function setActiveNav(name) {
    const map = { dashboard: 'dashboard', diagnose: 'diagnose', analysis: 'analysis', history: 'history', patients: 'patients', patientProfile: 'patients', reports: 'reports', settings: 'settings', help: 'help', notFound: '' };
    const navKey = map[name] || '';
    D.$$('.nav-item').forEach((el) => {
      const active = el.dataset.nav === navKey && navKey !== '';
      el.classList.toggle('active', active);
      if (active) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
    });
  }

  function renderNotFound(root) {
    root.innerHTML = `<div class="view-enter">${D.ui.emptyState({
      icon: 'compass', title: 'صفحه موردنظر پیدا نشد', text: 'نشانی واردشده معتبر نیست. از منوی کناری یک بخش را انتخاب کنید.',
      action: '<a class="btn btn-primary btn-sm" href="#/dashboard"><i data-lucide="layout-dashboard"></i>بازگشت به داشبورد</a>',
    })}</div>`;
    D.refreshIcons(root);
  }

  async function renderRoute(opts) {
    const o = opts || {};
    const sequence = ++renderSequence;
    const { parts, query } = parseHash();
    const route = resolveView(parts);
    const view = D.views[route.name] || null;
    const viewEl = document.getElementById('view');

    // همگام‌سازی کش با سرور پیش از رندر (اگر سرور در دسترس نباشد، کش قبلی نمایش داده می‌شود)
    try {
      const res = await D.store.refresh(false);
      if (!res.ok) showOfflineBanner(); else hideOfflineBanner();
    } catch (e) { /* ignore */ }

    // A later navigation may have completed while the server request was pending.
    if (sequence !== renderSequence) return;

    // cleanup previous view
    if (current.view && typeof current.view.unmount === 'function') { try { current.view.unmount(viewEl); } catch (e) { console.warn(e); } }
    current.cleanupFns.forEach((fn) => { try { fn(); } catch (e) {} });
    current.cleanupFns = [];
    D.charts.destroyAll();

    document.title = `${view ? view.title : 'صفحه یافت نشد'} — DentAI`;
    setActiveNav(route.name);
    // close mobile drawer
    if (isMobile()) openDrawer(false);
    document.getElementById('notif-panel').hidden = true;
    document.getElementById('user-panel').hidden = true;

    if (!view) { renderNotFound(viewEl); current = { view: null, key: route.key, cleanupFns: [], result: null }; if (!o.keepScroll) window.scrollTo(0, 0); return; }

    // context object for render/mount
    const ctx = { params: route.params, query, key: route.key };
    let result = null;
    try {
      result = view.render(viewEl, query, ctx);
      // views either return an HTML string or set viewEl.innerHTML themselves
      if (typeof result === 'string') viewEl.innerHTML = result;
    } catch (e) {
      console.error('[DentAI] render error', e);
      viewEl.innerHTML = `<div class="view-enter">${D.ui.emptyState({ icon: 'triangle-alert', title: 'خطا در نمایش صفحه', text: 'نمایش این بخش ممکن نشد. دوباره تلاش کنید یا به داشبورد برگردید.', action: '<button class="btn btn-primary btn-sm" id="retry-render" type="button">تلاش دوباره</button> <a class="btn btn-secondary btn-sm" href="#/dashboard">داشبورد</a>' })}</div>`;
      const retry = viewEl.querySelector('#retry-render');
      if (retry) retry.addEventListener('click', () => renderRoute({ keepScroll: true }));
      D.refreshIcons(viewEl);
      current = { view: null, key: route.key, cleanupFns: [], result: null };
      return;
    }
    ctx.result = result && typeof result === 'object' ? result : null;
    D.refreshIcons(viewEl);
    current = { view, key: route.key, cleanupFns: [], result };

    // mount after DOM insertion
    requestAnimationFrame(() => {
      if (sequence !== renderSequence) return;
      try {
        if (typeof view.mount === 'function') view.mount(viewEl, query, ctx);
      } catch (e) {
        console.error('[DentAI] mount error', e);
        D.toast('خطا در راه‌اندازی صفحه', { type: 'error', message: e.message });
      }
      D.refreshIcons(viewEl);
    });
    if (!o.keepScroll) window.scrollTo({ top: 0, behavior: 'auto' });
  }

  /* navigate helper that forces re-render even when hash is unchanged */
  D.navigate = function (hash, opts) {
    const o = opts || {};
    const target = hash.startsWith('#') ? hash : '#' + hash;
    if (location.hash === target) {
      if (o.force) renderRoute({ keepScroll: !!o.keepScroll });
    } else {
      location.hash = target; // hashchange handler will render
    }
  };
  // re-render current view in place (used by history filters reset etc.)
  D.renderCurrentView = function (force) { if (force) renderRoute({ keepScroll: true }); };

  /* Keep health checks active without a sidebar status card. */
  async function refreshModelStatus() {
    const h = await D.api.health();
    window.dispatchEvent(new CustomEvent('dentai:health', { detail: h }));
    return h;
  }
  D.app = D.app || {};
  D.app.refreshModelStatus = refreshModelStatus;

  /* ---------- offline banner ---------- */
  function showOfflineBanner() {
    if (document.getElementById('offline-banner')) return;
    const el = document.createElement('div');
    el.id = 'offline-banner';
    el.className = 'offline-banner';
    el.setAttribute('role', 'alert');
    el.innerHTML = '<i data-lucide="wifi-off"></i><span>ارتباط با سرور DentAI برقرار نیست — داده‌های نمایش‌داده‌شده از آخرین همگام‌سازی هستند. اگر در پیش‌نمایش فایل هستید، برنامه را از پیش‌نمایش زندهٔ DentAI باز کنید.</span><button type="button" class="icon-btn btn-sm" id="offline-retry" aria-label="تلاش مجدد"><i data-lucide="refresh-cw"></i></button>';
    document.body.appendChild(el);
    D.refreshIcons(el);
    const retry = el.querySelector('#offline-retry');
    if (retry) retry.addEventListener('click', async () => {
      const res = await D.store.refresh(true);
      if (res.ok) { el.remove(); refreshModelStatus(); D.renderCurrentView(true); D.toast('اتصال برقرار شد', { type: 'success' }); }
      else D.toast('هنوز در دسترس نیست', { type: 'warning', message: res.error || '' });
    });
  }
  function hideOfflineBanner() { const el = document.getElementById('offline-banner'); if (el) el.remove(); }

  /* ---------- boot ---------- */
  function boot() {
    // Remove sidebar footer left behind by older cached markup.
    document.querySelectorAll('#sb-model-card, .sidebar .sb-version, .sidebar .sb-foot').forEach((el) => el.remove());
    D.store.load();
    const s = D.store.settings();

    // theme / density / animations
    const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
    D.setTheme(s.theme || (prefersLight ? 'light' : 'dark'));
    D.setDensity(s.density || 'comfortable');
    document.documentElement.classList.toggle('no-anim', s.animations === false);

    // sidebar collapsed default (desktop only)
    if (s.sidebarCollapsed && window.innerWidth > 1024) setSidebarCollapsed(true);

    // date + user UI
    renderDate();
    D.app.refreshUserUI();
    D.app.refreshNotifUI();
    const checkConnection = async () => {
      const health = await refreshModelStatus();
      if (health && health.ok && D.store.online === false) {
        const res = await D.store.refresh(true);
        if (res.ok) { hideOfflineBanner(); D.renderCurrentView(true); }
      }
    };
    checkConnection();
    setInterval(() => { if (!document.hidden) checkConnection(); }, 10000);
    window.addEventListener('online', checkConnection);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkConnection(); });

    // icons in static shell
    D.refreshIcons(document.body);

    // --- topbar interactions ---
    const btnTheme = document.getElementById('btn-theme');
    btnTheme.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      D.setTheme(next);
    });
    document.getElementById('btn-menu').addEventListener('click', () => openDrawer(!document.getElementById('app').classList.contains('sb-open')));
    document.getElementById('sb-close').addEventListener('click', () => openDrawer(false));
    document.getElementById('sb-overlay').addEventListener('click', () => openDrawer(false));
    document.getElementById('btn-collapse').addEventListener('click', () => {
      const app = document.getElementById('app');
      const collapsed = !app.classList.contains('sb-collapsed');
      setSidebarCollapsed(collapsed);
      D.store.updateSettings({ sidebarCollapsed: collapsed });
    });

    // notifications dropdown
    const notifBtn = document.getElementById('btn-notif');
    const notifPanel = document.getElementById('notif-panel');
    D.bindDropdown(notifBtn, notifPanel, { onOpen: renderNotifPanel });
    // user dropdown
    const userBtn = document.getElementById('btn-user');
    const userPanel = document.getElementById('user-panel');
    D.bindDropdown(userBtn, userPanel, { onOpen: renderUserPanel });

    // global search (desktop + mobile)
    const gs = document.getElementById('global-search');
    const sp = document.getElementById('search-pop');
    const onGs = D.debounce(() => renderSearchPop(sp, gs), 120);
    gs.addEventListener('input', onGs);
    gs.addEventListener('focus', () => { if (gs.value.trim()) renderSearchPop(sp, gs); });
    gs.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { sp.hidden = true; gs.blur(); }
      if (e.key === 'Enter') { const first = sp.querySelector('[data-sp-link]'); if (first) first.click(); }
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('#tb-search')) sp.hidden = true; });

    const mobileSearch = document.getElementById('mobile-search');
    const gsm = document.getElementById('global-search-mobile');
    const spm = document.getElementById('search-pop-mobile');
    document.getElementById('btn-search-mobile').addEventListener('click', () => { mobileSearch.hidden = false; setTimeout(() => gsm.focus(), 30); });
    document.getElementById('btn-search-close').addEventListener('click', () => { mobileSearch.hidden = true; });
    mobileSearch.addEventListener('click', (e) => { if (e.target === mobileSearch) mobileSearch.hidden = true; });
    gsm.addEventListener('input', D.debounce(() => renderSearchPop(spm, gsm), 120));

    // quick action link: if already on diagnose, start new
    document.getElementById('btn-quick-action').addEventListener('click', () => {
      if (location.hash.startsWith('#/diagnose')) { D.state.diagnose = null; renderRoute({}); }
    });

    // keyboard: "/" focuses search, Esc closes overlays
    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
      if (e.key === '/' && !typing) {
        e.preventDefault();
        if (isMobile()) { mobileSearch.hidden = false; gsm.focus(); } else { gs.focus(); gs.select(); }
      }
    });

    // sidebar nav links: if clicking current hash, force re-render
    D.$$('.nav-item').forEach((a) => a.addEventListener('click', (e) => {
      if (a.getAttribute('href') === location.hash) { e.preventDefault(); renderRoute({}); }
      if (isMobile()) openDrawer(false);
    }));

    // window resize: close drawer if returning to desktop
    window.addEventListener('resize', D.debounce(() => {
      if (!isMobile()) openDrawer(false);
    }, 150));

    // routing
    window.addEventListener('hashchange', () => renderRoute({}));
    // default view from settings when opening without an explicit hash
    if (!location.hash || location.hash === '#' || location.hash === '#/') {
      const dv = s.defaultView && ROUTES[s.defaultView] ? s.defaultView : 'dashboard';
      if (dv !== 'dashboard') { history.replaceState(null, '', '#/' + dv); }
    }
    renderRoute({});
  }

  /** add a notification only if its category is enabled in settings */
  D.notify = function (payload) {
    try {
      const prefs = D.store.settings().notifications || {};
      const key = payload.type === 'analysis' ? 'analysis' : payload.type === 'patients' ? 'patients' : 'system';
      if (prefs[key] === false) return null;
    } catch (e) { /* ignore */ }
    const rec = D.store.addNotification(payload);
    if (D.app && D.app.refreshNotifUI) D.app.refreshNotifUI();
    return rec;
  };

  /* ---------- public app helpers ---------- */
  D.app = {
    refreshModelStatus,
    setSidebarCollapsed,
    refreshNotifUI() {
      const badge = document.getElementById('notif-badge');
      const n = D.store.unreadCount();
      if (badge) { badge.hidden = n === 0; badge.textContent = D.faDigits(n); }
    },
    refreshUserUI() {
      const p = D.store.settings().profile;
      const av = document.getElementById('tb-avatar');
      const un = document.getElementById('tb-username');
      if (av) av.textContent = D.initials(p.name);
      if (un) un.textContent = p.name;
    },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
