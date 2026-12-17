/* =====================================================================
   DentAI — views/analysis.js
   صفحه نتایج تحلیل: خلاصه، کارت‌های یافته، نمایشگر تعاملی با کادرهای
   مدل، نمودار FDI دندان‌ها و پنل جزئیات دندان، گزارش.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  const VIEW = { viewer: null, chart: null, selectedTooth: null, selectedFinding: null, imgUrl: null };

  function statusBadge(status) {
    const s = D.analysisModel.STATUS[status] || D.analysisModel.STATUS.completed;
    return `<span class="badge ${s.cls}"><i data-lucide="${s.icon}"></i>${s.fa}</span>`;
  }

  function findingCardHtml(f, idx, analysis) {
    const c = D.conditionById(f.conditionId) || { fa: f.conditionId, en: '', desc: '', next: '', icon: 'circle-dot', color: '#94a3b8' };
    const sev = ['high', 'med', 'low'].includes(f.risk) ? f.risk : 'none';
    const hasConf = f.confidence !== null && f.confidence !== undefined;
    const confPct = hasConf ? Math.round(f.confidence * 100) : null;
    const hasBox = f.boxes && f.boxes.length > 0;
    const guide = D.analysisModel.COVERAGE.find(x => x.id === f.conditionId);
    const modality = guide ? guide.required : 'بسته به معاینه تخصصی';
    const teeth = (f.teeth || []);
    return `
      <article class="card finding-card sev-${sev}" data-finding="${idx}" data-cond="${D.esc(f.conditionId)}">
        <div class="fc-head">
          <div class="fc-title">
            <span class="fc-ico"><i data-lucide="${c.icon || 'circle-dot'}"></i></span>
            <span class="fc-name">
              <strong>${D.esc(c.fa)} <span class="badge badge-med" style="height:20px;vertical-align:1px">یافته مشکوک مدل</span></strong>
              <small>${D.esc(c.en || '')}</small>
            </span>
          </div>
          <div class="fc-badges">
            <span class="badge badge-none">شدت: قابل تعیین نیست</span>
            <span class="badge badge-info"><i data-lucide="cpu"></i>مدل</span>
          </div>
        </div>

        ${hasConf ? `
          <div class="fc-conf">
            <span class="fc-conf-label">امتیاز اطمینان مدل</span>
            <div class="progress ${sev === 'none' ? '' : sev}"><span style="width:${confPct}%"></span></div>
            <span class="fc-conf-val">${D.faDigits(confPct)}٪</span>
          </div>` : `<div class="fc-conf"><span class="fc-conf-label">امتیاز اطمینان: توسط مدل ارائه نشده</span></div>`}

        <p class="fc-desc">${D.esc(f._desc || c.desc || '')}</p>

        <div class="fc-grid">
          <div class="fc-cell">
            <span class="lbl"><i data-lucide="map-pin"></i>ناحیه / دندان درگیر</span>
            ${f.region ? `<div>${D.esc(f.region)}</div>` : `<div class="muted-3">مدل داده مکانی ارائه نکرده است</div>`}
            ${teeth.length ? `<div class="mt-4" style="display:flex;gap:4px;flex-wrap:wrap">${teeth.map((t) => `<span class="region-tag">دندان ${D.esc(t)}</span>`).join('')}</div>` : ''}
          </div>
          <div class="fc-cell">
            <span class="lbl"><i data-lucide="scan-line"></i>نوع تصویر و اطلاعات موردنیاز</span>
            <div>${D.esc(modality)}</div>
          </div>
          <div class="fc-cell">
            <span class="lbl"><i data-lucide="activity"></i>شدت احتمالی</span>
            <div>قابل تعیین نیست؛ امتیاز مدل نشان‌دهنده شدت نیست.</div>
          </div>
          <div class="fc-cell">
            <span class="lbl"><i data-lucide="stethoscope"></i>پیگیری بالینی پیشنهادی</span>
            <div>${D.esc(f._next || c.next || '—')}</div>
          </div>
        </div>

        <div class="fc-foot">
          ${hasBox ? `<button class="btn btn-secondary btn-sm" type="button" data-focus-box="${idx}"><i data-lucide="crosshair"></i>نمایش روی تصویر</button>` : `<span class="small muted-3"><i data-lucide="info" style="width:12px;height:12px;display:inline-block;vertical-align:-2px"></i> بدون کادر مکانی</span>`}
          ${teeth.length ? `<button class="btn btn-ghost btn-sm" type="button" data-focus-tooth="${D.esc(teeth[0])}"><i data-lucide="scan-search"></i>نمایش دندان ${D.esc(teeth[0])} در نمودار</button>` : ''}
          <span class="spacer"></span>
          ${f.status === 'suspected' ? `<span class="badge badge-med">نیازمند بررسی بالینی</span>` : ''}
        </div>
      </article>`;
  }

  function summaryHtml(a, patient) {
    const ov = a.overall || { level: 'none', title: '—', text: '' };
    const q = a.quality;
    const src = a.modality ? ({ panoramic: 'رادیوگرافی پانورامیک', bitewing: 'رادیوگرافی بایت‌وینگ', periapical: 'رادیوگرافی پری‌اپیکال', intraoral: 'عکس داخل‌دهانی' }[a.modality] || 'تصویر بارگذاری‌شده') : 'تصویر بارگذاری‌شده';
    const detCount = (a.findings || []).reduce((n, f) => n + ((f.boxes && f.boxes.length) || 0), 0);
    return `
      <div class="card">
        <div class="card-head"><h3><i data-lucide="clipboard-list"></i>خلاصه تحلیل</h3>${statusBadge(a.status || 'completed')}</div>
        <div class="card-body">
          <div class="overall-box ${ov.level}">
            <div class="overall-top">
              <span class="risk-dot ${(D.RISK[ov.level] || D.RISK.none).cls}"></span>
              <span>${D.esc(ov.title || 'ارزیابی کلی')}</span>
            </div>
            <p>${D.esc(ov.text || '')}</p>
          </div>
          <div class="divider"></div>
          <div class="summary-list">
            <div class="summary-row"><span class="sr-label"><i data-lucide="scan-line"></i>شناسه تحلیل</span><span class="sr-val ltr">${D.esc(a.id)}</span></div>
            <div class="summary-row"><span class="sr-label"><i data-lucide="calendar-clock"></i>تاریخ و زمان تحلیل</span><span class="sr-val">${D.fmtJalali(a.createdAt, { time: true })}</span></div>
            <div class="summary-row"><span class="sr-label"><i data-lucide="user-round"></i>بیمار</span><span class="sr-val">${patient ? `<a class="link-btn" href="#/patients/${encodeURIComponent(patient.id)}">${D.esc(patient.name)}</a> <span class="ltr xsmall muted-3">${D.esc(patient.id)}</span>` : '<span class="muted-3">ثبت نشده</span>'}</span></div>
            <div class="summary-row"><span class="sr-label"><i data-lucide="image"></i>منبع تصویر</span><span class="sr-val">${D.esc(src)}</span></div>
            <div class="summary-row"><span class="sr-label"><i data-lucide="gauge"></i>وضعیت کیفیت تصویر</span><span class="sr-val">${q ? `${D.esc(q.verdictFa)} <span class="muted-3">(${D.faDigits(q.score)}/۱۰۰ · ${D.faDigits(q.width)}×${D.faDigits(q.height)})</span>` : '<span class="muted-3">اندازه‌گیری نشده</span>'}</span></div>
            <div class="summary-row"><span class="sr-label"><i data-lucide="cpu"></i>مدل / موتور</span><span class="sr-val"><span class="badge badge-low" style="height:20px"><i data-lucide="cpu"></i>${D.esc((a.model && a.model.name) || 'YOLO11')}</span> <span class="muted-3">نسخه ${D.esc((a.model && a.model.version) || '1.0.0')}${a.inferenceMs ? ' · ' + D.faDigits(a.inferenceMs) + 'ms' : ''}</span></span></div>
            <div class="summary-row"><span class="sr-label"><i data-lucide="list-checks"></i>یافته‌ها</span><span class="sr-val">${D.faDigits((a.findings || []).length)} دسته (${D.faDigits(detCount)} کادر)${(a.notEvaluated || []).length ? ` · ${D.faDigits(a.notEvaluated.length)} دسته ارزیابی‌نشده` : ''}</span></div>
          </div>
        </div>
        <div class="card-foot" style="display:flex;gap:8px;flex-wrap:wrap">
          <a class="btn btn-primary btn-sm" href="#/reports?analysis=${encodeURIComponent(a.id)}"><i data-lucide="file-text"></i>گزارش پزشکی</a>
          <a class="btn btn-secondary btn-sm" href="#/diagnose${patient ? '?patient=' + encodeURIComponent(patient.id) : ''}"><i data-lucide="image-plus"></i>تحلیل جدید${patient ? ' برای همین بیمار' : ''}</a>
        </div>
      </div>`;
  }

  function viewerCardHtml(hasImage) {
    return `
      <div class="card" style="overflow:hidden">
        <div class="card-head">
          <h3><i data-lucide="scan-eye"></i>نمایشگر تصویر و نواحی مشکوک</h3>
          <small>چرخ ماوس: زوم · کشیدن: جابه‌جایی · دوبار کلیک: بزرگ‌نمایی</small>
        </div>
        ${hasImage ? `<div id="an-viewer"></div>
        <div class="viewer-legend" id="an-legend">
          <span class="vl-item" style="--c:#10b981"><span class="vl-swatch"></span>خطر کم</span>
          <span class="vl-item" style="--c:#f59e0b"><span class="vl-swatch"></span>خطر متوسط</span>
          <span class="vl-item" style="--c:#ef4444"><span class="vl-swatch"></span>خطر بالا</span>
          <span class="vl-item nodata"><span class="vl-swatch"></span>بدون داده مکانی</span>
          <span class="legend-note">کادرها خروجی واقعی مدل YOLO روی همین تصویر هستند؛ رنگ هر کادر سطح اولویت یافته را نشان می‌دهد.</span>
        </div>` : `<div class="empty-state">
          <div class="empty-icon"><i data-lucide="image-off"></i></div>
          <strong>تصویر برای این تحلیل در دسترس نیست</strong>
          <p>تصویر این تحلیل در این مرورگر نگه داشته نشده یا حذف شده است. برای ثبت مجدد، تحلیل جدیدی اجرا کنید.</p>
          <a class="btn btn-primary btn-sm" href="#/diagnose"><i data-lucide="image-plus"></i>تحلیل جدید</a>
        </div>`}
      </div>`;
  }

  function chartCardHtml(a) {
    const teethMap = D.analysisModel.teethMap(a.findings || []);
    const chartHtml = D.dentalChart.html({ findingsByTooth: teethMap, missing: [], selected: null });
    return `
      <div class="card">
        <div class="card-head">
          <h3><i data-lucide="grid-3x3"></i>نمودار دندان‌ها (FDI)</h3>
          <small>دندان‌های دارای یافتهٔ ثبت‌شده رنگی مشخص شده‌اند</small>
        </div>
        <div id="an-chart">${chartHtml}</div>
      </div>`;
  }

  function findingsListHtml(a) {
    const findings = a.findings || [];
    const classes = a.model && a.model.classes ? Object.values(a.model.classes) : [];
    const known = new Set(classes.length ? classes : ['caries','periapical','bone','impacted','periodontal']);
    const rows = D.analysisModel.COVERAGE.map((c) => {
      const f = findings.find(x => x.conditionId === c.id);
      const covered = known.has(c.id);
      const state = f ? 'یافته مشکوک' : 'عدم امکان ارزیابی';
      const reason = f ? 'کادر پیشنهادی مدل؛ تأییدنشده' : covered
        ? 'خروجی بالاتر از آستانه ثبت نشده؛ بیماری رد نمی‌شود و نوع تصویر تأیید نشده است.'
        : 'مدل این مورد را پشتیبانی نمی‌کند.';
      const loc = f && f.region ? f.region : (f && f.boxes && f.boxes.length ? 'کادر تقریبی روی تصویر؛ شماره دندان مشخص نیست' : 'نامشخص');
      const score = f && Number.isFinite(f.confidence) ? D.faDigits(Math.round(f.confidence * 100)) + '٪' : 'ناموجود';
      return `<div class="card card-pad" style="margin-top:10px">
        <div class="row between wrap"><strong>${D.esc(c.name)}</strong><span class="badge ${f ? 'badge-med' : 'badge-none'}">${state}</span></div>
        <p class="small muted-3">${D.esc(reason)}</p>
        <div class="fc-grid">
          <div class="fc-cell"><span class="lbl">تصویر / اطلاعات موردنیاز</span><div>${D.esc(c.required)}</div></div>
          <div class="fc-cell"><span class="lbl">محل یافته</span><div>${D.esc(loc)}</div></div>
          <div class="fc-cell"><span class="lbl">شدت احتمالی</span><div>قابل تعیین نیست</div></div>
          <div class="fc-cell"><span class="lbl">امتیاز مدل</span><div>${score}</div></div>
        </div></div>`;
    }).join('');
    return `<div class="callout callout-warn"><i data-lucide="info"></i><span>یافته شناسایی‌شده یعنی نشانه ثبت‌شده توسط مدل، نه تشخیص قطعی. با مدل آزمایشی فعلی همه خروجی‌های خودکار مشکوک‌اند. نبود کادر به معنی سلامت نیست؛ نوع تصویر خودکار تأیید نمی‌شود.</span></div>
      <div class="findings-stack mt-16">${findings.map((f, i) => findingCardHtml(f, i, a)).join('')}</div>
      <details class="card card-pad mt-16"><summary><strong>وضعیت هر مورد و اطلاعات موردنیاز (${D.faDigits(D.analysisModel.COVERAGE.length)} مورد)</strong></summary>${rows}</details>`;
  }

  D.views.analysis = {
    title: 'نتیجه تحلیل',
    render(root, query, ctx) {
      const parts = (ctx && ctx.params) || [];
      let id = parts[0] || (query && query.id);
      // «تحلیل تصاویر» بدون شناسه → آخرین تحلیل ثبت‌شده (در صورت وجود)
      if (!id) {
        const latest = D.store.analyses().slice().sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt))[0];
        if (latest) id = latest.id;
      }
      const rec = id ? D.store.analysis(decodeURIComponent(id)) : null;
      if (!rec) {
        root.innerHTML = `<div class="view-enter">${D.ui.pageHead({ eyebrow: 'نتایج', title: id ? 'تحلیل یافت نشد' : 'هنوز تحلیلی ثبت نشده است', sub: id ? 'شناسه تحلیل در این مرورگر یافت نشد.' : 'برای مشاهده نتایج، ابتدا یک تصویر را در بخش تشخیص هوشمند تحلیل کنید.' })}
          ${D.ui.emptyState({
            icon: id ? 'file-x' : 'scan-eye',
            title: id ? 'تحلیل موردنظر پیدا نشد' : 'نتیجه‌ای برای نمایش نیست',
            text: id ? 'ممکن است حذف شده باشد یا شناسه اشتباه باشد.' : 'پس از اجرای تحلیل، نتیجه به‌صورت خودکار در همین صفحه نمایش داده می‌شود.',
            action: id ? '<a class="btn btn-primary btn-sm" href="#/history"><i data-lucide="history"></i>بازگشت به تاریخچه</a>' : '<a class="btn btn-primary btn-sm" href="#/diagnose"><i data-lucide="brain-circuit"></i>شروع تشخیص هوشمند</a>',
          })}
        </div>`;
        D.refreshIcons(root);
        return null;
      }
      const a = D.analysisModel.hydrate(rec);
      const patient = a.patientId ? D.store.patient(a.patientId) : null;
      VIEW.selectedTooth = null;

      const stage = document.createElement('div');
      root.innerHTML = `
        <div class="view-enter">
          <div class="an-hero">
            <div class="an-hero-main">
              <span class="an-hero-ico"><i data-lucide="scan-eye"></i></span>
              <div>
                <h1 class="an-title">نتیجه تحلیل <span class="badge badge-info"><i data-lucide="cpu"></i>مدل YOLO11</span></h1>
                <div class="an-meta">
                  <span><i data-lucide="hash"></i><bdi dir="ltr">${D.esc(a.id)}</bdi></span>
                  <span><i data-lucide="calendar-clock"></i>${D.fmtJalali(a.createdAt, { time: true })}</span>
                  <span><i data-lucide="user-round"></i>${patient ? D.esc(patient.name) : 'بدون بیمار'}</span>
                </div>
              </div>
            </div>
            <div class="page-actions">
              <button class="btn btn-secondary btn-sm" id="an-export-json" type="button"><i data-lucide="file-json"></i>خروجی JSON</button>
              <a class="btn btn-primary" href="#/reports?analysis=${encodeURIComponent(a.id)}"><i data-lucide="file-text"></i>گزارش پزشکی</a>
            </div>
          </div>

          <div class="an-grid">
            <div class="an-col">
              ${viewerCardHtml(true)}
              ${chartCardHtml(a)}
            </div>
            <div class="an-col">
              <div id="an-summary">${summaryHtml(a, patient)}</div>
              <div class="card card-pad" id="an-tooth-panel"></div>
            </div>
          </div>

          <div class="mt-24">
            <div class="row between wrap mb-12">
              <h2 style="font-size:17px;font-weight:700;display:flex;align-items:center;gap:8px"><i data-lucide="list-checks" style="color:var(--cyan)"></i>یافته‌های تحلیل</h2>
              <span class="small muted-3">امتیاز اطمینان مدل معیار قطعیت یا احتمال بالینی نیست</span>
            </div>
            <div id="an-findings">${findingsListHtml(a)}</div>
          </div>

          <div class="callout callout-warn mt-24">
            <i data-lucide="triangle-alert"></i>
            <span><strong>سلب مسئولیت:</strong> این خروجی پیش‌بینی یک مدل هوش مصنوعی آموزش‌دیده است و «تشخیص قطعی» محسوب نمی‌شود؛ یافته‌ها اولیه‌اند و تصمیم درمانی فقط با معاینه دندان‌پزشک مجاز است.</span>
          </div>
        </div>`;
      D.refreshIcons(root);
      return { a, patient };
    },

    async mount(root, query, ctx) {
      const state = ctx && ctx.result;
      if (!state) return;
      const { a, patient } = state;

      // ---- image source: always from the server (stored with the analysis)
      let imgUrl = null;
      const id = a.id;
      if (a.imageAvailable !== false) imgUrl = D.analysisModel.imageUrl(a);
      VIEW.imgUrl = imgUrl;

      // ---- viewer
      const viewerHost = D.$('#an-viewer', root);
      if (viewerHost && !imgUrl) {
        const card = viewerHost.closest('.card');
        const legend = root.querySelector('#an-legend');
        if (legend) legend.remove();
        viewerHost.innerHTML = D.ui.emptyState({
          icon: 'image-off', title: 'تصویر برای این تحلیل در دسترس نیست',
          text: 'تصویر این تحلیل در این مرورگر نگه داشته نشده یا حذف شده است. برای ثبت مجدد، تحلیل جدیدی اجرا کنید.',
          action: '<a class="btn btn-primary btn-sm" href="#/diagnose"><i data-lucide="image-plus"></i>تحلیل جدید</a>',
        });
        if (card) card.querySelectorAll('.pv-chip').forEach((c) => c.remove());
      }
      if (viewerHost && imgUrl) {
        const boxes = [];
        (a.findings || []).forEach((f, fi) => {
          (f.boxes || []).forEach((b) => {
            const c = D.conditionById(f.conditionId) || {};
            boxes.push(Object.assign({}, b, {
              conditionId: f.conditionId, risk: f.risk, findingIndex: fi,
              label: b.label || D.condName(f.conditionId),
              color: (D.RISK[f.risk] || {}).color || c.color || '#f59e0b',
              hidden: false,
            }));
          });
        });
        if (VIEW.viewer) { try { VIEW.viewer.destroy(); } catch (e) {} }
        VIEW.viewer = new D.ImageViewer(viewerHost, {
          src: imgUrl, alt: 'تصویر تحلیل ' + a.id, boxes,
          showBoxes: true, allowRotate: true,
          onBoxClick: (i, b) => {
            // highlight the matching finding card
            const card = root.querySelector(`.finding-card[data-finding="${b.findingIndex}"]`);
            if (card) {
              card.scrollIntoView({ behavior: 'smooth', block: 'center' });
              card.style.outline = '2px solid rgba(56,189,248,.7)';
              setTimeout(() => { card.style.outline = ''; }, 1600);
            }
          },
        });
        if (a.rotation) { VIEW.viewer.state.rotate = a.rotation; VIEW.viewer.apply(); }
      }

      // ---- dental chart
      const chartHost = D.$('#an-chart', root);
      if (chartHost) {
        const teethMap = D.analysisModel.teethMap(a.findings || []);
        const panel = D.$('#an-tooth-panel', root);
        const updatePanel = (fdi) => {
          VIEW.selectedTooth = fdi;
          if (panel) {
            panel.innerHTML = D.dentalChart.panelHtml(fdi, teethMap, { canReport: true, analysisId: a.id, patientId: a.patientId });
            D.refreshIcons(panel);
          }
        };
        D.dentalChart.mount(chartHost, {
          onSelect: (fdi) => {
            updatePanel(fdi);
            // highlight matching boxes on viewer
            if (VIEW.viewer) {
              const idxs = [];
              D.$$('.viewer-box', VIEW.viewer.boxLayer).forEach((el, i) => {
                const b = VIEW.viewer.o.boxes[i];
                if (b && (b.findingIndex !== undefined)) {
                  const f = a.findings[b.findingIndex];
                  if (f && f.teeth && f.teeth.includes(fdi)) idxs.push(i);
                }
              });
              if (idxs.length) VIEW.viewer.setActiveBox(idxs[0]);
            }
          },
        });
        updatePanel(null);
      }

      // ---- finding card actions
      root.addEventListener('click', (e) => {
        const focusBox = e.target.closest('[data-focus-box]');
        if (focusBox) {
          const fi = Number(focusBox.dataset.focusBox);
          if (VIEW.viewer) {
            const idx = VIEW.viewer.o.boxes.findIndex((b) => b.findingIndex === fi);
            if (idx >= 0) {
              VIEW.viewer.stage.scrollIntoView({ behavior: 'smooth', block: 'center' });
              VIEW.viewer.setActiveBox(idx);
              VIEW.viewer.zoom(VIEW.viewer.state.scale < 1.5 ? 1.6 / VIEW.viewer.state.scale : 1);
            } else {
              D.toast('کادر مکانی موجود نیست', { type: 'info', message: 'برای این یافته داده‌ی موقعیت مکانی در دسترس نیست.' });
            }
          }
          return;
        }
        const focusTooth = e.target.closest('[data-focus-tooth]');
        if (focusTooth) {
          const fdi = focusTooth.dataset.focusTooth;
          const btn = root.querySelector(`.dc-tooth[data-tooth="${fdi}"]`);
          if (btn) {
            btn.click();
            btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          return;
        }
      });

      // ---- export JSON
      const exp = D.$('#an-export-json', root);
      if (exp) exp.addEventListener('click', () => {
        const json = D.analysisModel.toExportJson(a, patient);
        D.download(`DentAI-Analysis-${a.id}.json`, JSON.stringify(json, null, 2), 'application/json;charset=utf-8');
        D.toast('خروجی JSON دانلود شد', { type: 'success', message: 'شامل یافته‌ها، کادرها و متادیتای مدل.' });
      });

      // ---- update delete? (history page handles delete)
      if (ctx && ctx.paramTooth) {
        const btn = root.querySelector(`.dc-tooth[data-tooth="${ctx.paramTooth}"]`);
        if (btn) setTimeout(() => btn.click(), 300);
      }
    },

    unmount() {
      if (VIEW.viewer) { try { VIEW.viewer.destroy(); } catch (e) {} VIEW.viewer = null; }
      if (VIEW.imgUrl && VIEW.imgUrl.startsWith('blob:')) { /* keep in cache */ }
    },
  };
})();
