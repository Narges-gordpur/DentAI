/* =====================================================================
   DentAI — views/reports.js
   گزارش‌های پزشکی: فهرست تحلیل‌های قابل گزارش، پیش‌نمایش برگه،
   دانلود PDF، چاپ و اشتراک‌گذاری.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  const R = { selectedId: null, imgDataUrl: null, withBoxes: true, toothFilter: null, loadingPdf: false };

  async function imageDataUrlFor(a) {
    if (R._cache && R._cache[a.id]) return R._cache[a.id];
    const src = D.analysisModel.imageUrl(a);
    if (!src) return null;
    try {
      const img = await D.imaging.loadImageFromUrl(src);
      // draw to canvas → data URL (scale to reasonable size)
      const maxW = 1200;
      const scale = Math.min(1, maxW / img.naturalWidth);
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#040914'; ctx.fillRect(0, 0, c.width, c.height);
      // Keep original orientation: detection boxes are in original image coordinates.
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const dataUrl = c.toDataURL('image/jpeg', 0.86);
      R._cache = R._cache || {}; R._cache[a.id] = dataUrl;
      return dataUrl;
    } catch (e) { return null; }
  }

  function reportListHtml(selectedId) {
    const rows = D.store.analyses().slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    if (!rows.length) return D.ui.emptyState({ icon: 'file-text', title: 'گزارشی برای نمایش نیست', text: 'پس از انجام یک تحلیل، گزارش آن در اینجا در دسترس خواهد بود.', action: '<a class="btn btn-primary btn-sm" href="#/diagnose"><i data-lucide="scan-line"></i>شروع تحلیل</a>' });
    return `<div class="rep-list">
      ${rows.map((rec) => {
        const a = D.analysisModel.hydrate(rec);
        const p = a.patientId ? D.store.patient(a.patientId) : null;
        const lv = D.analysisModel.overallLevel(a.findings);
        const icoCls = lv === 'high' ? 'red' : lv === 'med' ? 'amber' : lv === 'low' ? 'green' : '';
        return `<div class="rep-item ${rec.id === selectedId ? 'active' : ''}" data-report="${D.esc(a.id)}" style="${rec.id === selectedId ? 'background:var(--primary-soft)' : ''}">
          <span class="act-ico ${icoCls}"><i data-lucide="file-text"></i></span>
          <div class="rep-body">
            <strong>${D.esc(p ? p.name : 'بدون بیمار')} — <span class="ltr">${D.esc(a.id)}</span></strong>
            <small>${D.fmtJalali(a.createdAt, { short: true })} · ${D.faDigits((a.findings || []).length)} یافته · ${D.RISK[lv] ? D.RISK[lv].full : ''}</small>
          </div>
          <div class="rep-actions">
            <button class="icon-btn btn-sm" type="button" data-pdf="${D.esc(a.id)}" title="دانلود PDF" aria-label="دانلود PDF"><i data-lucide="file-down"></i></button>
            <button class="icon-btn btn-sm" type="button" data-print="${D.esc(a.id)}" title="چاپ" aria-label="چاپ"><i data-lucide="printer"></i></button>
          </div>
        </div>`;
      }).join('')}
    </div>`;
  }

  function previewInner(a, p) {
    const html = D.report.buildSheetHtml(a, p, { imgDataUrl: R.imgDataUrl || '', withBoxes: R.withBoxes, toothFilter: R.toothFilter });
    // slim down for in-app preview: strip to body content and rely on report.css
    const t = document.createElement('div');
    t.innerHTML = html;
    const sheet = t.firstElementChild;
    sheet.style.width = '100%';
    sheet.style.borderRadius = '10px';
    sheet.style.overflow = 'hidden';
    sheet.style.transformOrigin = 'top right';
    return sheet.outerHTML;
  }

  D.views.reports = {
    title: 'گزارش‌های پزشکی',

    render(root, query) {
      const analyses = D.store.analyses().slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      const quick = query && query.analysis ? String(query.analysis) : null;
      const rec = quick ? D.store.analysis(quick) : (R.selectedId ? D.store.analysis(R.selectedId) : analyses[0]);
      const selected = rec ? D.analysisModel.hydrate(rec) : null;
      if (selected && selected.id !== R.selectedId) R.imgDataUrl = null;
      if (selected) R.selectedId = selected.id;
      const patient = selected && selected.patientId ? D.store.patient(selected.patientId) : null;
      R._pendingRender = selected ? { a: selected, p: patient } : null;

      const teethOptions = selected ? [...new Set((selected.findings || []).flatMap((f) => f.teeth || []))].sort() : [];
      const paramTooth = query && query.tooth ? String(query.tooth) : null;
      if (paramTooth) R.toothFilter = paramTooth;

      return `
      <div class="view-enter">
        ${D.ui.pageHead({
          eyebrow: 'اسناد', eyebrowIcon: 'file-text', title: 'گزارش‌های پزشکی',
          sub: 'گزارش ساخت‌یافته هر تحلیل را پیش‌نمایش بگیرید، به‌صورت PDF دانلود کنید، چاپ کنید یا به اشتراک بگذارید.',
          actions: `<span class="model-live-chip"><i data-lucide="cpu"></i><span>بر پایه خروجی مدل YOLO11</span></span>`,
        })}

        <div class="rep-grid">
          <div class="dash-col">
            ${selected ? `
            <div class="card">
              <div class="card-head">
                <h3><i data-lucide="file-text"></i>پیش‌نمایش گزارش — <span class="ltr" style="font-weight:500">${D.esc(selected.id)}</span></h3>
                <div class="row gap-8 wrap">
                  <label class="check" title="نمایش کادرهای مکانی در گزارش"><input type="checkbox" id="rep-boxes" ${R.withBoxes ? 'checked' : ''}> کادرهای تشخیصی</label>
                  ${teethOptions.length ? `<select class="select" id="rep-tooth" style="height:34px;width:auto;font-size:12px" aria-label="فیلتر دندان">
                    <option value="">همه دندان‌ها</option>
                    ${teethOptions.map((t) => `<option value="${D.esc(t)}" ${R.toothFilter === t ? 'selected' : ''}>فقط دندان ${D.esc(t)}</option>`).join('')}
                  </select>` : ''}
                </div>
              </div>
              <div class="card-body" style="background:var(--surface-2)">
                <div class="rep-preview" style="padding:0" id="rep-preview">${R.imgDataUrl === undefined ? '' : previewInner(selected, patient)}</div>
              </div>
              <div class="card-foot" style="display:flex;gap:8px;flex-wrap:wrap">
                <button class="btn btn-primary" id="rep-pdf" type="button"><i data-lucide="file-down"></i>دانلود گزارش PDF</button>
                <button class="btn btn-secondary" id="rep-print" type="button"><i data-lucide="printer"></i>چاپ گزارش</button>
                <button class="btn btn-secondary" id="rep-share" type="button"><i data-lucide="share-2"></i>اشتراک‌گذاری گزارش</button>
                <a class="btn btn-ghost" href="#/analysis/${encodeURIComponent(selected.id)}"><i data-lucide="eye"></i>مشاهده تحلیل</a>
              </div>
            </div>` : D.ui.emptyState({ icon: 'file-text', title: 'گزارشی برای پیش‌نمایش نیست', text: 'ابتدا یک تحلیل انجام دهید.', action: '<a class="btn btn-primary btn-sm" href="#/diagnose"><i data-lucide="scan-line"></i>شروع تحلیل</a>' })}

            <div class="card card-pad">
              <div class="callout callout-warn">
                <i data-lucide="triangle-alert"></i>
                <span><strong>ماهیت گزارش:</strong> این سند بر پایه خروجی مدل هوش مصنوعی آموزش‌دیده تهیه می‌شود؛ یافته‌ها پیش‌بینی اولیه‌اند و برای تصمیم درمانی باید با معاینه دندان‌پزشک و تصویربرداری استاندارد تکمیل شوند.</span>
              </div>
            </div>
          </div>

          <div class="dash-col">
            <div class="card">
              <div class="card-head"><h3><i data-lucide="files"></i>گزارش‌های موجود</h3><small>${D.faDigits(analyses.length)} تحلیل</small></div>
              <div style="max-height:560px;overflow-y:auto" id="rep-list-wrap">${reportListHtml(selected ? selected.id : null)}</div>
            </div>
            <div class="card">
              <div class="card-head"><h3><i data-lucide="list-checks"></i>محتوای گزارش</h3></div>
              <div class="card-body kbd-steps">
                <div class="kbd-step"><div><strong>اطلاعات بیمار و تحلیل</strong><span>نام، شناسه، تاریخ و کیفیت تصویر</span></div></div>
                <div class="kbd-step"><div><strong>تصویر با کادرهای مدل</strong><span>کادرهای خروجی YOLO روی همان تصویر</span></div></div>
                <div class="kbd-step"><div><strong>جدول یافته‌ها</strong><span>سطح اولویت، امتیاز اطمینان مدل، ناحیه و شماره FDI</span></div></div>
                <div class="kbd-step"><div><strong>توصیه‌های پیشنهادی و سلب مسئولیت</strong><span>همراه با محدودهٔ کاربرد مدل و سلب مسئولیت بالینی</span></div></div>
              </div>
            </div>
          </div>
        </div>
      </div>`;
    },

    async mount(root, query, ctx) {
      const pending = R._pendingRender;
      const rid = R.selectedId;
      if (pending && pending.a) {
        // async load image → data url, then refresh preview
        R.imgDataUrl = null;
        imageDataUrlFor(pending.a).then((url) => {
          if (R.selectedId !== rid) return;
          R.imgDataUrl = url || '';
          const prev = D.$('#rep-preview', root);
          if (prev) {
            prev.innerHTML = previewInner(pending.a, pending.p);
            D.refreshIcons(prev);
          }
        });
      }

      const reRenderPreview = () => {
        const prev = D.$('#rep-preview', root);
        const a = D.analysisModel.hydrate(D.store.analysis(R.selectedId));
        const p = a && a.patientId ? D.store.patient(a.patientId) : null;
        if (prev && a) { prev.innerHTML = previewInner(a, p); D.refreshIcons(prev); }
      };

      const boxChk = D.$('#rep-boxes', root);
      if (boxChk) boxChk.addEventListener('change', () => { R.withBoxes = boxChk.checked; reRenderPreview(); });
      const toothSel = D.$('#rep-tooth', root);
      if (toothSel) toothSel.addEventListener('change', () => { R.toothFilter = toothSel.value || null; reRenderPreview(); });

      // select report from list
      const bindList = () => {
        D.$$('[data-report]', root).forEach((el) => el.addEventListener('click', (e) => {
          if (e.target.closest('[data-pdf]') || e.target.closest('[data-print]')) return;
          R.selectedId = el.dataset.report; R.toothFilter = null; R.imgDataUrl = null;
          D.navigate('#/reports?analysis=' + encodeURIComponent(R.selectedId), { force: true });
        }));
        D.$$('[data-pdf]', root).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); doPdf(b.dataset.pdf, b); }));
        D.$$('[data-print]', root).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); doPrint(b.dataset.print); }));
      };
      bindList();

      const current = (id) => {
        const rec = D.store.analysis(id || R.selectedId);
        if (!rec) return null;
        const a = D.analysisModel.hydrate(rec);
        const p = a.patientId ? D.store.patient(a.patientId) : null;
        return { a, p };
      };

      const doPrint = async (id) => {
        const cur = current(id);
        if (!cur) return;
        D.toast('آماده‌سازی چاپ', { type: 'info', message: 'پنجره چاپ مرورگر باز می‌شود…', duration: 2000 });
        const imgUrl = (await imageDataUrlFor(cur.a)) || '';
        D.report.print(cur.a, cur.p, { imgDataUrl: imgUrl, withBoxes: R.withBoxes, toothFilter: R.toothFilter });
      };

      const doPdf = async (id, btn) => {
        const cur = current(id);
        if (!cur) return;
        if (R.loadingPdf) return;
        R.loadingPdf = true;
        const b = btn || D.$('#rep-pdf', root);
        if (b) b.classList.add('is-loading');
        D.toast('در حال ساخت PDF', { type: 'info', message: 'رندر برگه گزارش (چند لحظه)…', duration: 2200 });
        try {
          const imgUrl = await imageDataUrlFor(cur.a);
          await D.report.pdf(cur.a, cur.p, { imgDataUrl: imgUrl || '', withBoxes: R.withBoxes, toothFilter: R.toothFilter });
          D.toast('PDF آماده شد', { type: 'success', message: 'فایل گزارش در پوشه دانلود ذخیره شد.' });
        } catch (e) {
          console.error(e);
          D.toast('ساخت PDF ناموفق بود', { type: 'error', message: e.message || 'خطای ناشناخته در رندر گزارش.' });
        } finally {
          R.loadingPdf = false;
          if (b) b.classList.remove('is-loading');
        }
      };

      const pdfBtn = D.$('#rep-pdf', root);
      if (pdfBtn) pdfBtn.addEventListener('click', () => doPdf(R.selectedId, pdfBtn));
      const printBtn = D.$('#rep-print', root);
      if (printBtn) printBtn.addEventListener('click', () => doPrint(R.selectedId));
      const shareBtn = D.$('#rep-share', root);
      if (shareBtn) shareBtn.addEventListener('click', async () => {
        const cur = current();
        if (!cur) return;
        // try native share with PDF first, else text share
        try {
          shareBtn.classList.add('is-loading');
          const res = await D.report.share(cur.a, cur.p);
          shareBtn.classList.remove('is-loading');
          if (res.shared) D.toast('اشتراک‌گذاری انجام شد', { type: 'success' });
          else if (res.copied) D.toast('متن گزارش کپی شد', { type: 'success', message: 'می‌توانید آن را در پیام‌رسان یا ایمیل بفرستید.' });
          else D.toast('اشتراک‌گذاری در این مرورگر پشتیبانی نمی‌شود', { type: 'warning', message: 'از «دانلود PDF» یا «چاپ» استفاده کنید.' });
        } catch (e) {
          shareBtn.classList.remove('is-loading');
          D.toast('اشتراک‌گذاری لغو شد', { type: 'info' });
        }
      });

      // query param: open specific analysis
      if (query && query.analysis && query.analysis !== R.selectedId) { /* render already picked it */ }
    },

    unmount() { /* keep cache */ },
  };
})();
