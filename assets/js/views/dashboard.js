/* =====================================================================
   DentAI — views/dashboard.js
   داشبورد: خلاصه وضعیت، نمودارها، تحلیل‌های اخیر، اقدامات سریع
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  function monthKey(d) { const j = D.jalali(d); return j.jy + '-' + String(j.jm).padStart(2, '0'); }

  function buildTrend(analyses) {
    // last 7 Jalali months including current
    const now = new Date();
    const months = [];
    const cur = D.jalali(now);
    for (let i = 6; i >= 0; i--) {
      let m = cur.jm - i, y = cur.jy;
      while (m <= 0) { m += 12; y -= 1; }
      months.push({ key: y + '-' + String(m).padStart(2, '0'), label: D.J_MONTHS[m - 1] });
    }
    const counts = months.map((m) => ({ all: 0, high: 0 }));
    analyses.forEach((a) => {
      const k = monthKey(new Date(a.createdAt));
      const idx = months.findIndex((m) => m.key === k);
      if (idx >= 0) {
        counts[idx].all += 1;
        if (D.analysisModel.overallLevel(D.analysisModel.hydrate(a).findings) === 'high') counts[idx].high += 1;
      }
    });
    return { labels: months.map((m) => m.label), all: counts.map((c) => c.all), high: counts.map((c) => c.high) };
  }

  function sparkline(values, color) {
    const w = 160, h = 34, pad = 3;
    const max = Math.max(1, ...values), min = Math.min(...values);
    const range = Math.max(1, max - min);
    const pts = values.map((v, i) => {
      const x = pad + (i * (w - pad * 2)) / (values.length - 1);
      const y = h - pad - ((v - min) / range) * (h - pad * 2);
      return [x, y];
    });
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const area = line + ` L ${(w - pad).toFixed(1)} ${h} L ${pad} ${h} Z`;
    const id = 'sg' + Math.random().toString(36).slice(2, 7);
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".45"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
      <path d="${area}" fill="url(#${id})"/>
      <path d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${pts[pts.length - 1][0].toFixed(1)}" cy="${pts[pts.length - 1][1].toFixed(1)}" r="2.6" fill="${color}"/>
    </svg>`;
  }

  function heroArt() {
    // stylized tooth + scan grid SVG
    return `<svg viewBox="0 0 260 210" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="hTooth" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#bfe3ff"/></linearGradient>
        <linearGradient id="hRing" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#38bdf8" stop-opacity=".9"/><stop offset="1" stop-color="#a78bfa" stop-opacity=".25"/></linearGradient>
        <radialGradient id="hGlow" cx=".5" cy=".45" r=".55"><stop offset="0" stop-color="#38bdf8" stop-opacity=".34"/><stop offset="1" stop-color="#38bdf8" stop-opacity="0"/></radialGradient>
      </defs>
      <circle cx="130" cy="102" r="98" fill="url(#hGlow)"/>
      <circle cx="130" cy="102" r="84" fill="none" stroke="url(#hRing)" stroke-width="1.4" stroke-dasharray="5 7"/>
      <circle cx="130" cy="102" r="62" fill="none" stroke="rgba(125,211,252,.28)" stroke-width="1"/>
      <g stroke="rgba(125,211,252,.2)" stroke-width="1">
        <path d="M40 102h180M130 12v180M70 42l120 120M190 42 70 162"/>
      </g>
      <g transform="translate(84 44) scale(3.4)">
        <path d="M14 4.4c-2.4-2.5-7.8-2.6-10 1.2-2.1 3.7-.1 7 1.1 10.2 1 3.1.6 8.4 2.9 8.4 2.1 0 1.9-4.5 3.6-6.7 1.3-1.6 3.4-1.6 4.7 0 1.7 2.2 1.5 6.7 3.6 6.7 2.4 0 1.9-5.3 2.9-8.4 1.2-3.2 3.2-6.5 1.1-10.2-2.2-3.8-7.6-3.7-9.9-1.2Z" fill="url(#hTooth)" opacity=".96"/>
        <path d="M7.5 10.5h4l1.5-2.3 2 4.2 1.4-1.9h4.1" fill="none" stroke="#0ea5e9" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>
      </g>
      <g font-family="Vazirmatn, sans-serif" font-size="7.5" fill="#7dd3fc">
        <rect x="178" y="34" width="52" height="17" rx="8.5" fill="rgba(7,18,40,.85)" stroke="rgba(56,189,248,.45)"/>
        <text x="204" y="45.5" text-anchor="middle">تحلیل تصویر</text>
        <rect x="20" y="150" width="58" height="17" rx="8.5" fill="rgba(7,18,40,.85)" stroke="rgba(56,189,248,.45)"/>
        <text x="49" y="161.5" text-anchor="middle">خروجی ساخت‌یافته</text>
      </g>
      <circle cx="212" cy="112" r="3.4" fill="#22d3ee"><animate attributeName="opacity" values="1;.25;1" dur="2.2s" repeatCount="indefinite"/></circle>
      <circle cx="52" cy="74" r="3" fill="#a78bfa"><animate attributeName="opacity" values=".3;1;.3" dur="2.6s" repeatCount="indefinite"/></circle>
    </svg>`;
  }

  D.views.dashboard = {
    title: 'داشبورد',
    render() {
      const store = D.store;
      const analyses = store.analyses().slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      const patients = store.patients();
      const hydrated = analyses.map((a) => D.analysisModel.hydrate(a));

      const monthAnalyses = hydrated.filter((a) => { const d = new Date(a.createdAt); return d.getMonth() === new Date().getMonth() && d.getFullYear() === new Date().getFullYear(); });
      const highCount = hydrated.filter((a) => D.analysisModel.overallLevel(a.findings) === 'high').length;
      const allFindings = hydrated.flatMap((a) => a.findings || []);
      const totalDetections = hydrated.reduce((n, a) => n + (a.findings || []).reduce((m, f) => m + ((f.boxes && f.boxes.length) || 1), 0), 0);
      const followUps = hydrated.filter((a) => a.status === 'review').length;

      // condition frequency (top 6)
      const freq = {};
      allFindings.forEach((f) => { freq[f.conditionId] = (freq[f.conditionId] || 0) + 1; });
      const freqSorted = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 6);

      // risk breakdown
      const riskCounts = { high: 0, med: 0, low: 0, none: 0 };
      hydrated.forEach((a) => { const lv = D.analysisModel.overallLevel(a.findings); if (riskCounts[lv] !== undefined) riskCounts[lv] += 1; });
      const totalRisk = hydrated.length || 1;

      // trend
      const trend = buildTrend(analyses);

      // sparkline series — فقط از داده‌های واقعی روند (بدون مقدار ساختگی)
      const sparkAll = trend.all;
      const sparkHigh = trend.high;

      const recent = hydrated.slice(0, 5);

      // patients per month (real createdAt values)
      const patientsSpark = (() => {
        const now = new Date();
        const cur = D.jalali(now);
        const slots = [];
        for (let i = 6; i >= 0; i--) { let m = cur.jm - i, y = cur.jy; while (m <= 0) { m += 12; y -= 1; } slots.push(y + '-' + String(m).padStart(2, '0')); }
        const counts = slots.map(() => 0);
        patients.forEach((p) => { if (!p.createdAt) return; const j = D.jalali(new Date(p.createdAt)); const k = j.jy + '-' + String(j.jm).padStart(2, '0'); const idx = slots.indexOf(k); if (idx >= 0) counts[idx] += 1; });
        return counts;
      })();

      const dateStr = D.fmtJalali(new Date(), {});
      const unread = store.unreadCount();

      const hour = new Date().getHours();
      const greet = hour < 12 ? 'صبح بخیر' : hour < 18 ? 'روز بخیر' : 'شب بخیر';
      const userName = store.settings().profile.name || 'کاربر';

      return `
      <div class="view-enter">
        <section class="hero-card">
          <div class="hero-main">
            <span class="hero-eyebrow"><i data-lucide="sparkles"></i>${D.esc(greet)}، ${D.esc(userName)} — ${D.esc(dateStr)}</span>
            <h1 class="hero-title">تصاویر دندان‌پزشکی را هوشمند تحلیل کنید،<br><em>سریع‌تر تصمیم بگیرید.</em></h1>
            <p class="hero-sub">تصویر رادیوگرافی را بارگذاری کنید تا مدل YOLO11 آموزش‌دیدهٔ DentAI فهرست ساخت‌یافته‌ای از یافته‌های احتمالی، سطح اولویت و پیشنهاد پیگیری ارائه دهد. خروجی، پیش‌بینی مدل است و نیازمند تأیید دندان‌پزشک.</p>
            <div class="hero-actions">
              <a class="btn btn-primary btn-lg" href="#/diagnose"><i data-lucide="scan-eye"></i>شروع تشخیص جدید</a>
              <a class="btn btn-outline btn-lg" href="#/history" style="color:#e6f0ff;border-color:rgba(148,163,184,.4)"><i data-lucide="history"></i>مرور تاریخچه</a>
            </div>
            <div class="hero-stats">
              <div class="hero-stat"><strong>${D.num(patients.length)}</strong><span>بیمار ثبت‌شده</span></div>
              <div class="hero-stat"><strong>${D.num(hydrated.length)}</strong><span>تحلیل ثبت‌شده</span></div>
              <div class="hero-stat"><strong>${D.num(D.CONDITIONS.filter((c) => c.modelClass).length)}</strong><span>دسته مورد ارزیابی مدل</span></div>
            </div>
          </div>
          <div class="hero-art">${heroArt()}</div>
        </section>

        <section class="stat-grid" aria-label="آمار کلی">
          <div class="card stat-card">
            <div class="stat-top">
              <span class="stat-icon"><i data-lucide="scan-eye"></i></span>
              <span class="stat-delta up"><i data-lucide="trending-up"></i>${D.faDigits(monthAnalyses.length)} این ماه</span>
            </div>
            <div class="stat-value">${D.num(hydrated.length)}<small>تحلیل</small></div>
            <div class="stat-label">کل تحلیل‌های ثبت‌شده</div>
            <div class="stat-spark">${sparkline(sparkAll, '#38bdf8')}</div>
          </div>
          <div class="card stat-card">
            <div class="stat-top">
              <span class="stat-icon green"><i data-lucide="users"></i></span>
              <span class="stat-delta flat"><i data-lucide="minus"></i>ثابت</span>
            </div>
            <div class="stat-value">${D.num(patients.length)}<small>بیمار</small></div>
            <div class="stat-label">بیماران در پرونده</div>
            <div class="stat-spark">${sparkline(patientsSpark, '#10b981')}</div>
          </div>
          <div class="card stat-card">
            <div class="stat-top">
              <span class="stat-icon red"><i data-lucide="triangle-alert"></i></span>
              <span class="stat-delta ${highCount ? 'down' : 'flat'}"><i data-lucide="${highCount ? 'trending-up' : 'minus'}"></i>${D.faDigits(Math.round((highCount / Math.max(1, hydrated.length)) * 100))}٪ از کل</span>
            </div>
            <div class="stat-value">${D.num(highCount)}<small>تحلیل</small></div>
            <div class="stat-label">دارای یافته با اولویت بالا</div>
            <div class="stat-spark">${sparkline(sparkHigh, '#ef4444')}</div>
          </div>
          <div class="card stat-card">
            <div class="stat-top">
              <span class="stat-icon amber"><i data-lucide="clock"></i></span>
              <span class="stat-delta ${followUps ? 'down' : 'flat'}"><i data-lucide="${followUps ? 'trending-up' : 'minus'}"></i>${D.faDigits(followUps)} در بازبینی</span>
            </div>
            <div class="stat-value">${D.num(totalDetections)}<small>کادر</small></div>
            <div class="stat-label">یافته‌های شناسایی‌شده توسط مدل</div>
            <div class="stat-spark">${sparkline(trend.all, '#f59e0b')}</div>
          </div>
        </section>

        <section class="dash-grid">
          <div class="dash-col">
            <div class="card">
              <div class="card-head">
                <h3><i data-lucide="activity"></i>روند تحلیل‌ها و یافته‌های پرخطر</h3>
                <small>۷ ماه اخیر</small>
              </div>
              <div class="chart-box"><canvas id="dash-trend" aria-label="نمودار روند تحلیل‌ها"></canvas></div>
            </div>

            <div class="card">
              <div class="card-head">
                <h3><i data-lucide="clipboard-list"></i>تحلیل‌های اخیر</h3>
                <a class="btn btn-ghost btn-sm" href="#/history">مشاهده همه<i data-lucide="arrow-left"></i></a>
              </div>
              ${recent.length ? `<div class="activity-list">
                ${recent.map((a) => {
                  const p = store.patient(a.patientId);
                  const lv = D.analysisModel.overallLevel(a.findings);
                  const icoCls = lv === 'high' ? 'red' : lv === 'med' ? 'amber' : lv === 'low' ? 'green' : '';
                  const conds = [...new Set((a.findings || []).map((f) => D.condName(f.conditionId)))].slice(0, 2);
                  return `<a class="activity-item" href="#/analysis/${encodeURIComponent(a.id)}">
                    <span class="act-ico ${icoCls}"><i data-lucide="scan-line"></i></span>
                    <span class="act-body">
                      <strong>${D.esc(p ? p.name : 'بیمار ناشناس')} — <span class="ltr" style="font-size:11px;color:var(--text-3)">${D.esc(a.id)}</span></strong>
                      <small>${conds.length ? D.esc(conds.join('، ')) + ((a.findings || []).length > 2 ? ` و ${D.faDigits((a.findings || []).length - 2)} مورد دیگر` : '') : 'بدون یافته'}</small>
                    </span>
                    <span class="act-time">${D.relativeTime(a.createdAt)}</span>
                    ${D.ui.riskBadge(lv, { short: true })}
                  </a>`;
                }).join('')}
              </div>` : D.ui.emptyState({ icon: 'scan-line', title: 'هنوز تحلیلی ثبت نشده است', text: 'اولین تحلیل خود را از بخش «تشخیص هوشمند» شروع کنید.', action: '<a class="btn btn-primary btn-sm" href="#/diagnose"><i data-lucide="plus"></i>شروع تشخیص</a>' })}
            </div>
          </div>

          <div class="dash-col">
            <div class="card">
              <div class="card-head"><h3><i data-lucide="chart-pie"></i>توزیع سطح خطر</h3><small>بر اساس تحلیل‌ها</small></div>
              <div class="risk-donut-wrap">
                <div class="risk-donut">
                  <canvas id="dash-risk" aria-label="نمودار سطح خطر"></canvas>
                  <div class="risk-donut-center"><strong>${D.num(hydrated.length)}</strong><span>تحلیل</span></div>
                </div>
                <div class="risk-legend">
                  <div class="risk-legend-row"><span class="sw" style="background:#ef4444"></span><span class="lbl">خطر بالا</span><b>${D.faDigits(riskCounts.high)}</b></div>
                  <div class="risk-legend-row"><span class="sw" style="background:#f59e0b"></span><span class="lbl">خطر متوسط</span><b>${D.faDigits(riskCounts.med)}</b></div>
                  <div class="risk-legend-row"><span class="sw" style="background:#10b981"></span><span class="lbl">خطر کم</span><b>${D.faDigits(riskCounts.low)}</b></div>
                  <div class="risk-legend-row"><span class="sw" style="background:#64748b"></span><span class="lbl">بدون یافته بالای آستانه</span><b>${D.faDigits(riskCounts.none)}</b></div>
                  <div class="divider" style="margin:6px 0"></div>
                  <div class="small muted-3">سهم خطر بالا: <b style="color:var(--text)">${D.pct(Math.round((riskCounts.high / totalRisk) * 100))}</b></div>
                </div>
              </div>
            </div>

            <div class="card">
              <div class="card-head"><h3><i data-lucide="bar-chart-3"></i>پرکاربردترین یافته‌ها</h3><small>ثبت‌شده در رکوردها</small></div>
              ${freqSorted.length ? `<div class="chart-box sm"><canvas id="dash-cond" aria-label="نمودار فراوانی یافته‌ها"></canvas></div>` : `<div class="empty-state"><div class="empty-icon"><i data-lucide="chart-no-axes-column"></i></div><strong>یافته‌ای برای نمایش وجود ندارد</strong><p>پس از ثبت یافته، فراوانی آن در این نمودار نمایش داده می‌شود.</p></div>`}
            </div>

            <div class="card">
              <div class="card-head"><h3><i data-lucide="zap"></i>اقدامات سریع</h3></div>
              <div class="quick-grid">
                <a class="quick-tile" href="#/diagnose"><i data-lucide="brain-circuit"></i><strong>تشخیص هوشمند</strong><small>بارگذاری تصویر و تحلیل با مدل YOLO</small></a>
                <a class="quick-tile" href="#/patients?new=1"><i data-lucide="user-plus"></i><strong>ثبت بیمار جدید</strong><small>افزودن پرونده به فهرست</small></a>
                <a class="quick-tile" href="#/reports"><i data-lucide="file-down"></i><strong>گزارش‌گیری PDF</strong><small>ساخت و دانلود گزارش</small></a>
                <a class="quick-tile" href="#/help"><i data-lucide="circle-help"></i><strong>راهنمای استفاده</strong><small>محدودیت‌ها و راهنمای تحلیل</small></a>
              </div>
            </div>
          </div>
        </section>

        <div class="callout callout-warn mt-16">
          <i data-lucide="triangle-alert"></i>
          <span><strong>یادآوری مهم:</strong> اعداد و نمودارهای این داشبورد از تحلیل‌های واقعی ثبت‌شده در همین مرورگر ساخته شده‌اند. خروجی مدل YOLO پیش‌بینی آماری است و تشخیص پزشکی قطعی محسوب نمی‌شود؛ تصمیم درمانی فقط با معاینه دندان‌پزشک مجاز است.</span>
        </div>
      </div>`;
    },

    mount(root) {
      const store = D.store;
      const analyses = store.analyses().slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      // trend chart
      const trend = buildTrend(analyses);
      D.charts.trend('dash-trend', trend.labels, trend.all, trend.high);

      // risk donut
      const hydrated = analyses.map((a) => D.analysisModel.hydrate(a));
      const counts = { high: 0, med: 0, low: 0, none: 0 };
      hydrated.forEach((a) => { const lv = D.analysisModel.overallLevel(a.findings); if (counts[lv] !== undefined) counts[lv] += 1; });
      D.charts.riskDonut('dash-risk', counts);

      // condition bar
      const freq = {};
      hydrated.flatMap((a) => a.findings || []).forEach((f) => { freq[f.conditionId] = (freq[f.conditionId] || 0) + 1; });
      const top = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 6);
      if (top.length) {
        D.charts.conditionBar(
          'dash-cond',
          top.map(([id]) => D.condName(id)),
          top.map(([, n]) => n),
          top.map(([id]) => (D.conditionById(id) || {}).color || '#38bdf8')
        );
      } else {
        D.charts.destroy('dash-cond');
      }

      // notification count in topbar
      const badge = document.getElementById('notif-badge');
      if (badge) { const n = store.unreadCount(); badge.hidden = n === 0; badge.textContent = D.faDigits(n); }
    },
  };
})();
