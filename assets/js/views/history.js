/* =====================================================================
   DentAI — views/history.js
   تاریخچه تشخیص‌ها: جستجو، فیلتر سطح خطر/وضعیت/بازه زمانی، مرتب‌سازی،
   صفحه‌بندی، مشاهده جزئیات، خروجی گزارش و حذف.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  const PAGE_SIZE = 8;

  function getFilters() {
    if (!D.state.history) {
      D.state.history = { q: '', risk: '', status: '', from: '', to: '', range: '', sort: 'newest', page: 1 };
    }
    return D.state.history;
  }

  function toDateInput(d) { return d.toISOString().slice(0, 10); }

  function inRange(date, f) {
    if (f.range === '7d') return date >= new Date(Date.now() - 7 * 86400000);
    if (f.range === '30d') return date >= new Date(Date.now() - 30 * 86400000);
    if (f.range === '90d') return date >= new Date(Date.now() - 90 * 86400000);
    if (f.from) { const from = new Date(f.from + 'T00:00:00'); if (date < from) return false; }
    if (f.to) { const to = new Date(f.to + 'T23:59:59'); if (date > to) return false; }
    return true;
  }

  function applyFilters() {
    const f = getFilters();
    const store = D.store;
    const q = D.toLatinDigits(f.q || '').trim().toLowerCase();
    let rows = store.analyses().map((rec) => {
      const a = D.analysisModel.hydrate(rec);
      return { rec, a, patient: a.patientId ? store.patient(a.patientId) : null, date: new Date(a.createdAt) };
    });
    if (q) {
      rows = rows.filter(({ a, patient }) => {
        const hay = [a.id, patient ? patient.name : '', patient ? patient.id : '', ...(a.findings || []).map((x) => D.condName(x.conditionId))].join(' ').toLowerCase();
        return D.toLatinDigits(hay).includes(q) || hay.includes(f.q.trim().toLowerCase());
      });
    }
    if (f.risk) rows = rows.filter(({ a }) => D.analysisModel.overallLevel(a.findings) === f.risk);
    if (f.status) rows = rows.filter(({ a }) => (a.status || 'completed') === f.status);
    if (f.range || f.from || f.to) rows = rows.filter(({ date }) => inRange(date, f));
    rows.sort((x, y) => f.sort === 'newest' ? y.date - x.date : x.date - y.date);
    return rows;
  }

  function condChips(a) {
    const ids = [...new Set((a.findings || []).map((f) => f.conditionId))];
    if (!ids.length) return `<span class="muted-3 small">بدون یافته</span>`;
    const show = ids.slice(0, 2);
    return `<div class="conds-cell">${show.map((id) => `<span class="cond-mini">${D.esc(D.condName(id))}</span>`).join('')}${ids.length > 2 ? `<span class="cond-mini more">+${D.faDigits(ids.length - 2)}</span>` : ''}</div>`;
  }

  function rowsHtml(rows) {
    if (!rows.length) {
      return D.ui.emptyState({
        icon: 'search-x', title: 'نتیجه‌ای یافت نشد',
        text: 'با فیلترهای فعلی تحلیلی پیدا نشد. عبارت جستجو یا فیلترها را تغییر دهید.',
        action: '<button class="btn btn-secondary btn-sm" id="hist-clear-filters" type="button"><i data-lucide="eraser"></i>پاک کردن فیلترها</button>',
      });
    }
    return `<div class="table-wrap"><table class="table">
      <thead><tr>
        <th>بیمار</th><th>تاریخ تحلیل</th><th>یافته‌های شناسایی‌شده توسط مدل</th><th>سطح خطر</th><th>وضعیت</th><th style="text-align:end">عملیات</th>
      </tr></thead>
      <tbody>
        ${rows.map(({ a, patient }) => {
          const lv = D.analysisModel.overallLevel(a.findings);
          return `<tr data-row="${D.esc(a.id)}">
            <td>
              <div class="cell-main">
                ${D.ui.avatar(patient ? patient.name : 'ناشناس', 'sm')}
                <div>
                  <span class="cell-title">${D.esc(patient ? patient.name : 'بدون بیمار')}</span>
                  <span class="cell-sub"><span class="ltr">${D.esc(a.id)}</span>${patient ? ` · <span class="ltr">${D.esc(patient.id)}</span>` : ''}</span>
                </div>
              </div>
            </td>
            <td><span class="cell-title">${D.fmtJalali(a.createdAt, { short: true })}</span><span class="cell-sub">${D.relativeTime(a.createdAt)}</span></td>
            <td>${condChips(a)}</td>
            <td>${D.ui.riskPill(lv)}</td>
            <td>${(() => { const s = D.analysisModel.STATUS[a.status || 'completed'] || D.analysisModel.STATUS.completed; return `<span class="badge ${s.cls}"><i data-lucide="${s.icon}"></i>${s.fa}</span>`; })()}</td>
            <td style="text-align:end;white-space:nowrap">
              <a class="btn btn-secondary btn-sm" href="#/analysis/${encodeURIComponent(a.id)}"><i data-lucide="eye"></i>جزئیات</a>
              <button class="icon-btn btn-sm" type="button" data-act="export" data-id="${D.esc(a.id)}" title="خروجی گزارش (JSON)" aria-label="خروجی گزارش"><i data-lucide="file-down"></i></button>
              <button class="icon-btn btn-sm" type="button" data-act="delete" data-id="${D.esc(a.id)}" title="حذف تحلیل" aria-label="حذف تحلیل" style="color:var(--danger-text)"><i data-lucide="trash-2"></i></button>
            </td>
          </tr>`;
        }).join('')}
      </tbody>
    </table></div>`;
  }

  function paginationHtml(total, page) {
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (pages <= 1) return '';
    const btn = (p, label, disabled, active) => `<button type="button" class="page-btn ${active ? 'active' : ''}" data-page="${p}" ${disabled ? 'disabled' : ''}>${label}</button>`;
    let html = btn(page - 1, '<i data-lucide="chevron-right"></i>', page <= 1, false);
    for (let p = 1; p <= pages; p++) {
      if (pages > 7 && p > 2 && p < pages - 1 && Math.abs(p - page) > 1) {
        if (p === 3 || p === pages - 2) html += `<span class="page-btn" style="pointer-events:none">…</span>`;
        continue;
      }
      html += btn(p, D.faDigits(p), false, p === page);
    }
    html += btn(page + 1, '<i data-lucide="chevron-left"></i>', page >= pages, false);
    return `<div class="pagination">${html}</div>`;
  }

  function tableAreaHtml() {
    const f = getFilters();
    const rows = applyFilters();
    const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    if (f.page > pages) f.page = pages;
    const slice = rows.slice((f.page - 1) * PAGE_SIZE, f.page * PAGE_SIZE);
    return `
      <div class="results-info">
        <span>نمایش <b>${D.faDigits(slice.length)}</b> از <b>${D.faDigits(rows.length)}</b> تحلیل${rows.length !== D.store.analyses().length ? ` (از مجموع ${D.faDigits(D.store.analyses().length)})` : ''}</span>
        <span class="badge badge-low"><i data-lucide="cpu"></i>خروجی مدل YOLO11</span>
      </div>
      <div id="hist-table">${rowsHtml(slice)}</div>
      ${paginationHtml(rows.length, f.page)}`;
  }

  D.views.history = {
    title: 'تاریخچه تشخیص‌ها',

    render() {
      const f = getFilters();
      const store = D.store;
      const all = store.analyses().map((r) => D.analysisModel.hydrate(r));
      const thisWeek = all.filter((a) => new Date(a.createdAt) >= new Date(Date.now() - 7 * 86400000)).length;
      const high = all.filter((a) => D.analysisModel.overallLevel(a.findings) === 'high').length;
      const follow = all.filter((a) => a.status === 'review').length;

      return `
      <div class="view-enter">
        ${D.ui.pageHead({
          eyebrow: 'سوابق', eyebrowIcon: 'history', title: 'تاریخچه تشخیص‌ها',
          sub: 'همه تحلیل‌های ذخیره‌شده در همین مرورگر — قابل جستجو، فیلتر، مشاهده جزئیات و خروجی گرفتن.',
          actions: `<a class="btn btn-primary" href="#/diagnose"><i data-lucide="plus"></i>تحلیل جدید</a>`,
        })}

        <div class="hist-summary">
          <div class="card hs-card"><span class="act-ico"><i data-lucide="scan-eye"></i></span><div><strong>${D.num(all.length)}</strong><small>کل تحلیل‌ها</small></div></div>
          <div class="card hs-card"><span class="act-ico green"><i data-lucide="calendar-days"></i></span><div><strong>${D.num(thisWeek)}</strong><small>۷ روز گذشته</small></div></div>
          <div class="card hs-card"><span class="act-ico red"><i data-lucide="triangle-alert"></i></span><div><strong>${D.num(high)}</strong><small>دارای یافته پرخطر</small></div></div>
          <div class="card hs-card"><span class="act-ico amber"><i data-lucide="eye"></i></span><div><strong>${D.num(follow)}</strong><small>نیازمند بازبینی</small></div></div>
        </div>

        <div class="card filters-bar">
          <div class="filters-row">
            <div class="search-box">
              <i data-lucide="search"></i>
              <input class="input" id="hist-q" type="search" placeholder="جستجو: نام بیمار، شناسه تحلیل، بیماری…" value="${D.esc(f.q)}" aria-label="جستجو در تاریخچه">
            </div>
            <select class="select" id="hist-risk" aria-label="فیلتر سطح خطر">
              <option value="">همه سطوح خطر</option>
              <option value="high" ${f.risk === 'high' ? 'selected' : ''}>خطر بالا</option>
              <option value="med" ${f.risk === 'med' ? 'selected' : ''}>خطر متوسط</option>
              <option value="low" ${f.risk === 'low' ? 'selected' : ''}>خطر کم</option>
            </select>
            <select class="select" id="hist-status" aria-label="فیلتر وضعیت">
              <option value="">همه وضعیت‌ها</option>
              <option value="completed" ${f.status === 'completed' ? 'selected' : ''}>تکمیل‌شده</option>
              <option value="review" ${f.status === 'review' ? 'selected' : ''}>نیازمند بازبینی</option>
            </select>
            <select class="select" id="hist-sort" aria-label="مرتب‌سازی">
              <option value="newest" ${f.sort === 'newest' ? 'selected' : ''}>جدیدترین</option>
              <option value="oldest" ${f.sort === 'oldest' ? 'selected' : ''}>قدیمی‌ترین</option>
            </select>
          </div>
          <div class="filters-row">
            <span class="f-label">بازه زمانی:</span>
            <button type="button" class="chip ${f.range === '7d' ? 'active' : ''}" data-range="7d">۷ روز اخیر</button>
            <button type="button" class="chip ${f.range === '30d' ? 'active' : ''}" data-range="30d">۳۰ روز اخیر</button>
            <button type="button" class="chip ${f.range === '90d' ? 'active' : ''}" data-range="90d">۹۰ روز اخیر</button>
            <button type="button" class="chip ${f.range === '' ? 'active' : ''}" data-range="">همه</button>
            <span class="f-label" style="margin-inline-start:6px">از:</span>
            <input class="input" type="date" id="hist-from" value="${D.esc(f.from)}" aria-label="از تاریخ">
            <span class="f-label">تا:</span>
            <input class="input" type="date" id="hist-to" value="${D.esc(f.to)}" aria-label="تا تاریخ">
            <button class="btn btn-ghost btn-sm" id="hist-clear" type="button" style="margin-inline-start:auto"><i data-lucide="eraser"></i>حذف فیلترها</button>
          </div>
        </div>

        <div class="card" id="hist-area">${tableAreaHtml()}</div>

        <div class="callout callout-info mt-16">
          <i data-lucide="info"></i>
          <span>همه تحلیل‌های این صفحه خروجی واقعی مدل YOLO11 هستند. یافته‌ها اولیه‌اند و تصمیم درمانی فقط با معاینه دندان‌پزشک مجاز است.</span>
        </div>
      </div>`;
    },

    mount(root) {
      const f = getFilters();
      const refresh = () => {
        const area = D.$('#hist-area', root);
        if (!area) return;
        area.innerHTML = tableAreaHtml();
        D.refreshIcons(area);
        bindArea();
      };

      const bindArea = () => {
        const area = D.$('#hist-area', root);
        if (!area) return;
        area.querySelectorAll('[data-page]').forEach((b) => b.addEventListener('click', () => { f.page = Number(b.dataset.page); refresh(); }));
        const clear = area.querySelector('#hist-clear-filters');
        if (clear) clear.addEventListener('click', clearAll);
        area.querySelectorAll('[data-act="export"]').forEach((b) => b.addEventListener('click', () => exportReport(b.dataset.id)));
        area.querySelectorAll('[data-act="delete"]').forEach((b) => b.addEventListener('click', () => deleteRow(b.dataset.id)));
      };

      const clearAll = () => {
        D.state.history = { q: '', risk: '', status: '', from: '', to: '', range: '', sort: 'newest', page: 1 };
        D.renderCurrentView ? D.renderCurrentView(true) : D.navigate('#/history', { force: true });
      };

      const exportReport = (id) => {
        const rec = D.store.analysis(id);
        if (!rec) return;
        const json = D.analysisModel.toExportJson(rec, rec.patientId ? D.store.patient(rec.patientId) : null);
        D.download(`DentAI-Analysis-${id}.json`, JSON.stringify(json, null, 2), 'application/json;charset=utf-8');
        D.toast('خروجی گزارش دانلود شد', { type: 'success', message: `فایل JSON تحلیل ${id}` });
      };

      const deleteRow = (id) => {
        D.confirm({
          title: 'حذف تحلیل', danger: true, confirmText: 'حذف شود', cancelText: 'انصراف',
          message: `آیا از حذف تحلیل <b class="ltr">${D.esc(id)}</b> اطمینان دارید؟ این عملیات قابل بازگشت نیست.`,
          onConfirm: async () => {
            try {
              await D.store.deleteAnalysis(id);
            } catch (e) {
              D.toast('حذف ناموفق بود', { type: 'error', message: e.message || 'خطای ذخیره‌سازی مرورگر' });
              return;
            }
            D.toast('تحلیل حذف شد', { type: 'success' });
            D.navigate('#/history', { force: true, keepScroll: true });
          },
        });
      };

      // search (debounced)
      const qInput = D.$('#hist-q', root);
      const onSearch = D.debounce(() => { f.q = qInput.value; f.page = 1; refresh(); }, 220);
      qInput.addEventListener('input', onSearch);

      D.$('#hist-risk', root).addEventListener('change', (e) => { f.risk = e.target.value; f.page = 1; refresh(); });
      D.$('#hist-status', root).addEventListener('change', (e) => { f.status = e.target.value; f.page = 1; refresh(); });
      D.$('#hist-sort', root).addEventListener('change', (e) => { f.sort = e.target.value; f.page = 1; refresh(); });

      root.querySelectorAll('[data-range]').forEach((chip) => chip.addEventListener('click', () => {
        f.range = chip.dataset.range; f.from = ''; f.to = ''; f.page = 1;
        D.$('#hist-from', root).value = ''; D.$('#hist-to', root).value = '';
        root.querySelectorAll('[data-range]').forEach((c) => c.classList.toggle('active', c === chip));
        refresh();
      }));
      D.$('#hist-from', root).addEventListener('change', (e) => { f.from = e.target.value; f.range = ''; f.page = 1; refresh(); });
      D.$('#hist-to', root).addEventListener('change', (e) => { f.to = e.target.value; f.range = ''; f.page = 1; refresh(); });
      D.$('#hist-clear', root).addEventListener('click', clearAll);

      bindArea();
    },
  };
})();
