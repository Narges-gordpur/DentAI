/* =====================================================================
   DentAI — views/patients.js
   مدیریت بیماران: فهرست با جستجو، ثبت بیمار جدید (فرم با اعتبارسنجی)،
   صفحه پروفایل بیمار با سوابق تحلیل و افزودن تحلیل جدید.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  /* ---------- shared: patient form modal ---------- */
  D.openPatientModal = function (opts) {
    const o = Object.assign({ patient: null, onSaved: null }, opts || {});
    const p = o.patient || {};
    const isEdit = !!o.patient;
    const body = `
      <form id="pat-form" novalidate>
        <div class="form-grid">
          ${D.ui.field({ id: 'pf-name', label: 'نام و نام خانوادگی', required: true, value: p.name || '', placeholder: 'مثلاً: آرش رضایی', span: true })}
          ${D.ui.field({ id: 'pf-age', label: 'سن', type: 'text', value: p.age !== undefined && p.age !== null ? p.age : '', placeholder: 'مثلاً: ۳۴', attrs: 'inputmode="numeric" dir="ltr" autocomplete="off"' })}
          ${D.ui.field({ id: 'pf-gender', label: 'جنسیت (اختیاری)', type: 'select', value: p.gender || '', options: [{ value: '', label: '— انتخاب نشده —' }, { value: 'مرد', label: 'مرد' }, { value: 'زن', label: 'زن' }] })}
          ${D.ui.field({ id: 'pf-phone', label: 'شماره تماس', value: p.phone || '', placeholder: '09xxxxxxxxx', attrs: 'dir="ltr" inputmode="tel"', hint: '۱۱ رقم، شروع با ۰۹' })}
          ${D.ui.field({ id: 'pf-email', label: 'ایمیل (اختیاری)', type: 'email', value: p.email || '', placeholder: 'name@example.com', attrs: 'dir="ltr"' })}
          ${D.ui.field({ id: 'pf-note', label: 'یادداشت پزشکی', type: 'textarea', value: p.note && p.note !== '—' ? p.note : '', placeholder: 'سابقه، حساسیت‌ها، شکایت اصلی بیمار…', span: true, rows: 3 })}
        </div>
        <div class="callout callout-info mt-12">
          <i data-lucide="shield-check"></i>
          <span>اطلاعات در همین مرورگر ذخیره می‌شود؛ با پاک‌شدن داده مرورگر ممکن است حذف شود. اطلاعات واقعی بیمار وارد نکنید.</span>
        </div>
      </form>`;

    const entry = D.modal.open({
      title: isEdit ? 'ویرایش پرونده بیمار' : 'ثبت بیمار جدید',
      icon: 'user-plus',
      size: 'lg',
      body,
      footer: `<button class="btn btn-ghost" type="button" data-act="cancel">انصراف</button>
               <button class="btn btn-primary" type="button" data-act="save"><i data-lucide="save"></i>${isEdit ? 'ذخیره تغییرات' : 'ثبت بیمار'}</button>`,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#pat-form');
        const doSave = async () => {
          const name = form.querySelector('#pf-name').value.trim();
          const ageRaw = D.toLatinDigits(form.querySelector('#pf-age').value.trim());
          const phone = D.toLatinDigits(form.querySelector('#pf-phone').value.trim());
          const email = form.querySelector('#pf-email').value.trim();
          const ok = D.validateForm(form, [
            { id: 'pf-name', test: (v) => v.length >= 3, message: 'نام بیمار را کامل وارد کنید (حداقل ۳ نویسه).' },
            { id: 'pf-age', test: (v) => v !== '' && Number(D.toLatinDigits(v)) >= 1 && Number(D.toLatinDigits(v)) <= 120, message: 'سن باید بین ۱ تا ۱۲۰ سال باشد.' },
            { id: 'pf-phone', test: (v) => v === '' || /^09\d{9}$/.test(D.toLatinDigits(v)), message: 'شماره تماس باید ۱۱ رقم و با ۰۹ شروع شود.' },
            { id: 'pf-email', test: (v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), message: 'قالب ایمیل معتبر نیست.' },
          ]);
          if (!ok) return;
          const payload = {
            name, age: Number(ageRaw),
            gender: form.querySelector('#pf-gender').value || '',
            phone, email,
            note: form.querySelector('#pf-note').value.trim() || '',
          };
          const saveBtn = modalEl.querySelector('[data-act="save"]');
          saveBtn.classList.add('is-loading');
          let saved;
          try {
            if (isEdit) saved = await D.store.updatePatient(o.patient.id, payload);
            else saved = await D.store.addPatient(payload);
          } catch (e) {
            saveBtn.classList.remove('is-loading');
            // نمایش خطاهای اعتبارسنجی سرور روی فیلدها
            const errs = e && e.payload && e.payload.errors ? e.payload.errors : null;
            if (errs) {
              Object.keys(errs).forEach((k) => {
                const f = form.querySelector('#pf-' + k);
                if (f) { f.classList.add('is-invalid'); f.setAttribute('aria-invalid', 'true'); }
              });
            }
            D.toast('ثبت بیمار ناموفق بود', { type: 'error', message: (e && e.message) || 'خطای ذخیره‌سازی مرورگر', duration: 6000 });
            return;
          }
          saveBtn.classList.remove('is-loading');
          close('saved');
          D.toast(isEdit ? 'پرونده بیمار به‌روزرسانی شد' : 'بیمار جدید ثبت شد', { type: 'success', message: `${saved.name} — ${saved.id}` });
          if (o.onSaved) o.onSaved(saved);
        };
        modalEl.querySelector('[data-act="save"]').addEventListener('click', doSave);
        modalEl.querySelector('[data-act="cancel"]').addEventListener('click', () => close());
        form.addEventListener('submit', (e) => { e.preventDefault(); doSave(); });
        form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); doSave(); } });
      },
    });
    return entry;
  };

  /* ---------- patients list ---------- */
  function listHtml() {
    const st = D.state.patients || (D.state.patients = { q: '', sort: 'recent' });
    const q = D.toLatinDigits(st.q || '').trim().toLowerCase();
    let list = D.store.patients().map((p) => ({ p, n: D.store.patientAnalyses(p.id).length, last: D.store.patientAnalyses(p.id)[0] }));
    if (q) list = list.filter(({ p }) => [p.name, p.id, p.phone || '', p.note || ''].join(' ').toLowerCase().includes(q) || D.toLatinDigits(p.id).toLowerCase().includes(q));
    list.sort((a, b) => st.sort === 'name' ? a.p.name.localeCompare(b.p.name, 'fa') : st.sort === 'analyses' ? b.n - a.n : new Date(b.p.createdAt) - new Date(a.p.createdAt));

    if (!list.length) {
      return D.ui.emptyState({
        icon: 'users', title: D.store.patients().length ? 'بیماری با این مشخصات پیدا نشد' : 'هنوز بیماری ثبت نشده است',
        text: D.store.patients().length ? 'عبارت جستجو را تغییر دهید.' : 'اولین بیمار را ثبت کنید تا بتوانید تحلیل‌ها را به پرونده او متصل کنید.',
        action: '<button class="btn btn-primary btn-sm" id="pat-add-empty" type="button"><i data-lucide="user-plus"></i>ثبت بیمار جدید</button>',
      });
    }
    return `<div class="pat-grid">
      ${list.map(({ p, n, last }) => `
        <article class="card card-hover pat-card" tabindex="0" role="link" aria-label="پرونده ${D.esc(p.name)}" data-patient="${D.esc(p.id)}">
          <div class="pat-top">
            ${D.ui.avatar(p.name, 'lg', 'width:46px;height:46px;border-radius:14px;font-size:15px')}
            <div class="pat-name"><strong>${D.esc(p.name)}</strong><small>${D.esc(p.id)}</small></div>
            ${p.gender ? `<span class="badge badge-none">${D.esc(p.gender)}</span>` : ''}
          </div>
          <div class="pat-meta">
            <span><i data-lucide="cake"></i>${D.faDigits(p.age)} سال</span>
            ${p.phone ? `<span><i data-lucide="phone"></i><bdi dir="ltr">${D.esc(p.phone)}</bdi></span>` : ''}
          </div>
          <div class="pat-foot">
            <span class="pf-left"><i data-lucide="scan-eye"></i>${D.faDigits(n)} تحلیل · ${last ? 'آخرین: ' + D.relativeTime(last.createdAt) : 'بدون تحلیل'}</span>
            <span class="btn btn-ghost btn-sm" style="pointer-events:none">پرونده<i data-lucide="chevron-left"></i></span>
          </div>
        </article>`).join('')}
    </div>`;
  }

  D.views.patients = {
    title: 'بیماران',
    render() {
      const total = D.store.patients().length;
      const withAnalyses = D.store.patients().filter((p) => D.store.patientAnalyses(p.id).length).length;
      return `
      <div class="view-enter">
        ${D.ui.pageHead({
          eyebrow: 'پرونده‌ها', eyebrowIcon: 'users', title: 'مدیریت بیماران',
          sub: 'پرونده‌های بیماران ثبت‌شده در همین مرورگر، سوابق تحلیل و دسترسی سریع به تحلیل جدید برای هر بیمار.',
          actions: `<button class="btn btn-primary" id="pat-add" type="button"><i data-lucide="user-plus"></i>ثبت بیمار جدید</button>`,
        })}
        <div class="hist-summary patients-summary">
          <div class="card hs-card"><span class="act-ico"><i data-lucide="users"></i></span><div><strong id="pat-total">${D.num(total)}</strong><small>بیمار ثبت‌شده</small></div></div>
          <div class="card hs-card"><span class="act-ico green"><i data-lucide="scan-eye"></i></span><div><strong id="pat-with-analyses">${D.num(withAnalyses)}</strong><small>دارای حداقل یک تحلیل</small></div></div>
          <div class="card hs-card"><span class="act-ico violet" style="background:rgba(139,92,246,.14);color:#a78bfa"><i data-lucide="cpu"></i></span><div><strong>YOLO11</strong><small>تحلیل با مدل آموزش‌دیده</small></div></div>
        </div>
        <div class="card filters-bar">
          <div class="filters-row">
            <div class="search-box">
              <i data-lucide="search"></i>
              <input class="input" id="pat-q" type="search" placeholder="جستجو: نام، شناسه بیمار، شماره تماس…" value="${D.esc((D.state.patients && D.state.patients.q) || '')}" aria-label="جستجوی بیمار">
            </div>
            <select class="select" id="pat-sort" aria-label="مرتب‌سازی بیماران">
              <option value="recent">جدیدترین</option>
              <option value="name">نام (الفبا)</option>
              <option value="analyses">بیشترین تحلیل</option>
            </select>
            <span class="small muted-3" style="margin-inline-start:auto"><i data-lucide="info" style="width:13px;height:13px;display:inline-block;vertical-align:-2px"></i> روی هر کارت کلیک کنید تا پرونده باز شود.</span>
          </div>
        </div>
        <div id="pat-list">${listHtml()}</div>
      </div>`;
    },

    mount(root, query) {
      const st = D.state.patients || (D.state.patients = { q: '', sort: 'recent' });
      const refresh = () => {
        const box = D.$('#pat-list', root);
        if (!box) return;
        box.innerHTML = listHtml();
        const total = root.querySelector('#pat-total');
        const withAnalyses = root.querySelector('#pat-with-analyses');
        if (total) total.textContent = D.num(D.store.patients().length);
        if (withAnalyses) withAnalyses.textContent = D.num(D.store.patients().filter((p) => D.store.patientAnalyses(p.id).length).length);
        D.refreshIcons(box);
        bindCards();
      };
      const bindCards = () => {
        D.$$('[data-patient]', root).forEach((card) => {
          const go = () => D.navigate('#/patients/' + encodeURIComponent(card.dataset.patient));
          card.addEventListener('click', go);
          card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
        });
        const emptyBtn = root.querySelector('#pat-add-empty');
        if (emptyBtn) emptyBtn.addEventListener('click', openAdd);
      };
      const openAdd = () => D.openPatientModal({ onSaved: () => refresh() });

      D.$('#pat-add', root).addEventListener('click', openAdd);
      const qInput = D.$('#pat-q', root);
      qInput.addEventListener('input', D.debounce(() => { st.q = qInput.value; refresh(); }, 200));
      const sortSel = D.$('#pat-sort', root);
      sortSel.value = st.sort;
      sortSel.addEventListener('change', () => { st.sort = sortSel.value; refresh(); });
      bindCards();

      if (query && query.new) {
        history.replaceState(null, '', '#/patients');
        setTimeout(openAdd, 250);
      }
    },
  };

  /* =====================================================================
     PATIENT PROFILE  #/patients/P-1042
     ===================================================================== */
  D.views.patientProfile = {
    title: 'پرونده بیمار',
    render(root, query, ctx) {
      const id = (ctx && ctx.params && ctx.params[0]) || (query && query.id);
      const p = id ? D.store.patient(decodeURIComponent(id)) : null;
      if (!p) {
        root.innerHTML = `<div class="view-enter">${D.ui.emptyState({ icon: 'user-x', title: 'بیمار یافت نشد', text: 'شناسه بیمار در این مرورگر یافت نشد.', action: '<a class="btn btn-primary btn-sm" href="#/patients"><i data-lucide="users"></i>بازگشت به فهرست بیماران</a>' })}</div>`;
        D.refreshIcons(root);
        return;
      }
      const analyses = D.store.patientAnalyses(p.id).map((r) => D.analysisModel.hydrate(r));
      const highCount = analyses.filter((a) => D.analysisModel.overallLevel(a.findings) === 'high').length;
      const toothMap = {};
      analyses.forEach((a) => (a.findings || []).forEach((f) => (f.teeth || []).forEach((t) => {
        if (!toothMap[t]) toothMap[t] = [];
        toothMap[t].push({ conditionId: f.conditionId, risk: f.risk, confidence: f.confidence, analysisId: a.id });
      })));

      root.innerHTML = `
      <div class="view-enter">
        <div class="row between wrap mb-16">
          <a class="btn btn-ghost btn-sm" href="#/patients"><i data-lucide="arrow-right"></i>بازگشت به بیماران</a>
          <div class="row wrap gap-8">
            <button class="btn btn-secondary btn-sm" id="pp-edit" type="button"><i data-lucide="square-pen"></i>ویرایش پرونده</button>
            <button class="btn btn-danger btn-sm" id="pp-delete" type="button"><i data-lucide="trash-2"></i>حذف بیمار</button>
            <a class="btn btn-primary btn-sm" id="pp-new-analysis" href="#/diagnose?patient=${encodeURIComponent(p.id)}"><i data-lucide="image-plus"></i>تحلیل جدید برای این بیمار</a>
          </div>
        </div>

        <div class="card profile-head mb-16">
          ${D.ui.avatar(p.name, 'lg', 'width:72px;height:72px;border-radius:22px;font-size:24px')}
          <div class="profile-id grow">
            <h2>${D.esc(p.name)}</h2>
            <div class="pid">${D.esc(p.id)} · ثبت‌شده از ${D.fmtJalali(p.createdAt, {})}</div>
            <div class="profile-chips">
              <span class="profile-chip"><i data-lucide="cake"></i>${D.faDigits(p.age)} سال</span>
              ${p.gender ? `<span class="profile-chip"><i data-lucide="user-round"></i>${D.esc(p.gender)}</span>` : ''}
              ${p.phone ? `<span class="profile-chip"><i data-lucide="phone"></i><bdi dir="ltr">${D.esc(p.phone)}</bdi></span>` : ''}
              ${p.email ? `<span class="profile-chip"><i data-lucide="mail"></i><bdi dir="ltr">${D.esc(p.email)}</bdi></span>` : ''}
              <span class="profile-chip"><i data-lucide="scan-eye"></i>${D.faDigits(analyses.length)} تحلیل</span>
              ${highCount ? `<span class="profile-chip" style="color:var(--danger-text);border-color:rgba(239,68,68,.3)"><i data-lucide="triangle-alert"></i>${D.faDigits(highCount)} تحلیل پرخطر</span>` : ''}
            </div>
          </div>
        </div>

        <div class="profile-grid">
          <div class="dash-col">
            <div class="card">
              <div class="card-head"><h3><i data-lucide="id-card"></i>اطلاعات پرونده</h3></div>
              <div class="card-body">
                <div class="info-list">
                  <div class="info-row"><span class="il"><i data-lucide="hash"></i>شناسه بیمار</span><span class="iv ltr">${D.esc(p.id)}</span></div>
                  <div class="info-row"><span class="il"><i data-lucide="user-round"></i>نام کامل</span><span class="iv">${D.esc(p.name)}</span></div>
                  <div class="info-row"><span class="il"><i data-lucide="cake"></i>سن</span><span class="iv">${D.faDigits(p.age)} سال</span></div>
                  <div class="info-row"><span class="il"><i data-lucide="user-round"></i>جنسیت</span><span class="iv">${D.esc(p.gender || '—')}</span></div>
                  <div class="info-row"><span class="il"><i data-lucide="phone"></i>تماس</span><span class="iv ltr">${D.esc(p.phone || '—')}</span></div>
                  <div class="info-row"><span class="il"><i data-lucide="mail"></i>ایمیل</span><span class="iv ltr">${D.esc(p.email || '—')}</span></div>
                  <div class="info-row"><span class="il"><i data-lucide="calendar-days"></i>تاریخ ثبت</span><span class="iv">${D.fmtJalali(p.createdAt, {})}</span></div>
                </div>
                <div class="divider"></div>
                <div class="field-label mb-8"><i data-lucide="sticky-note" style="width:14px;height:14px"></i>یادداشت پزشکی</div>
                <p class="small muted" style="line-height:1.95">${D.esc(p.note && p.note !== '—' ? p.note : 'یادداشتی ثبت نشده است.')}</p>
                <div class="callout callout-info mt-12">
                  <i data-lucide="database"></i>
                  <span>این پرونده فقط در همین مرورگر ذخیره شده است.</span>
                </div>
              </div>
            </div>

            <div class="card">
              <div class="card-head"><h3><i data-lucide="grid-3x3"></i>نقشه دندان‌های بیمار</h3><small>بر پایه همه تحلیل‌های پرونده</small></div>
              <div id="pp-chart"></div>
            </div>
          </div>

          <div class="dash-col">
            <div class="card">
              <div class="card-head"><h3><i data-lucide="history"></i>سوابق تحلیل</h3><small>${D.faDigits(analyses.length)} تحلیل</small></div>
              ${analyses.length ? `<div class="activity-list">
                ${analyses.map((a) => {
                  const lv = D.analysisModel.overallLevel(a.findings);
                  const icoCls = lv === 'high' ? 'red' : lv === 'med' ? 'amber' : lv === 'low' ? 'green' : '';
                  const conds = [...new Set((a.findings || []).map((f) => D.condName(f.conditionId)))].slice(0, 3);
                  return `<div class="activity-item" style="cursor:pointer" data-go-analysis="${D.esc(a.id)}" role="link" tabindex="0">
                    <span class="act-ico ${icoCls}"><i data-lucide="scan-line"></i></span>
                    <span class="act-body">
                      <strong><span class="ltr">${D.esc(a.id)}</span> — ${D.fmtJalali(a.createdAt, { short: true })}</strong>
                      <small>${conds.length ? D.esc(conds.join('، ')) : 'بدون یافته'} · ${D.relativeTime(a.createdAt)}</small>
                    </span>
                    ${D.ui.riskBadge(lv, { short: true })}
                    <i data-lucide="chevron-left" style="color:var(--text-3)"></i>
                  </div>`;
                }).join('')}
              </div>
              <div class="card-foot">
                <a class="btn btn-secondary btn-sm btn-block" href="#/diagnose?patient=${encodeURIComponent(p.id)}"><i data-lucide="plus"></i>افزودن تحلیل جدید به این پرونده</a>
              </div>` : D.ui.emptyState({ icon: 'scan-line', title: 'تحلیلی برای این بیمار ثبت نشده', text: 'با دکمه زیر اولین تحلیل را به پرونده اضافه کنید.', action: `<a class="btn btn-primary btn-sm" href="#/diagnose?patient=${encodeURIComponent(p.id)}"><i data-lucide="image-plus"></i>شروع تحلیل برای ${D.esc(p.name)}</a>` })}
            </div>

            <div class="card card-pad" id="pp-tooth-panel">
              ${D.dentalChart.panelHtml(null, toothMap, {})}
            </div>
          </div>
        </div>
      </div>`;

      D.refreshIcons(root);
      return { p, analyses, toothMap };
    },

    mount(root, query, ctx) {
      const state = ctx && ctx.result;
      if (!state) return;
      const { p, toothMap } = state;

      const chartHost = D.$('#pp-chart', root);
      if (chartHost) {
        const panel = D.$('#pp-tooth-panel', root);
        D.dentalChart.mount(chartHost, {
          onSelect: (fdi) => {
            if (panel) { panel.innerHTML = D.dentalChart.panelHtml(fdi, toothMap, {}); D.refreshIcons(panel); }
          },
        });
      }

      D.$$('[data-go-analysis]', root).forEach((el) => {
        const go = () => D.navigate('#/analysis/' + encodeURIComponent(el.dataset.goAnalysis));
        el.addEventListener('click', go);
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      });

      D.$('#pp-edit', root).addEventListener('click', () => {
        D.openPatientModal({ patient: p, onSaved: () => { D.navigate('#/patients/' + encodeURIComponent(p.id), { force: true }); } });
      });

      D.$('#pp-delete', root).addEventListener('click', () => {
        const n = D.store.patientAnalyses(p.id).length;
        D.confirm({
          title: 'حذف پرونده بیمار', danger: true, confirmText: 'حذف کامل پرونده', cancelText: 'انصراف',
          message: `آیا از حذف پرونده <strong>${D.esc(p.name)}</strong> اطمینان دارید؟ ${n ? `همچنین ${D.faDigits(n)} تحلیل مرتبط با این بیمار نیز حذف می‌شود.` : ''} این عملیات قابل بازگشت نیست.`,
          onConfirm: async () => {
            try { await D.store.deletePatient(p.id); } catch (e) { D.toast('حذف ناموفق بود', { type: 'error', message: e.message || 'خطای ذخیره‌سازی مرورگر' }); return; }
            D.toast('پرونده بیمار حذف شد', { type: 'success' });
            D.navigate('#/patients', { force: true });
          },
        });
      });
    },
  };
})();
