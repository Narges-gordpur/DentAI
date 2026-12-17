/* =====================================================================
   DentAI — views/settings.js
   تنظیمات: پوسته، پروفایل، اعلان‌ها، رابط کاربری، حریم خصوصی،
   وضعیت سرور و مدل، و مدیریت داده‌ها.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  const TABS = [
    { id: 'appearance', label: 'نمایش و پوسته', icon: 'palette' },
    { id: 'profile', label: 'پروفایل', icon: 'user-round' },
    { id: 'notifications', label: 'اعلان‌ها', icon: 'bell' },
    { id: 'interface', label: 'رابط کاربری', icon: 'sliders-horizontal' },
    { id: 'privacy', label: 'حریم خصوصی و داده', icon: 'shield' },
  ];

  function getTab() { const tab = D.state.settings && D.state.settings.tab; return TABS.some((t) => t.id === tab) ? tab : 'appearance'; }

  function row(text, hint, control) {
    return `<div class="set-row"><div class="set-row-text"><strong>${text}</strong>${hint ? `<small>${hint}</small>` : ''}</div><div class="set-row-ctl">${control}</div></div>`;
  }
  const sw = (id, checked) => `<label class="switch"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''}><span class="switch-ui"></span></label>`;

  function panelHtml(tab, s) {
    if (tab === 'appearance') {
      return `
        <div class="card-head"><h3><i data-lucide="palette"></i>نمایش و پوسته</h3><small>تغییرات بلافاصله اعمال و ذخیره می‌شوند</small></div>
        <div class="card-body">
          <div class="field-label mb-8">پوسته رابط کاربری</div>
          <div class="theme-cards">
            <button type="button" class="theme-card ${s.theme === 'dark' ? 'active' : ''}" data-theme-set="dark" aria-pressed="${s.theme === 'dark'}"><div class="theme-prev dark"></div><span><i data-lucide="moon" style="display:inline-block;vertical-align:-3px;width:14px;height:14px"></i> تیره (پیش‌فرض)</span></button>
            <button type="button" class="theme-card ${s.theme === 'light' ? 'active' : ''}" data-theme-set="light" aria-pressed="${s.theme === 'light'}"><div class="theme-prev light"></div><span><i data-lucide="sun" style="display:inline-block;vertical-align:-3px;width:14px;height:14px"></i> روشن</span></button>
          </div>
          <div class="divider"></div>
          ${row('چگالی نمایش', 'فشرده‌تر کردن فاصله‌ها برای نمایش داده بیشتر در صفحه', `<div class="segmented" id="set-density"><button type="button" data-density="comfortable" class="${s.density === 'comfortable' ? 'active' : ''}">راحت</button><button type="button" data-density="compact" class="${s.density === 'compact' ? 'active' : ''}">فشرده</button></div>`)}
          ${row('انیمیشن‌های رابط', 'ترنزیشن صفحات، نوار تحلیل و میکرو‌انیمیشن‌ها', sw('set-anim', s.animations))}
          ${row('نوار کناری جمع‌شده', 'پیش‌فرض جمع‌بودن منو در دسکتاپ (دکمه بالای سایدبار)', sw('set-sidebar', s.sidebarCollapsed))}
        </div>`;
    }
    if (tab === 'profile') {
      return `
        <div class="card-head"><h3><i data-lucide="user-round"></i>اطلاعات پروفایل</h3><small>فقط در همین مرورگر ذخیره می‌شود و روی گزارش‌ها اثر ندارد</small></div>
        <div class="card-body">
          <form id="set-profile-form" novalidate>
            <div class="form-grid">
              ${D.ui.field({ id: 'sp-name', label: 'نام نمایشی (در رابط کاربری)', value: s.profile.name, required: true })}
              ${D.ui.field({ id: 'sp-role', label: 'نقش', value: s.profile.role })}
              ${D.ui.field({ id: 'sp-email', label: 'ایمیل', type: 'email', value: s.profile.email, attrs: 'dir="ltr"' })}
              ${D.ui.field({ id: 'sp-license', label: 'شماره پروانه', value: s.profile.license, attrs: 'dir="ltr"' })}
            </div>
            <div class="form-actions">
              <button class="btn btn-ghost" type="reset"><i data-lucide="undo-2"></i>بازنشانی</button>
              <button class="btn btn-primary" type="submit"><i data-lucide="save"></i>ذخیره پروفایل</button>
            </div>
          </form>
          <div class="callout callout-info mt-12"><i data-lucide="info"></i><span>این پروفایل فقط برای نمایش در رابط کاربری همین مرورگر است؛ DentAI در این نسخه حساب کاربری و احراز هویت ندارد.</span></div>
        </div>`;
    }
    if (tab === 'notifications') {
      return `
        <div class="card-head"><h3><i data-lucide="bell"></i>اعلان‌ها</h3><small>نمایش نوع اعلان‌ها در همین مرورگر؛ اعلان‌ها در همین مرورگر ذخیره می‌شوند</small></div>
        <div class="card-body">
          ${row('اعلان تکمیل تحلیل', 'پس از هر تحلیل موفق، در زنگ اعلان‌ها نمایش داده شود', sw('ntf-analysis', s.notifications.analysis))}
          ${row('اعلان بیمار جدید', 'هنگام ثبت بیمار جدید', sw('ntf-patients', s.notifications.patients))}
          ${row('پیام‌های سیستم', 'پیام‌های سیستمی و به‌روزرسانی وضعیت مدل', sw('ntf-system', s.notifications.system))}
          <div class="divider"></div>
          <div class="row between wrap gap-8">
            <span class="small muted">اعلان‌های فعلی: ${D.faDigits(D.store.notifications().length)} مورد (${D.faDigits(D.store.unreadCount())} خوانده‌نشده)</span>
            <div class="row gap-8">
              <button class="btn btn-secondary btn-sm" id="ntf-read-all" type="button"><i data-lucide="check-check"></i>خواندن همه</button>
              <button class="btn btn-danger btn-sm" id="ntf-clear" type="button"><i data-lucide="trash-2"></i>پاک کردن همه</button>
            </div>
          </div>
        </div>`;
    }
    if (tab === 'interface') {
      const views = [['dashboard', 'داشبورد'], ['diagnose', 'تشخیص هوشمند'], ['analysis', 'تحلیل تصاویر'], ['history', 'تاریخچه تشخیص‌ها'], ['patients', 'بیماران'], ['reports', 'گزارش‌های پزشکی']];
      return `
        <div class="card-head"><h3><i data-lucide="sliders-horizontal"></i>ترجیحات رابط کاربری</h3></div>
        <div class="card-body">
          ${row('صفحه پیش‌فرض', 'هنگام باز کردن DentAI اولین صفحه‌ای که نمایش داده می‌شود', `<select class="select" id="set-default-view" style="width:auto;min-width:170px">${views.map(([v, l]) => `<option value="${v}" ${s.defaultView === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
          ${row('زبان رابط کاربری', 'در این نسخه فقط فارسی (RTL) پشتیبانی می‌شود', `<span class="badge badge-none"><i data-lucide="globe"></i>فارسی — راست‌به‌چپ</span>`)}
          ${row('واحد نمایش تاریخ', 'تاریخ‌ها به تقویم جلالی نمایش داده می‌شوند', `<span class="badge badge-none"><i data-lucide="calendar-days"></i>جلالی</span>`)}
        </div>`;
    }
    if (tab === 'privacy') {
      const p = s.privacy;
      return `
        <div class="card-head"><h3><i data-lucide="shield"></i>حریم خصوصی و داده‌ها</h3><small>کجا ذخیره می‌شود و چطور مدیریت می‌شود</small></div>
        <div class="card-body">
          <div class="callout callout-info mb-12"><i data-lucide="database"></i><span>بیماران آزمایشی، تحلیل‌ها و تصاویر فقط در همین مرورگر (IndexedDB) ذخیره می‌شوند؛ با پاک‌شدن داده مرورگر ممکن است از بین بروند.</span></div>
          <div class="callout callout-info"><i data-lucide="info"></i><span>خروجی JSON تحلیل شامل تلفن یا ایمیل نیست، اما نام و شناسه بیمار را در بر دارد؛ پیش از اشتراک‌گذاری آن را بررسی کنید.</span></div>
          <div class="divider"></div>
          <div class="callout callout-warn mb-12"><i data-lucide="triangle-alert"></i><span><strong>هشدار:</strong> این نسخه فقط برای داده ساختگی و آموزش است؛ اطلاعات واقعی بیمار وارد نکنید.</span></div>
          <div class="row between wrap gap-8">
            <div><strong style="font-size:13px">پاک کردن اعلان‌ها</strong><div class="small muted-3" style="line-height:1.8">همهٔ اعلان‌های درون‌برنامه‌ای از همین مرورگر حذف می‌شوند. بیماران و تحلیل‌ها دست‌نخورده می‌مانند.</div></div>
            <button class="btn btn-warning" id="priv-clear-notifs" type="button"><i data-lucide="bell-off"></i>پاک کردن اعلان‌ها</button>
          </div>
          <div class="row between wrap gap-8 mt-12">
            <div><strong style="font-size:13px">بازنشانی کامل تنظیمات رابط</strong><div class="small muted-3" style="line-height:1.8">پوسته، پروفایل و ترجیحات این مرورگر به پیش‌فرض برمی‌گردد. داده‌های دیگر این مرورگر دست‌نخورده می‌مانند.</div></div>
            <button class="btn btn-danger" id="priv-reset-all" type="button"><i data-lucide="rotate-ccw"></i>بازنشانی تنظیمات</button>
          </div>
        </div>`;
    }
    return '';
  }

  D.views.settings = {
    title: 'تنظیمات',
    render(root, query) {
      const s = D.store.settings();
      if (query && query.tab && TABS.some((t) => t.id === query.tab)) D.state.settings = { tab: query.tab };
      const tab = getTab();
      return `
      <div class="view-enter">
        ${D.ui.pageHead({ eyebrow: 'پیکربندی', eyebrowIcon: 'settings', title: 'تنظیمات', sub: 'پوسته، پروفایل، اعلان‌ها و حریم خصوصی.' })}
        <div class="set-layout">
          <div class="card set-nav" role="tablist" aria-label="بخش‌های تنظیمات">
            ${TABS.map((t) => `<button type="button" role="tab" aria-selected="${t.id === tab}" class="${t.id === tab ? 'active' : ''}" data-tab="${t.id}"><i data-lucide="${t.icon}"></i>${t.label}</button>`).join('')}
          </div>
          <div class="card set-panel" id="set-panel">${panelHtml(tab, s)}</div>
        </div>
      </div>`;
    },

    mount(root) {
      const refreshPanel = () => {
        const tab = getTab();
        const panel = D.$('#set-panel', root);
        panel.innerHTML = panelHtml(tab, D.store.settings());
        D.refreshIcons(panel);
        root.querySelectorAll('[data-tab]').forEach((b) => { const selected = b.dataset.tab === tab; b.classList.toggle('active', selected); b.setAttribute('aria-selected', String(selected)); });
        bindPanel();
      };
      const save = (patch, msg) => { D.store.updateSettings(patch); if (msg) D.toast(msg, { type: 'success' }); };

      root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { D.state.settings = { tab: b.dataset.tab }; refreshPanel(); }));

      const bindPanel = () => {
        const panel = D.$('#set-panel', root);
        const tab = getTab();
        const s = D.store.settings();

        if (tab === 'appearance') {
          panel.querySelectorAll('[data-theme-set]').forEach((c) => c.addEventListener('click', () => {
            D.setTheme(c.dataset.themeSet);
            save({ theme: c.dataset.themeSet }, 'پوسته تغییر کرد');
            refreshPanel();
          }));
          panel.querySelectorAll('[data-density]').forEach((b) => b.addEventListener('click', () => {
            D.setDensity(b.dataset.density);
            save({ density: b.dataset.density });
            refreshPanel();
          }));
          const anim = panel.querySelector('#set-anim'); if (anim) anim.addEventListener('change', () => { D.store.updateSettings({ animations: anim.checked }); document.documentElement.classList.toggle('no-anim', !anim.checked); });
          const sb = panel.querySelector('#set-sidebar'); if (sb) sb.addEventListener('change', () => { save({ sidebarCollapsed: sb.checked }); D.app.setSidebarCollapsed(sb.checked); });
        }

        if (tab === 'profile') {
          const form = panel.querySelector('#set-profile-form');
          form.addEventListener('submit', (e) => {
            e.preventDefault();
            const ok = D.validateForm(form, [
              { id: 'sp-name', test: (v) => v.length >= 3, message: 'نام نمایشی حداقل ۳ نویسه باشد.' },
              { id: 'sp-email', test: (v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), message: 'ایمیل معتبر نیست.' },
            ]);
            if (!ok) return;
            save({ profile: { name: form.querySelector('#sp-name').value.trim(), role: form.querySelector('#sp-role').value.trim(), email: form.querySelector('#sp-email').value.trim(), license: form.querySelector('#sp-license').value.trim() } }, 'پروفایل ذخیره شد');
            D.app.refreshUserUI();
          });
          form.addEventListener('reset', (e) => { e.preventDefault(); refreshPanel(); });
        }

        if (tab === 'notifications') {
          const map = { 'ntf-analysis': 'analysis', 'ntf-patients': 'patients', 'ntf-system': 'system' };
          Object.keys(map).forEach((id) => {
            const el = panel.querySelector('#' + id);
            if (el) el.addEventListener('change', () => { D.store.updateSettings({ notifications: { [map[id]]: el.checked } }); D.app.refreshNotifUI(); refreshPanel(); });
          });
          const readAll = panel.querySelector('#ntf-read-all');
          if (readAll) readAll.addEventListener('click', () => { D.store.markAllNotificationsRead(); D.app.refreshNotifUI(); refreshPanel(); D.toast('همه اعلان‌ها خوانده شدند', { type: 'success' }); });
          const clear = panel.querySelector('#ntf-clear');
          if (clear) clear.addEventListener('click', () => D.confirm({
            title: 'پاک کردن اعلان‌ها', message: 'همه اعلان‌های درون‌برنامه‌ای از همین مرورگر حذف شوند؟', danger: true, confirmText: 'پاک شود',
            onConfirm: async () => { await D.store.clearNotifications(); D.app.refreshNotifUI(); refreshPanel(); D.toast('اعلان‌ها پاک شدند', { type: 'success' }); },
          }));
        }

        if (tab === 'interface') {
          const dv = panel.querySelector('#set-default-view');
          if (dv) dv.addEventListener('change', () => save({ defaultView: dv.value }, 'صفحه پیش‌فرض ذخیره شد'));

        }

        if (tab === 'privacy') {
          const cn = panel.querySelector('#priv-clear-notifs');
          if (cn) cn.addEventListener('click', () => D.confirm({
            title: 'پاک کردن اعلان‌ها', danger: true, confirmText: 'پاک شود',
            message: 'همهٔ اعلان‌های درون‌برنامه‌ای از همین مرورگر حذف شوند؟',
            onConfirm: async () => { await D.store.clearNotifications(); D.app.refreshNotifUI(); refreshPanel(); D.toast('اعلان‌ها پاک شدند', { type: 'success' }); },
          }));
          const rst = panel.querySelector('#priv-reset-all');
          if (rst) rst.addEventListener('click', () => D.confirm({
            title: 'بازنشانی تنظیمات رابط', danger: true, confirmText: 'بازنشانی', icon: 'rotate-ccw',
            message: 'پوسته، پروفایل و ترجیحات این مرورگر به پیش‌فرض برمی‌گردد. داده‌های بیماران و تحلیل‌ها در همین مرورگر دست‌نخورده می‌مانند. ادامه می‌دهید؟',
            onConfirm: async () => {
              const theme = D.store.settings().theme;
              D.store.resetPrefs();
              D.setTheme(theme);
              D.app.refreshUserUI();
              D.toast('تنظیمات رابط بازنشانی شد', { type: 'success' });
              refreshPanel();
            },
          }));
        }

      };

      bindPanel();
    },
  };
})();
