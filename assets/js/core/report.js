/* =====================================================================
   DentAI — report.js
   تولید گزارش پزشکی: برگه HTML (برای چاپ) + PDF (html2canvas + jsPDF).
   گزارش بر پایه خروجی واقعی مدل YOLO ساخته می‌شود و سلب مسئولیت بالینی دارد.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  /* small inline icons for the report sheet (lucide markup is replaced at runtime) */
  const ICONS = {
    user: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    scan: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/><path d="m14 14 3 3"/></svg>',
    list: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/></svg>',
    clip: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/></svg>',
    alert: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
    tooth: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.2C10.4 4.6 6.9 4.5 5.4 7c-1.4 2.4 0 4.6.7 6.7.7 2 .4 5.5 2 5.5 1.4 0 1.2-3 2.4-4.4.8-1 2.2-1 3 0 1.2 1.4 1 4.4 2.4 4.4 1.6 0 1.3-3.5 2-5.5.7-2.1 2.1-4.3.7-6.7C17.1 4.5 13.6 4.6 12 6.2Z"/></svg>',
  };
  D.REPORT_ICONS = ICONS;

  const LOGO = `<svg viewBox="0 0 48 48" width="42" height="42" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="rlg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2563eb"/><stop offset="1" stop-color="#06b6d4"/></linearGradient></defs><rect width="48" height="48" rx="13" fill="url(#rlg)"/><path d="M24 12.4c-3.2-3.3-10.3-3.5-13.2 1.6-2.8 4.9-.1 9.3 1.4 13.5 1.4 4.1.8 11.1 3.9 11.1 2.8 0 2.5-6 4.8-8.8 1.7-2.1 4.5-2.1 6.2 0 2.3 2.8 2 8.8 4.8 8.8 3.1 0 2.5-7 3.9-11.1 1.5-4.2 4.2-8.6 1.4-13.5-2.9-5.1-10-4.9-13.2-1.6Z" fill="#fff"/><path d="M15 20.5h5.2l2-3 2.6 5.5 1.8-2.5H34" fill="none" stroke="#0ea5e9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  function riskLabel(level) {
    return { high: 'خطر بالا', med: 'خطر متوسط', low: 'خطر کم', none: 'ارزیابی نشده' }[level] || 'ارزیابی نشده';
  }

  /**
   * ساخت HTML برگه گزارش
   * @param {object} analysis رکورد تحلیل (شامل findings نرمال‌شده)
   * @param {object} patient بیمار مرتبط
   * @param {object} extras { imgDataUrl, withBoxes, toothFilter }
   */
  function buildSheetHtml(analysis, patient, extras) {
    const x = Object.assign({ imgDataUrl: '', withBoxes: true, toothFilter: null }, extras || {});
    const findings = (analysis.findings || []).filter((f) => !x.toothFilter || (f.teeth || []).includes(x.toothFilter));
    const idLabel = D.esc(analysis.id);
    const createdAt = analysis.createdAt ? new Date(analysis.createdAt) : new Date();
    const p = patient || { name: 'بدون بیمار', id: '—' };
    const overall = (analysis.overall) || D.analysisModel.overallFromFindings(findings);
    const q = analysis.quality || null;

    /* image + boxes */
    let imgHtml = '';
    if (x.imgDataUrl) {
      const dims = analysis.imageMeta || {};
      const boxesHtml = x.withBoxes ? findings.flatMap((f) => (f.boxes || []).map((b) => {
        const c = (D.conditionById(f.conditionId) || {}).color || '#f59e0b';
        const cls = ['high', 'med', 'low'].includes(f.risk) ? f.risk : 'none';
        const label = `${D.condName(f.conditionId)}${f.teeth && f.teeth.length ? ' — ' + f.teeth.join('، ') : ''}`;
        return `<div class="rs-box" style="left:${(b.x * 100).toFixed(3)}%;top:${(b.y * 100).toFixed(3)}%;width:${(b.w * 100).toFixed(3)}%;height:${(b.h * 100).toFixed(3)}%;--c:${D.RISK[cls] ? D.RISK[cls].color : c}"><span>${D.esc(label)}</span></div>`;
      })).join('') : '';
      imgHtml = `<div class="rs-imgcard">
          <div class="rs-img-wrap"><img src="${x.imgDataUrl}" alt="تصویر تحلیل">${boxesHtml}</div>
          <div class="rs-img-cap"><span>تصویر تحلیل — بارگذاری‌شده توسط کاربر</span><span>${x.withBoxes && findings.some((f) => (f.boxes || []).length) ? 'کادرها: خروجی مدل YOLO11' : 'بدون کادر'}</span></div>
        </div>`;
    } else {
      imgHtml = `<div class="rs-card"><div class="rs-card-body" style="text-align:center;color:#8492a8;font-size:10px;padding:30px 10px">تصویر این تحلیل در دسترس نیست.</div></div>`;
    }

    /* findings table rows */
    const rows = findings.length ? findings.map((f) => {
      const c = D.conditionById(f.conditionId) || { fa: f.conditionId };
      const sev = ['high', 'med', 'low'].includes(f.risk) ? f.risk : 'none';
      const conf = (f.confidence !== null && f.confidence !== undefined) ? `<span class="t-conf">${D.faDigits(Math.round(f.confidence * 100))}٪</span>` : '<span class="no-data">—</span>';
      const region = f.region ? D.esc(f.region) : '<span class="no-data">—</span>';
      const teeth = f.teeth && f.teeth.length ? `<span dir="ltr">${D.esc(f.teeth.join('، '))}</span>` : '<span class="no-data">—</span>';
      return `<tr>
        <td class="t-name">${D.esc(c.fa)}${f.status === 'suspected' ? ' <span class="no-data">(مشکوک)</span>' : ''}</td>
        <td><span class="t-sev ${sev}">${riskLabel(f.risk)}</span></td>
        <td style="text-align:center">${conf}</td>
        <td>${region}</td>
        <td style="text-align:center">${teeth}</td>
      </tr>`;
    }).join('') : `<tr><td colspan="5" style="text-align:center;color:#8492a8;padding:16px">یافته‌ای برای این تحلیل ثبت نشده است.</td></tr>`;

    /* findings details */
    const detailCards = findings.map((f) => {
      const c = D.conditionById(f.conditionId) || { fa: f.conditionId, desc: '', next: '' };
      const sev = ['high', 'med', 'low'].includes(f.risk) ? f.risk : 'none';
      return `<div class="rs-finding">
          <div class="rs-finding-top"><strong>${D.esc(c.fa)} — ${riskLabel(f.risk)}${f.count && f.count > 1 ? ` · ${D.faDigits(f.count)} کادر` : ''}</strong><span class="t-sev ${sev}">شناسایی‌شده توسط مدل</span></div>
          <p>${D.esc(c.desc)}</p>
          <p class="rs-next"><b>اقدام پیشنهادی:</b> ${D.esc(c.next)}</p>
        </div>`;
    }).join('');

    /* clinical recommendations derived from findings */
    const recs = [];
    const has = (id) => findings.some((f) => f.conditionId === id);
    if (has('caries')) recs.push('ارزیابی بالینی دندان‌های دارای یافته پوسیدگی و تصمیم‌گیری درباره ترمیم.');
    if (has('periapical') || has('caries')) recs.push('بررسی سلامت پالپ با تست‌های حیاتی و در صورت نیاز رادیوگرافی دقیق‌تر.');
    if (has('gingivitis') || has('plaque') || has('calculus')) recs.push('بهبود کنترل پلاک (مسواک نرم، نخ دندان) و جرم‌گیری حرفه‌ای در صورت تأیید بالینی.');
    if (has('periodontal') || has('bone')) recs.push('ارزیابی پریودنتال شامل اندازه‌گیری عمق پاکت و بررسی تحلیل استخوان.');
    if (has('impacted')) recs.push('بررسی موقعیت دندان نهفته و رابطه آن با ساختارهای مجاور پیش از تصمیم درمانی.');
    if (has('enamel') || has('fracture')) recs.push('بررسی سایش/ترک‌های مینا و عوامل مستعدکننده (براکسیزم، رژیم اسیدی، ضربه).');
    recs.push('مقایسه یافته‌های این گزارش با معاینه بالینی و در صورت لزوم تکرار تصویربرداری با کیفیت بالاتر.');
    recs.push('ثبت نتیجه معاینه دندان‌پزشک در پرونده و تعیین فاصله پیگیری مناسب.');

    const qText = q ? `${q.verdictFa} (${D.faDigits(q.score)} از ۱۰۰) — ${D.faDigits(q.width)}×${D.faDigits(q.height)} پیکسل` : 'اندازه‌گیری نشده';

    return `
    <div class="report-sheet" dir="rtl">
      <div class="rs-watermark"><span>AI ANALYSIS</span></div>
      <div class="rs-band">
        <div class="rs-brand">${LOGO}<div><strong>Dent<span>AI</span></strong><small>پلتفرم هوشمند تحلیل تصاویر دندان‌پزشکی</small></div></div>
        <div class="rs-doc"><strong>DENTAL ANALYSIS REPORT</strong><small>گزارش تحلیل تصویر دندان‌پزشکی</small><br><small class="rs-id">${idLabel}</small></div>
      </div>
      <div class="rs-body">
        <div class="rs-chips">
          <span class="rs-chip ai">خروجی مدل هوش مصنوعی — پیش‌بینی اولیه، نیازمند تأیید دندان‌پزشک</span>
          <span class="rs-chip">تاریخ تحلیل: ${D.fmtJalali(createdAt, { time: true })}</span>
          <span class="rs-chip">مدل: ${D.esc((analysis.model && analysis.model.name) || 'DentAI YOLO11')} — ${D.esc((analysis.model && analysis.model.version) || '1.0.0')}</span>
        </div>

        <div class="rs-cols">
          <div class="rs-col" style="flex:0 0 34%">
            <div class="rs-card">
              <div class="rs-card-head">${ICONS.user}<span>اطلاعات بیمار</span></div>
              <div class="rs-card-body"><div class="rs-kv">
                <div class="rs-kv-row"><b>نام بیمار</b><span>${D.esc(p.name)}</span></div>
                <div class="rs-kv-row"><b>شناسه بیمار</b><span dir="ltr">${D.esc(p.id)}</span></div>
                <div class="rs-kv-row"><b>سن</b><span>${p.age ? D.faDigits(p.age) + ' سال' : '—'}</span></div>
                <div class="rs-kv-row"><b>جنسیت</b><span>${D.esc(p.gender || '—')}</span></div>
              </div></div>
            </div>
          </div>
          <div class="rs-col">
            <div class="rs-card">
              <div class="rs-card-head">${ICONS.scan}<span>اطلاعات تحلیل</span></div>
              <div class="rs-card-body"><div class="rs-kv">
                <div class="rs-kv-row"><b>شناسه تحلیل</b><span dir="ltr">${idLabel}</span></div>
                <div class="rs-kv-row"><b>تاریخ و زمان</b><span>${D.fmtJalali(createdAt, { time: true })}</span></div>
                <div class="rs-kv-row"><b>کیفیت تصویر</b><span>${D.esc(qText)}</span></div>
                <div class="rs-kv-row"><b>ارزیابی کلی</b><span>${D.esc(overall.title || riskLabel(overall.level))}</span></div>
                <div class="rs-kv-row"><b>تعداد یافته‌ها</b><span>${D.faDigits(findings.length)} مورد ${x.toothFilter ? '(فیلترشده برای دندان ' + D.faDigits(x.toothFilter) + ')' : ''}</span></div>
              </div></div>
            </div>
          </div>
        </div>

        <div style="margin-bottom:18px">${imgHtml}</div>

        <div class="rs-section-title">${ICONS.list}<span>یافته‌های تحلیل</span><small>امتیاز اطمینان مدل؛ احتمال بالینی کالیبره‌شده نیست</small></div>
        <table class="rs-table">
          <thead><tr><th>یافته</th><th>سطح خطر</th><th style="text-align:center">امتیاز اطمینان</th><th>ناحیه / دندان</th><th style="text-align:center">شماره FDI</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>

        <div class="rs-section-title">${ICONS.tooth}<span>شرح یافته‌ها</span></div>
        <div class="rs-findings">${detailCards || '<p style="color:#8492a8">یافته‌ای ثبت نشده است.</p>'}</div>

        <div class="rs-section-title">${ICONS.clip}<span>توصیه‌های بالینی پیشنهادی</span><small>بر پایه یافته‌های مدل</small></div>
        <div class="rs-recs">${recs.map((r) => `<div class="rs-rec">${D.esc(r)}</div>`).join('')}</div>

        <div class="rs-disclaimer">${ICONS.alert}
          <div><strong>سلب مسئولیت پزشکی — مهم</strong>
          این گزارش به‌صورت خودکار بر پایهٔ خروجی مدل بینایی ماشین DentAI (YOLO11 آموزش‌دیده روی رادیوگرافی‌های پانورامیک برچسب‌خورده) تولید شده است. یافته‌ها «پیش‌بینی مدل» و اولیه هستند و به‌هیچ‌وجه تشخیص پزشکی قطعی محسوب نمی‌شوند؛ امتیاز اطمینان مدل احتمال بالینی کالیبره‌شده یا قطعیت بالینی نیست. مدل فقط پنج دسته را ارزیابی می‌کند و سایر موارد «ارزیابی‌نشده» هستند — که به معنای سالم بودن نیست. هرگونه تصمیم درمانی باید تنها پس از معاینه حضوری و ارزیابی دندان‌پزشک مجاز و در صورت لزوم با تصویربرداری تشخیصی استاندارد اتخاذ شود.</div>
        </div>

        <div class="rs-foot">
          <div>DentAI v1.0.0 — سند تولیدشده در ${D.fmtJalali(new Date(), { time: true })}</div>
          <div class="rs-sign"><span class="line"></span>مهر و امضای دندان‌پزشک</div>
        </div>
      </div>
    </div>`;
  }

  /* ---------- render into print root and call print ---------- */
  D.report = {
    buildSheetHtml,

    print(analysis, patient, extras) {
      const root = document.getElementById('print-root');
      root.innerHTML = buildSheetHtml(analysis, patient, extras);
      // wait for images/fonts
      const imgs = D.$$('img', root);
      Promise.all(imgs.map((im) => im.complete ? Promise.resolve() : new Promise((res) => { im.onload = res; im.onerror = res; })))
        .then(() => setTimeout(() => { window.print(); }, 250));
    },

    /** PDF via html2canvas → jsPDF (A4 multi-page-safe scale) */
    async pdf(analysis, patient, extras, opts) {
      const o = opts || {};
      const stage = document.getElementById('pdf-stage');
      const sheet = D.el(buildSheetHtml(analysis, patient, extras));
      stage.innerHTML = '';
      stage.appendChild(sheet);
      // ensure images loaded
      const imgs = D.$$('img', stage);
      await Promise.all(imgs.map((im) => im.complete ? Promise.resolve() : new Promise((res) => { im.onload = res; im.onerror = res; })));
      if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) {} }
      await D.sleep(60);

      if (!window.html2canvas || !window.jspdf || !window.jspdf.jsPDF) {
        stage.innerHTML = '';
        throw new Error('کتابخانه‌های PDF در دسترس نیستند.');
      }
      const canvas = await window.html2canvas(sheet, {
        scale: 2, backgroundColor: '#ffffff', useCORS: false, logging: false,
        windowWidth: sheet.scrollWidth, scrollX: 0, scrollY: 0,
      });
      stage.innerHTML = '';

      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      const pageW = 210, pageH = 297;
      const imgW = pageW;
      const imgH = (canvas.height * imgW) / canvas.width;
      let heightLeft = imgH;
      let position = 0;
      const imgData = canvas.toDataURL('image/jpeg', 0.93);
      pdf.addImage(imgData, 'JPEG', 0, position, imgW, imgH);
      heightLeft -= pageH;
      while (heightLeft > 0) {
        position -= pageH;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, imgW, imgH);
        heightLeft -= pageH;
      }
      const name = `DentAI-Report-${(analysis.id || 'analysis').replace(/[^\w-]/g, '')}.pdf`;
      if (o.share) {
        try {
          const blob = pdf.output('blob');
          const file = new File([blob], name, { type: 'application/pdf' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: 'گزارش DentAI', text: 'گزارش تحلیل DentAI' });
            return { shared: true, name };
          }
        } catch (e) { /* fall through to download */ }
      }
      pdf.save(name);
      return { saved: true, name };
    },

    /** fallback: open share via Web Share API with text link */
    async share(analysis, patient) {
      const text = `گزارش تحلیل DentAI — شناسه ${analysis.id} — بیمار: ${patient ? patient.name : '—'}\nاین خروجی مدل هوش مصنوعی است و جایگزین تشخیص دندان‌پزشک نمی‌شود.`;
      try {
        if (navigator.share) {
          await navigator.share({ title: 'گزارش DentAI', text });
          return { shared: true };
        }
        await navigator.clipboard.writeText(text);
        return { copied: true };
      } catch (e) {
        return { failed: true, error: e.message };
      }
    },
  };
})();
