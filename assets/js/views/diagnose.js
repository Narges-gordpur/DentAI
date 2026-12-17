/* =====================================================================
   DentAI — views/diagnose.js
   «تشخیص هوشمند»: بارگذاری کشیدن‌ورها‌کردن، پیش‌نمایش با زوم/چرخش،
   سنجش کیفیت واقعی تصویر در مرورگر، اجرای مدل YOLO روی سرور و ذخیره نتیجه.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  const ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';

  function freshState(query) {
    return {
      phase: 'empty',            // empty | preview | analyzing
      source: null,              // { kind:'sample', sampleId } | { kind:'file', blob, name, size }
      imgUrl: null,
      imgEl: null,
      meta: null,                // { name, size, mime, width, height }
      quality: null,
      patientId: (query && query.patient) || null,
      analysisId: null,
      cancelled: false,
      viewer: null,
      previewRotation: 0,
      analyzing: false,
    };
  }

  function getState() {
    if (!D.state.diagnose) D.state.diagnose = freshState();
    return D.state.diagnose;
  }

  function fmtSize(bytes) {
    if (bytes === undefined || bytes === null) return '—';
    if (bytes < 1024) return D.faDigits(bytes) + ' بایت';
    if (bytes < 1048576) return D.faDigits((bytes / 1024).toFixed(0)) + ' کیلوبایت';
    return D.faDigits((bytes / 1048576).toFixed(2)) + ' مگابایت';
  }

  /* ---------- steps bar ---------- */
  function stepsHtml(phase) {
    const st = (n) => phase === 'empty' && n === 1 ? 'active' : phase === 'empty' ? '' : phase === 'preview' && n === 1 ? 'done' : phase === 'preview' && n === 2 ? 'active' : phase === 'preview' ? '' : phase === 'analyzing' ? (n <= 2 ? 'done' : n === 3 ? 'active' : '') : '';
    return `<div class="card dz-steps" aria-label="مراحل">
      <div class="dz-step ${st(1)}"><span class="dz-step-dot">${phase === 'preview' || phase === 'analyzing' ? '<i data-lucide="check"></i>' : '۱'}</span><span class="dz-step-label">بارگذاری تصویر</span></div>
      <div class="dz-step-line"></div>
      <div class="dz-step ${st(2)}"><span class="dz-step-dot">${phase === 'analyzing' ? '<i data-lucide="check"></i>' : '۲'}</span><span class="dz-step-label">بررسی پیش‌نمایش و کیفیت</span></div>
      <div class="dz-step-line"></div>
      <div class="dz-step ${st(3)}"><span class="dz-step-dot">۳</span><span class="dz-step-label">تحلیل با مدل YOLO</span></div>
    </div>`;
  }

  /* ---------- empty / upload phase ---------- */
  function uploadPhaseHtml() {
    const samples = D.SAMPLES.map((s) => `
      <button type="button" class="sample-thumb" data-sample="${s.id}" title="${D.esc(s.desc)}">
        <img src="${s.file}" alt="${D.esc(s.name)}" loading="lazy">
        <span>${D.esc(s.name)}</span>
      </button>`).join('');
    return `
      <div class="dz-layout">
        <div class="dz-main">
          <div class="card card-pad">
            <div class="dropzone" id="dz-zone" role="button" tabindex="0" aria-label="بارگذاری تصویر دندان‌پزشکی — فایل را اینجا رها کنید یا کلیک کنید">
              <div class="dz-orbit" aria-hidden="true"><div class="dz-orbit-core"><i data-lucide="upload-cloud"></i></div></div>
              <strong class="dz-title">تصویر دندان‌پزشکی را اینجا رها کنید</strong>
              <p class="dz-sub">یا برای انتخاب فایل کلیک کنید. رادیوگرافی (پانورامیک، بایت‌وینگ، پری‌اپیکال) یا عکس داخل‌دهانی.</p>
              <div class="dz-formats">
                <span class="fmt-pill">JPG</span><span class="fmt-pill">JPEG</span><span class="fmt-pill">PNG</span><span class="fmt-pill">WebP</span>
              </div>
              <span class="dz-meta">حداکثر حجم: ۱۲ مگابایت · حداقل بعد: ۱۶۰×۱۶۰ پیکسل</span>
              <span class="dz-browse btn btn-primary"><i data-lucide="image-plus"></i>انتخاب فایل تصویر</span>
              <span class="dz-privacy"><i data-lucide="shield-check"></i>تحلیل و ذخیره تصویر در همین مرورگر انجام می‌شود؛ از داده واقعی بیمار استفاده نکنید.</span>
              <input type="file" id="dz-input" accept="${ACCEPT}" hidden>
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <h3><i data-lucide="images"></i>تصاویر نمونه (رادیوگرافی واقعی)</h3>
              <small>از بخش تست مجموعه‌دادهٔ عمومی — این تصاویر در آموزش مدل استفاده نشده‌اند</small>
            </div>
            <div class="card-body">
              <div class="samples-row">${samples}</div>
              <p class="small muted-3 mt-12" style="line-height:1.9">
                <i data-lucide="info" style="width:13px;height:13px;display:inline-block;vertical-align:-2px"></i>
                این چهار تصویر از رادیوگرافی‌های پانورامیک مجموعه‌دادهٔ تست (HuggingFace، مجوز MIT) انتخاب شده‌اند؛ خروجی مدل روی آن‌ها با آنچه می‌بینید سنجیده می‌شود.
              </p>
            </div>
          </div>
        </div>

        <div class="dz-side">
          <div class="card card-pad">
            <div class="model-mini">
              <span class="model-mini-icon"><i data-lucide="cpu"></i></span>
              <span class="model-mini-body">
                <strong id="dz-model-name">مدل DentAI YOLO11</strong>
                <small id="dz-model-meta">در حال بارگذاری مدل در مرورگر…</small>
              </span>
            </div>
            <div class="callout callout-info mt-12">
              <i data-lucide="info"></i>
              <span><strong>دامنهٔ کاربرد:</strong> مدل روی رادیوگرافی‌های پانورامیک آموزش دیده و پنج دسته (پوسیدگی، ضایعهٔ اپیکال، تحلیل استخوان، دندان نهفته، ضایعهٔ فورکا) را تشخیص می‌دهد. سایر دسته‌ها «ارزیابی‌نشده» گزارش می‌شوند.</span>
            </div>
          </div>
          <div class="card">
            <div class="card-head"><h3><i data-lucide="list-checks"></i>راهنمای سریع</h3></div>
            <div class="card-body kbd-steps">
              <div class="kbd-step"><div><strong>تصویر مناسب انتخاب کنید</strong><span>رادیوگرافی پانورامیک با کیفیت و بدون انعکاس نور بهتر است.</span></div></div>
              <div class="kbd-step"><div><strong>پیش‌نمایش را بررسی کنید</strong><span>با زوم و چرخش، جهت و وضوح تصویر را کنترل کنید.</span></div></div>
              <div class="kbd-step"><div><strong>«شروع تحلیل هوشمند» را بزنید</strong><span>مدل YOLO روی تصویر اجرا و کادر یافته‌ها روی تصویر رسم می‌شود.</span></div></div>
              <div class="kbd-step"><div><strong>نتیجه را مرور و گزارش بگیرید</strong><span>یافته‌ها، نمودار دندان و گزارش PDF در دسترس‌اند.</span></div></div>
            </div>
          </div>
        </div>
      </div>`;
  }

  /* ---------- preview phase ---------- */
  function qualityHtml(q) {
    if (!q) return `<div class="empty-state" style="padding:20px"><div class="spinner"></div></div>`;
    const bar = (v, cls) => `<div class="progress thin ${cls || ''}"><span style="width:${v}%"></span></div>`;
    const cls = (v) => v >= 66 ? 'low' : v >= 36 ? 'med' : 'high';
    return `
      <div class="quality-grid">
        <div class="q-item">
          <div class="q-top"><span class="q-label"><i data-lucide="sun"></i>روشنایی</span><span class="badge ${q.brightness >= 25 && q.brightness <= 85 ? 'badge-low' : 'badge-med'}">${D.faDigits(q.brightness)}٪</span></div>
          ${bar(q.brightness, cls(q.brightness))}
        </div>
        <div class="q-item">
          <div class="q-top"><span class="q-label"><i data-lucide="contrast"></i>کنتراست</span><span class="badge ${q.contrast >= 55 ? 'badge-low' : q.contrast >= 32 ? 'badge-med' : 'badge-high'}">${D.faDigits(q.contrast)}٪</span></div>
          ${bar(q.contrast, cls(q.contrast))}
        </div>
        <div class="q-item">
          <div class="q-top"><span class="q-label"><i data-lucide="focus"></i>شارپنس</span><span class="badge ${q.sharpness >= 55 ? 'badge-low' : q.sharpness >= 32 ? 'badge-med' : 'badge-high'}">${D.faDigits(q.sharpness)}٪</span></div>
          ${bar(q.sharpness, cls(q.sharpness))}
        </div>
        <div class="q-item">
          <div class="q-top"><span class="q-label"><i data-lucide="ruler"></i>رزولوشن</span><span class="badge ${q.resolutionScore >= 60 ? 'badge-low' : 'badge-med'}">${D.faDigits(q.width)}×${D.faDigits(q.height)}</span></div>
          ${bar(q.resolutionScore, cls(q.resolutionScore))}
        </div>
      </div>
      <div class="q-verdict ${q.score >= 60 ? 'ok' : 'warn'}">
        <i data-lucide="${q.score >= 60 ? 'circle-check' : 'triangle-alert'}"></i>
        <span>کیفیت کلی تصویر: <strong>${D.esc(q.verdictFa)}</strong> — امتیاز ${D.faDigits(q.score)} از ۱۰۰${q.issues && q.issues.length ? `. ${D.esc(q.issues.slice(0, 2).join('؛ '))}` : ''}</span>
      </div>
      <p class="conf-note"><i data-lucide="info"></i>این شاخص‌ها به‌صورت واقعی از پیکسل‌های تصویر در مرورگر شما محاسبه شده‌اند (بدون تحلیل بالینی).</p>`;
  }

  function previewPhaseHtml(st) {
    const m = st.meta || {};
    const patients = D.store.patients();
    const patOptions = `<option value="">— بدون بیمار (تحلیل مستقل) —</option>` + patients.map((p) => `<option value="${D.esc(p.id)}" ${st.patientId === p.id ? 'selected' : ''}>${D.esc(p.name)} — ${D.esc(p.id)}</option>`).join('');
    if (st.patientId && !patients.some((p) => p.id === st.patientId)) st.patientId = null;
    return `
      <div class="dz-layout">
        <div class="dz-main">
          <div class="card" style="overflow:hidden">
            <div class="pv-wrap" style="border:0;border-radius:0">
              <div id="pv-stage"></div>
            </div>
            <div class="pv-fileinfo">
              <span class="act-ico"><i data-lucide="file-image"></i></span>
              <div>
                <div class="fname">${D.esc(m.name || 'تصویر')}</div>
                <div class="fmeta">${D.faDigits(m.width || 0)}×${D.faDigits(m.height || 0)} پیکسل · ${fmtSize(m.size)} · ${D.esc((m.mime || '').replace('image/', '').toUpperCase() || '—')}</div>
              </div>
              <span class="fspacer"></span>
              <button class="btn btn-secondary btn-sm" id="btn-replace" type="button"><i data-lucide="refresh-cw"></i>تعویض تصویر</button>
              <button class="btn btn-danger btn-sm" id="btn-remove" type="button"><i data-lucide="trash-2"></i>حذف</button>
              <input type="file" id="dz-input-replace" accept="${ACCEPT}" hidden>
            </div>
          </div>
        </div>

        <div class="dz-side">
          <div class="card">
            <div class="card-head"><h3><i data-lucide="gauge"></i>کیفیت تصویر</h3><small>اندازه‌گیری واقعی در مرورگر</small></div>
            <div class="card-body" id="quality-panel">${qualityHtml(st.quality)}</div>
          </div>

          <div class="card">
            <div class="card-head"><h3><i data-lucide="user-round"></i>بیمار مرتبط</h3></div>
            <div class="card-body">
              <div class="field">
                <select class="select" id="dz-patient" aria-label="انتخاب بیمار">${patOptions}</select>
                <span class="field-hint">اختیاری — نتیجه به پرونده بیمار انتخاب‌شده اضافه می‌شود.</span>
              </div>
              <button class="btn btn-ghost btn-sm mt-8" id="btn-new-patient" type="button"><i data-lucide="user-plus"></i>ثبت بیمار جدید</button>
            </div>
          </div>

          <div class="card">
            <div class="card-head"><h3><i data-lucide="sliders-horizontal"></i>گزینه‌های تحلیل</h3></div>
            <div class="card-body">
              <div class="opt-list">
                <div class="opt-row">
                  <div class="opt-row-text"><strong>موتور تحلیل</strong><small id="dz-engine-line">مدل آزمایشی YOLO11 — اجرا در مرورگر</small></div>
                  <span class="badge badge-low" id="dz-engine-badge">فعال</span>
                </div>
                <div class="opt-row">
                  <div class="opt-row-text"><strong>ذخیرهٔ تصویر</strong><small>تصویر همراه نتیجه در حافظه همین مرورگر ذخیره می‌شود و با پاک‌کردن داده مرورگر حذف خواهد شد.</small></div>
                  <span class="badge badge-none">در مرورگر</span>
                </div>
              </div>
              <button class="btn btn-primary btn-lg btn-block mt-12" id="btn-analyze" type="button"><i data-lucide="play"></i>شروع تحلیل هوشمند</button>
              <p class="conf-note" style="justify-content:center"><i data-lucide="scan-eye"></i>خروجی، پیش‌بینی مدل است و نیازمند تأیید دندان‌پزشک.</p>
            </div>
          </div>
        </div>
      </div>`;
  }

  /* ---------- analyzing phase ---------- */
  function analyzingHtml(st) {
    const steps = [
      { key: 'validate', label: 'اعتبارسنجی' },
      { key: 'upload', label: 'ارسال تصویر' },
      { key: 'inference', label: 'استنتاج YOLO' },
      { key: 'post', label: 'پس‌پردازش' },
    ];
    return `
      <div class="dz-layout">
        <div class="dz-main">
          <div class="analysis-run" id="ar-root">
            <button class="btn btn-ghost btn-sm ar-cancel" id="btn-cancel-analyze" type="button" style="color:#cfe0f5"><i data-lucide="x"></i>لغو</button>
            <div class="ar-stage">
              <div class="ar-grid"></div>
              <span class="ar-corner tl"></span><span class="ar-corner tr"></span><span class="ar-corner bl"></span><span class="ar-corner br"></span>
              <span class="ar-badge"><i data-lucide="cpu"></i>اجرای مدل YOLO11 در مرورگر</span>
              <img class="ar-img" src="${D.esc(st.imgUrl)}" alt="تصویر در حال تحلیل" style="transform:rotate(${st.previewRotation || 0}deg)">
              <div class="ar-scanline" aria-hidden="true"></div>
            </div>
            <div class="ar-panel">
              <div class="ar-head">
                <div class="ar-stage-name"><span class="ar-wave" aria-hidden="true"><i style="height:6px"></i><i style="height:12px"></i><i style="height:9px"></i><i style="height:14px"></i><i style="height:7px"></i></span><span id="ar-stage-label">آماده‌سازی…</span></div>
                <span class="ar-pct" id="ar-pct">۰٪</span>
              </div>
              <div class="ar-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="ar-bar"><span id="ar-bar-fill" style="width:0%"></span></div>
              <div class="ar-steps" id="ar-steps">
                ${steps.map((s) => `<span class="ar-chip" data-step="${s.key}">${s.label}</span>`).join('')}
              </div>
              <p class="ar-note"><i data-lucide="info"></i>مدل در همین مرورگر اجرا می‌شود؛ سرعت به دستگاه شما بستگی دارد.</p>
            </div>
          </div>
        </div>
        <div class="dz-side">
          <div class="card card-pad">
            <div class="model-mini">
              <span class="model-mini-icon"><i data-lucide="cpu"></i></span>
              <span class="model-mini-body"><strong id="ar-model-name">مدل DentAI YOLO11</strong><small id="ar-model-meta">آماده</small></span>
            </div>
            <div class="divider"></div>
            <div class="summary-list">
              <div class="summary-row"><span class="sr-label"><i data-lucide="file-image"></i>فایل</span><span class="sr-val" style="max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${D.esc((st.meta && st.meta.name) || '—')}</span></div>
              <div class="summary-row"><span class="sr-label"><i data-lucide="ruler"></i>ابعاد</span><span class="sr-val">${D.faDigits((st.meta && st.meta.width) || 0)}×${D.faDigits((st.meta && st.meta.height) || 0)}</span></div>
              <div class="summary-row"><span class="sr-label"><i data-lucide="gauge"></i>کیفیت</span><span class="sr-val">${st.quality ? D.esc(st.quality.verdictFa) + ' (' + D.faDigits(st.quality.score) + ')' : '—'}</span></div>
              <div class="summary-row"><span class="sr-label"><i data-lucide="user-round"></i>بیمار</span><span class="sr-val">${st.patientId && D.store.patient(st.patientId) ? D.esc(D.store.patient(st.patientId).name) : '—'}</span></div>
            </div>
          </div>
          <div class="callout callout-info">
            <i data-lucide="info"></i>
            <span>مدل YOLO11 در حال اجراست. پس از تکمیل، به صفحه نتایج منتقل می‌شوید.</span>
          </div>
        </div>
      </div>`;
  }

  /* ---------- main render ---------- */
  function renderPhase(root, st) {
    const head = D.ui.pageHead({
      eyebrow: 'تشخیص هوشمند', eyebrowIcon: 'brain-circuit',
      title: 'تحلیل هوشمند تصویر دندان‌پزشکی',
      sub: 'تصویر را بارگذاری کنید، کیفیت و جهت آن را بررسی کنید و تحلیل را با مدل YOLO11 آموزش‌دیده اجرا کنید.',
      actions: `<span class="model-live-chip" id="dz-live-chip"><i data-lucide="cpu"></i><span>مدل YOLO11</span></span>`,
    });
    root.innerHTML = `<div class="view-enter">${head}<div class="callout callout-warn mb-12"><i data-lucide="triangle-alert"></i><span><strong>نسخه پژوهشی و غیر بالینی:</strong> تحلیل در مرورگر همین دستگاه انجام می‌شود، اما مدل اولیه و کم‌دقت است؛ نبود یافته نشانه سلامت نیست و نتیجه برای تشخیص یا تصمیم درمانی قابل استفاده نیست.</span></div>${stepsHtml(st.phase)}<div id="dz-phase">${
      st.phase === 'preview' ? previewPhaseHtml(st) : st.phase === 'analyzing' ? analyzingHtml(st) : uploadPhaseHtml()
    }</div></div>`;
    D.refreshIcons(root);
    hydrateModelChip(root);
  }

  /** گرفتن وضعیت واقعی مدل از سرور و نمایش در نشان بالای صفحه و کارت کنار */
  async function hydrateModelChip(root, health) {
    const chip = D.$('#dz-live-chip', root);
    const nameEl = D.$('#dz-model-name', root);
    const metaEl = D.$('#dz-model-meta', root);
    const arName = D.$('#ar-model-name', root);
    const arMeta = D.$('#ar-model-meta', root);
    const h = health || await D.api.health();
    const model = h.model || {};
    const loaded = !!(h.ok && model.loaded);
    if (chip) {
      chip.classList.toggle('down', !loaded);
      chip.innerHTML = loaded
        ? `<i data-lucide="cpu"></i><span>مدل ${D.esc(model.name || 'YOLO11')} — ${D.esc(model.version || '1')}</span>`
        : `<i data-lucide="wifi-off"></i><span>${h.ok ? 'مدل آماده نیست' : 'بارگذاری مدل ناموفق بود'}</span>`;
      D.refreshIcons(chip);
    }
    const cls = (model.classes ? Object.values(model.classes) : []);
    const metaText = loaded
      ? `آماده — ${D.faDigits(cls.length)} کلاس · mAP50: ${model.metrics && model.metrics.mAP50 ? D.faDigits((model.metrics.mAP50 * 100).toFixed(1)) + '٪' : '—'}`
      : (model.error || h.error || 'مدل هنوز آماده نیست');
    if (nameEl) nameEl.textContent = loaded ? (model.name || 'DentAI YOLO11') : (h.ok ? 'مدل آماده نیست' : 'بارگذاری مدل ناموفق بود');
    if (metaEl) metaEl.textContent = metaText;
    if (arName && loaded) arName.textContent = model.name || 'DentAI YOLO11';
    if (arMeta && loaded) arMeta.textContent = `نسخه ${model.version || '1'} — ${D.faDigits(cls.length)} کلاس`;
    // A temporary status-check failure must not lock the user out. The actual
    // analysis request validates server/model availability and shows any error.
    const btn = D.$('#btn-analyze', root);
    if (btn) {
      btn.disabled = false;
      btn.classList.remove('is-disabled');
      btn.title = loaded ? '' : 'برای تلاش مجدد کلیک کنید؛ در صورت خطا جزئیات نمایش داده می‌شود.';
    }
  }

  /* ---------- handlers ---------- */
  function bindUpload(root, st) {
    const zone = D.$('#dz-zone', root);
    const input = D.$('#dz-input', root);
    if (!zone || !input) return;

    const openPicker = () => input.click();
    zone.addEventListener('click', (e) => { if (e.target.closest('button.sample-thumb')) return; openPicker(); });
    zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); } });
    input.addEventListener('change', () => { if (input.files && input.files[0]) handleFile(input.files[0], root); input.value = ''; });

    ['dragenter', 'dragover'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); zone.classList.add('dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); zone.classList.remove('dragover'); }));
    zone.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      if (!dt) return;
      const file = dt.files && dt.files[0];
      if (!file) return;
      handleFile(file, root);
    });

    if (!D.state._dzDragBound) {
      D.state._dzDragBound = true;
      window.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
      window.addEventListener('drop', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    }

    D.$$('[data-sample]', root).forEach((btn) => btn.addEventListener('click', () => loadSample(btn.dataset.sample, root)));
  }

  async function handleFile(file, root) {
    const st = getState();
    const v = D.imaging.validate(file);
    if (!v.ok) {
      D.toast('فایل نامعتبر', { type: 'error', message: v.error });
      return;
    }
    try {
      const { img, url } = await D.imaging.loadImageFromBlob(file);
      if (Math.min(img.naturalWidth, img.naturalHeight) < D.imaging.MIN_DIM) {
        URL.revokeObjectURL(url);
        D.toast('ابعاد تصویر کافی نیست', { type: 'error', message: `حداقل بعد موردنیاز ${D.faDigits(D.imaging.MIN_DIM)} پیکسل است. بعد این تصویر ${D.faDigits(img.naturalWidth)}×${D.faDigits(img.naturalHeight)} است.` });
        return;
      }
      await setSource(st, {
        source: { kind: 'file', blob: file, name: file.name, size: file.size, mime: file.type || 'image/jpeg' },
        img, url,
        meta: { name: file.name, size: file.size, mime: file.type || 'image/jpeg', width: img.naturalWidth, height: img.naturalHeight },
        sampleId: null,
      }, root);
    } catch (e) {
      D.toast('خطا در خواندن تصویر', { type: 'error', message: e.message || 'فایل قابل خواندن نیست.' });
    }
  }

  async function loadSample(sampleId, root) {
    const st = getState();
    const s = D.SAMPLES.find((x) => x.id === sampleId);
    if (!s) return;
    try {
      // تصویر نمونه هم مثل یک فایل معمولی به سرور ارسال می‌شود (بلاب از خود فایل)
      const res = await fetch(D.api.url('/' + s.file.replace(/^\/+/, '')));
      if (!res.ok) throw new Error('بارگذاری تصویر نمونه ناموفق بود');
      const blob = await res.blob();
      const file = new File([blob], s.file.split('/').pop(), { type: 'image/jpeg' });
      const { img, url } = await D.imaging.loadImageFromBlob(file);
      await setSource(st, {
        source: { kind: 'file', blob: file, name: file.name, size: blob.size, mime: 'image/jpeg' },
        img, url,
        meta: { name: s.name + '.jpg', size: blob.size, mime: 'image/jpeg', width: img.naturalWidth || s.w, height: img.naturalHeight || s.h },
        sampleId: s.id,
      }, root);
    } catch (e) {
      D.toast('بارگذاری نمونه ناموفق بود', { type: 'error', message: e.message || 'بارگذاری فایل ناموفق بود.' });
    }
  }

  async function setSource(st, data, root) {
    if (st.imgUrl && st.imgUrl.startsWith('blob:')) { try { URL.revokeObjectURL(st.imgUrl); } catch (e) {} }
    st.source = data.source;
    st.imgUrl = data.url;
    st.imgEl = data.img;
    st.meta = data.meta;
    st.sampleId = data.sampleId;
    st.quality = null;
    st.previewRotation = 0;
    st.phase = 'preview';
    renderPhase(root, st);
    bindPreview(root, st);
    try {
      const q = await D.imaging.analyzeQuality(data.img);
      st.quality = q;
      const qp = D.$('#quality-panel', root);
      if (qp) { qp.innerHTML = qualityHtml(q); D.refreshIcons(qp); }
    } catch (e) {
      const qp = D.$('#quality-panel', root);
      if (qp) { qp.innerHTML = `<div class="callout callout-warn"><i data-lucide="triangle-alert"></i><span>اندازه‌گیری کیفیت ممکن نشد.</span></div>`; D.refreshIcons(qp); }
    }
  }

  function bindPreview(root, st) {
    const stageHost = D.$('#pv-stage', root);
    if (stageHost) {
      if (st.viewer) { try { st.viewer.destroy(); } catch (e) {} }
      st.viewer = new D.ImageViewer(stageHost, {
        src: st.imgUrl, alt: (st.meta && st.meta.name) || 'پیش‌نمایش تصویر',
        boxes: [], showBoxes: false, allowRotate: true, compact: false,
        onTransform: () => { st.previewRotation = st.viewer ? st.viewer.state.rotate : 0; },
      });
      const inner = stageHost.querySelector('.viewer-stage');
      if (inner) { inner.style.height = '430px'; inner.style.borderRadius = '0'; }
    }

    const replaceBtn = D.$('#btn-replace', root);
    const replaceInput = D.$('#dz-input-replace', root);
    if (replaceBtn && replaceInput) {
      replaceBtn.addEventListener('click', () => replaceInput.click());
      replaceInput.addEventListener('change', () => { if (replaceInput.files && replaceInput.files[0]) handleFile(replaceInput.files[0], root); replaceInput.value = ''; });
    }
    const removeBtn = D.$('#btn-remove', root);
    if (removeBtn) removeBtn.addEventListener('click', () => {
      if (st.viewer) { try { st.viewer.destroy(); } catch (e) {} st.viewer = null; }
      if (st.imgUrl && st.imgUrl.startsWith('blob:')) { try { URL.revokeObjectURL(st.imgUrl); } catch (e) {} }
      Object.assign(st, freshState({ patient: st.patientId }));
      renderPhase(root, st);
      bindUpload(root, st);
      D.toast('تصویر حذف شد', { type: 'info', message: 'می‌توانید تصویر جدیدی بارگذاری کنید.' });
    });

    const patSel = D.$('#dz-patient', root);
    if (patSel) patSel.addEventListener('change', () => { st.patientId = patSel.value || null; });

    const newPatBtn = D.$('#btn-new-patient', root);
    if (newPatBtn) newPatBtn.addEventListener('click', () => {
      if (D.openPatientModal) {
        D.openPatientModal({ onSaved: (p) => { st.patientId = p.id; renderPhase(root, st); bindPreview(root, st); D.toast('بیمار ثبت شد', { type: 'success', message: `${p.name} به تحلیل فعلی متصل شد.` }); } });
      }
    });

    const analyzeBtn = D.$('#btn-analyze', root);
    if (analyzeBtn) analyzeBtn.addEventListener('click', () => startAnalysis(root, st));
    hydrateModelChip(root);
  }

  /* ---------- analysis run (REAL model on server) ---------- */
  async function startAnalysis(root, st) {
    if (st.phase === 'analyzing') return;
    if (!st.source || !st.source.blob) { D.toast('تصویری برای تحلیل نیست', { type: 'error' }); return; }
    st.cancelled = false;
    st.phase = 'analyzing';
    renderPhase(root, st);
    D.refreshIcons(root);

    const cancelBtn = D.$('#btn-cancel-analyze', root);
    const abortCtrl = new AbortController();
    if (cancelBtn) cancelBtn.addEventListener('click', () => {
      D.confirm({
        title: 'لغو تحلیل', message: 'آیا می‌خواهید درخواست در حال اجرا لغو شود؟', confirmText: 'بله، لغو شود', cancelText: 'ادامه', danger: true,
        onConfirm: () => {
          st.cancelled = true;
          abortCtrl.abort();
          st.phase = 'preview';
          renderPhase(root, st);
          bindPreview(root, st);
          D.toast('تحلیل لغو شد', { type: 'info' });
        },
      });
    });

    const label = D.$('#ar-stage-label', root);
    const pctEl = D.$('#ar-pct', root);
    const fill = D.$('#ar-bar-fill', root);
    const bar = D.$('#ar-bar', root);
    const chips = D.$$('#ar-steps .ar-chip', root);
    const order = ['validate', 'upload', 'inference', 'post'];

    const onProgress = (p) => {
      if (!root.isConnected) return;
      if (label) label.textContent = p.label || '';
      if (pctEl) pctEl.textContent = D.faDigits(p.pct) + '٪';
      if (fill) fill.style.width = p.pct + '%';
      if (bar) bar.setAttribute('aria-valuenow', String(p.pct));
      const idx = p.pct >= 100 ? order.length : p.pct > 50 ? 2 : p.pct > 8 ? 1 : 0;
      chips.forEach((c, i) => {
        c.classList.remove('active', 'done');
        if (i < idx) c.classList.add('done');
        if (i === idx && p.pct < 100) c.classList.add('active');
      });
    };

    const req = {
      blob: st.source.blob,
      fileName: (st.meta && st.meta.name) || st.source.name || 'image.jpg',
      patientId: st.patientId,
      rotation: st.previewRotation || 0,
      quality: st.quality ? Object.assign({}, st.quality) : null,
      meta: st.meta,
    };

    let result;
    try {
      // The displayed rotation must also be applied to model input and saved image.
      if (req.rotation) {
        req.blob = await D.imaging.rotateBlob(req.blob, req.rotation);
        if (req.blob.size > D.imaging.MAX_BYTES) throw new Error('حجم تصویر پس از چرخش بیش از حد مجاز است. تصویر کوچک‌تری انتخاب کنید.');
        req.fileName = (req.fileName.replace(/\.[^.]+$/, '') || 'image') + '-rotated.jpg';
        if (req.quality && (req.rotation % 180)) {
          const width = req.quality.width; req.quality.width = req.quality.height; req.quality.height = width;
        }
        req.rotation = 0;
      }
      result = await D.api.analyze(req, onProgress);
    } catch (e) {
      if (st.cancelled) return;
      st.phase = 'preview';
      renderPhase(root, st);
      bindPreview(root, st);
      D.toast('تحلیل ناموفق بود', { type: 'error', message: e.message || 'خطای اجرای مدل', duration: 6000 });
      return;
    }
    if (st.cancelled) return;

    const id = result.analysisId || result.id;
    await D.store.addAnalysis(result);
    D.toast('تحلیل تکمیل شد', { type: 'success', message: `${D.faDigits(result.findings.length)} یافته از مدل — انتقال به صفحه نتایج…`, duration: 2400 });
    st.phase = 'empty';
    D.state.diagnose = null;
    const onDiagnose = location.hash.startsWith('#/diagnose');
    if (onDiagnose) setTimeout(() => { D.navigate('#/analysis/' + encodeURIComponent(id)); }, 350);
    else {
      D.toast('تحلیل ثبت شد', { type: 'success', message: `نتیجه در تاریخچه در دسترس است — ${id}`, duration: 5000 });
      if (/^#\/(history|dashboard|patients|reports)/.test(location.hash) && D.renderCurrentView) D.renderCurrentView(true);
    }
  }

  /* ---------- view registration ---------- */
  D.views.diagnose = {
    title: 'تشخیص هوشمند',
    render(root, query) {
      const st = freshState(query);
      D.state.diagnose = st;
      renderPhase(root, st);
      return st;
    },
    mount(root, query) {
      this._healthHandler = (event) => hydrateModelChip(root, event.detail);
      window.addEventListener('dentai:health', this._healthHandler);
      const st = getState();
      if (st.phase === 'empty') bindUpload(root, st);
      else if (st.phase === 'preview') bindPreview(root, st);
      else if (st.phase === 'analyzing') { st.phase = 'preview'; renderPhase(root, st); bindPreview(root, st); }

      if (query && query.sample && st.phase === 'empty') {
        loadSample(query.sample, root);
      }
    },
    unmount() {
      if (this._healthHandler) window.removeEventListener('dentai:health', this._healthHandler);
      this._healthHandler = null;
      const st = D.state.diagnose;
      if (st && st.viewer) { try { st.viewer.destroy(); st.viewer = null; } catch (e) {} }
    },
  };
})();
