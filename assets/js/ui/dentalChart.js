/* =====================================================================
   DentAI — dentalChart.js
   نمودار تعاملی دندان‌ها بر اساس سیستم شماره‌گذاری FDI.
   - دو قوس بالا (۱۱–۲۸) و پایین (۴۸–۳۱) با نمایش آینه‌ای صحیح
   - انتخاب دندان، هایلایت یافته‌های مشکوک، پنل جزئیات
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  /* FDI layouts as seen by the viewer (right side of patient is on viewer's left in RTL layout => mirror) */
  /* ترتیب نمایشی (اولین عضو = سمت راست صفحه در چیدمان RTL).
     نمودار «روبه‌روی بیمار» است: سمت راست بیمار (ربع‌های ۱ و ۴) در سمت چپ صفحه دیده می‌شود. */
  const UPPER = ['28', '27', '26', '25', '24', '23', '22', '21', '11', '12', '13', '14', '15', '16', '17', '18'];
  const LOWER = ['38', '37', '36', '35', '34', '33', '32', '31', '41', '42', '43', '44', '45', '46', '47', '48'];

  const TYPE_BY_POS = {
    incisor: [1, 2], canine: [3], premolar: [4, 5], molar: [6, 7, 8],
  };
  function toothType(fdi) {
    const q = parseInt(fdi[1], 10);
    for (const t in TYPE_BY_POS) if (TYPE_BY_POS[t].includes(q)) return t;
    return 'molar';
  }
  const TYPE_FA = { incisor: 'پیشین', canine: 'نیش', premolar: 'آسیای کوچک', molar: 'آسیای بزرگ' };
  function quadrantFa(fdi) {
    const q = fdi[0];
    return { '1': 'ربع اول — فک بالا راست', '2': 'ربع دوم — فک بالا چپ', '3': 'ربع سوم — فک پایین چپ', '4': 'ربع چهارم — فک پایین راست' }[q] || '';
  }

  /* SVG shapes — drawn in a 44x60 viewBox; crown at bottom (upper) or top (lower) */
  function toothSvg(fdi, isUpper) {
    const type = toothType(fdi);
    const num = parseInt(fdi[1], 10);
    let crown, roots;
    if (type === 'incisor') {
      crown = 'M12 22 h20 v18 q0 6 -3.2 8 h-13.6 q-3.2 -2 -3.2 -8 z';
      roots = num === 1 || num === 2 ? 'M19 30 V12 q3 -3.5 6 0 V30' : 'M19 30 V14 q3 -3 6 0 V30';
    } else if (type === 'canine') {
      crown = 'M12 22 q10 -5 20 0 l-1.6 17 q-.8 4 -3 6.4 l-5.4 4 l-5.4 -4 q-2.2 -2.4 -3 -6.4 z';
      roots = 'M19.2 32 V11 q2.8 -3 5.6 0 V32';
    } else if (type === 'premolar') {
      crown = 'M10.5 21 q11 -3 23 0 l-1.4 17 q-.7 4 -2.8 5.6 l-7.3 2.6 l-7.3 -2.6 q-2.1 -1.6 -2.8 -5.6 z';
      roots = 'M18.6 30 V13 q2.2 -2.4 3.4 0 q1.2 -2.4 3.4 0 V30';
    } else {
      crown = 'M8.5 21 q13.5 -4 27 0 l-1.5 16.5 q-.8 4 -3.6 5.5 l-8.4 3 l-8.4 -3 q-2.8 -1.5 -3.6 -5.5 z';
      roots = 'M15 29 V12 q3 -2.6 5 1 q2 -3.6 4 0 q2 -3.6 5 -1 V29';
    }
    // unflipped: roots at top, crown at bottom → natural for UPPER teeth.
    // lower teeth are flipped so the crown bites upward and roots point down.
    const flip = isUpper ? '' : 'translate(0 60) scale(1 -1)';
    return `<svg viewBox="0 0 44 60" aria-hidden="true">
      <g transform="${flip}">
        <path class="tooth-root-line" d="${roots}"/>
        <path class="tooth-body" d="${crown}"/>
        <path class="tooth-root-line" d="${crown}"/>
      </g>
    </svg>`;
  }

  /**
   * Stitch the chart HTML.
   * @param {object} opts
   *   findingsByTooth: { '36': [{conditionId, risk, confidence}], ... }
   *   missing: ['18', ...]
   *   selected: '36' | null
   *   interactive: true
   */
  D.dentalChart = {
    UPPER, LOWER, toothType, TYPE_FA, quadrantFa,

    html(opts) {
      const o = Object.assign({ findingsByTooth: {}, missing: [], selected: null, interactive: true }, opts || {});
      const missingSet = new Set(o.missing || []);
      const renderArch = (list, isUpper) => list.map((fdi) => {
        const findings = (o.findingsByTooth[fdi] || []);
        const topRisk = findings.length ? ['high', 'med', 'low'].find((r) => findings.some((f) => f.risk === r)) || 'low' : null;
        const isMissing = missingSet.has(fdi);
        const cls = ['dc-tooth'];
        if (isMissing) cls.push('missing');
        if (topRisk) cls.push('affected', topRisk);
        if (o.selected === fdi) cls.push('selected');
        const tip = D.dentalChart.tooltipText(fdi, findings, isMissing);
        return `<button type="button" class="${cls.join(' ')}" data-tooth="${fdi}" ${o.interactive ? '' : 'tabindex="-1"'}
            aria-label="دندان ${fdi}" aria-pressed="${o.selected === fdi}" title="${D.esc(tip)}"
            data-tip-title="${D.esc(this.toothTitle(fdi))}" data-tip-body="${D.esc(tip)}">
            ${topRisk ? `<span class="dc-dot" style="--tc:${D.RISK[topRisk].color}"></span>` : ''}
            ${isUpper ? `<span class="dc-num">${fdi}</span>${toothSvg(fdi, isUpper)}` : `${toothSvg(fdi, isUpper)}<span class="dc-num">${fdi}</span>`}
          </button>`;
      }).join('');

      return `
        <div class="dc-wrap">
          <div class="dc-inner">
            <div class="dc-arch-label"><span><i data-lucide="arrow-up"></i> فک بالا (ماگزیلا)</span><span>نمای روبه‌روی بیمار — سمت راست بیمار (ربع‌های ۱ و ۴) در سمت چپ صفحه</span></div>
            <div class="dc-arch upper" role="group" aria-label="دندان‌های فک بالا">${renderArch(UPPER, true)}</div>
            <div class="dc-midline" aria-hidden="true"></div>
            <div class="dc-arch lower" role="group" aria-label="دندان‌های فک پایین">${renderArch(LOWER, false)}</div>
          </div>
        </div>
        <div class="dc-legend">
          <span><i style="background:var(--success)"></i> یافته با خطر کم</span>
          <span><i style="background:var(--warning)"></i> یافته با خطر متوسط</span>
          <span><i style="background:var(--danger)"></i> یافته با خطر بالا</span>
          <span><i style="background:var(--tooth-empty);border:1px dashed var(--border-strong)"></i> دندان غایب</span>
          <span style="color:var(--text-3)">شماره‌گذاری بر اساس سیستم FDI</span>
        </div>`;
    },

    toothTitle(fdi) {
      return `دندان ${fdi} — ${TYPE_FA[toothType(fdi)]} — ${quadrantFa(fdi)}`;
    },
    tooltipText(fdi, findings, isMissing) {
      if (isMissing) return `دندان ${fdi} — غایب`;
      if (!findings || !findings.length) return `دندان ${fdi} — یافته‌ای گزارش نشده`;
      return findings.map((f) => `${D.condName(f.conditionId)} (${D.RISK[f.risk] ? D.RISK[f.risk].label : ''})`).join(' • ');
    },

    /**
     * Mount interactive behavior inside `root`.
     * opts: { findingsByTooth, missing, selected, onSelect(fdi), panelEl }
     */
    mount(root, opts) {
      const o = Object.assign({ onSelect: null, selected: null }, opts || {});
      const buttons = D.$$('.dc-tooth', root);
      buttons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const fdi = btn.dataset.tooth;
          const cur = root.querySelector('.dc-tooth.selected');
          if (cur) cur.classList.remove('selected');
          btn.classList.add('selected');
          buttons.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
          if (o.onSelect) o.onSelect(fdi, btn);
        });
        btn.addEventListener('keydown', (e) => {
          const list = buttons;
          const i = list.indexOf(btn);
          if (e.key === 'ArrowRight') { e.preventDefault(); list[(i + 1) % list.length].focus(); }
          if (e.key === 'ArrowLeft') { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
        });
      });
      return buttons;
    },

    /** panel html for a selected tooth */
    panelHtml(fdi, findingsByTooth, opts) {
      const o = opts || {};
      if (!fdi) {
        return `<div class="tp-empty">
          <i data-lucide="mouse-pointer-click"></i>
          یک دندان را از نمودار انتخاب کنید تا جزئیات یافته‌های مرتبط با آن نمایش داده شود.
        </div>`;
      }
      const findings = findingsByTooth[fdi] || [];
      const type = toothType(fdi);
      const q = quadrantFa(fdi);
      const isUpper = fdi[0] === '1' || fdi[0] === '2';
      const head = `
        <div class="tp-head">
          <div class="tp-num"><strong>${fdi}</strong><small>FDI</small></div>
          <div class="grow">
            <div class="tp-title">${TYPE_FA[type]} — ${isUpper ? 'فک بالا' : 'فک پایین'}</div>
            <div class="tp-sub">${q} · شماره‌گذاری FDI</div>
          </div>
          ${findings.length ? D.ui.riskBadge(['high', 'med', 'low'].find((r) => findings.some((f) => f.risk === r)) || 'low', { short: false }) : '<span class="badge badge-none">بدون یافته</span>'}
        </div>`;

      let body;
      if (findings.length) {
        body = `<div class="tp-findings">${findings.map((f) => {
          const c = D.conditionById(f.conditionId) || { fa: f.conditionId };
          return `<div class="tp-finding">
            <div class="tpf-main">
              <strong>${D.esc(c.fa)}</strong>
              <small>${f.confidence !== null && f.confidence !== undefined ? `امتیاز اطمینان مدل: ${D.pct(Math.round(f.confidence * 100))}` : 'امتیاز اطمینان: —'}${f.status === 'suspected' ? ' • مشکوک' : ''}</small>
            </div>
            ${D.ui.riskBadge(f.risk)}
          </div>`;
        }).join('')}</div>`;
      } else {
        body = `<div class="tp-empty" style="padding:8px 6px">
            <i data-lucide="circle-check"></i>
            برای این دندان در تحلیل‌های ثبت‌شده یافته‌ای گزارش نشده است.
          </div>`;
      }

      const props = `
        <div class="tp-props">
          <div class="tp-prop"><span>نوع دندان</span><strong>${TYPE_FA[type]}</strong></div>
          <div class="tp-prop"><span>موقعیت</span><strong>${isUpper ? 'فک بالا' : 'فک پایین'}</strong></div>
        </div>`;

      const actions = o.canReport ? `<div class="tp-actions">
          <a class="btn btn-secondary btn-sm" href="#/reports?analysis=${encodeURIComponent(o.analysisId || '')}&tooth=${encodeURIComponent(fdi)}"><i data-lucide="file-text"></i>گزارش این دندان</a>
          <a class="btn btn-ghost btn-sm" href="#/diagnose?patient=${encodeURIComponent(o.patientId || '')}"><i data-lucide="image-plus"></i>تحلیل جدید</a>
        </div>` : '';

      return head + body + props + actions;
    },
  };
})();
