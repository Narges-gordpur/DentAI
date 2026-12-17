/* =====================================================================
   DentAI — charts.js
   نمودارهای تعاملی با Chart.js — رنگ‌ها با تم هماهنگ می‌شوند.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  const registry = new Map(); // canvasId -> Chart instance

  function themeColors() {
    const cs = getComputedStyle(document.documentElement);
    return {
      text: (cs.getPropertyValue('--text-2') || '#a7b6cf').trim(),
      text3: (cs.getPropertyValue('--text-3') || '#6e809e').trim(),
      grid: (cs.getPropertyValue('--chart-grid') || 'rgba(148,163,184,.12)').trim(),
      surface: (cs.getPropertyValue('--surface') || '#0c1528').trim(),
      border: (cs.getPropertyValue('--border-strong') || 'rgba(148,163,184,.26)').trim(),
      font: 'Vazirmatn, Segoe UI, Tahoma, sans-serif',
    };
  }

  D.charts = {
    instances: registry,
    destroyAll() {
      registry.forEach((c) => { try { c.destroy(); } catch (e) {} });
      registry.clear();
    },
    destroy(id) {
      const c = registry.get(id);
      if (c) { try { c.destroy(); } catch (e) {} registry.delete(id); }
    },
    /** بازسازی نمودارها با تغییر تم */
    retheme() {
      registry.forEach((chart, id) => {
        const canvas = document.getElementById(id);
        if (!canvas) { try { chart.destroy(); } catch (e) {} registry.delete(id); return; }
        const tc = themeColors();
        if (chart.options.scales) {
          Object.values(chart.options.scales).forEach((s) => {
            if (s.ticks) s.ticks.color = tc.text3;
            if (s.grid) s.grid.color = tc.grid;
            if (s.border) s.border.color = tc.grid;
          });
        }
        if (chart.options.plugins && chart.options.plugins.legend && chart.options.plugins.legend.labels) {
          chart.options.plugins.legend.labels.color = tc.text;
        }
        if (chart.options.plugins && chart.options.plugins.tooltip) {
          chart.options.plugins.tooltip.backgroundColor = chart.config.type === 'doughnut' ? 'rgba(6,12,25,.92)' : 'rgba(6,12,25,.94)';
        }
        chart.update('none');
      });
    },

    _base(id, config) {
      this.destroy(id);
      const canvas = document.getElementById(id);
      if (!canvas || !window.Chart) return null;
      const chart = new Chart(canvas.getContext('2d'), config);
      registry.set(id, chart);
      return chart;
    },

    /** خطی/ناحیه‌ای: روند تحلیل‌ها در ۷ ماه گذشته */
    trend(id, labels, seriesA, seriesB) {
      const tc = themeColors();
      const ctx = document.getElementById(id);
      if (!ctx) return null;
      const g = ctx.getContext('2d');
      const gradA = g.createLinearGradient(0, 0, 0, 260);
      gradA.addColorStop(0, 'rgba(56,189,248,.38)'); gradA.addColorStop(1, 'rgba(56,189,248,0)');
      const gradB = g.createLinearGradient(0, 0, 0, 260);
      gradB.addColorStop(0, 'rgba(139,92,246,.30)'); gradB.addColorStop(1, 'rgba(139,92,246,0)');
      return this._base(id, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: 'کل تحلیل‌ها', data: seriesA, borderColor: '#38bdf8', backgroundColor: gradA, fill: true,
              tension: .42, borderWidth: 2.2, pointRadius: 0, pointHoverRadius: 5, pointHoverBackgroundColor: '#38bdf8', pointHoverBorderColor: '#fff', pointHoverBorderWidth: 2,
            },
            {
              label: 'یافته‌های خطر بالا', data: seriesB, borderColor: '#a78bfa', backgroundColor: gradB, fill: true,
              tension: .42, borderWidth: 2, borderDash: [5, 4], pointRadius: 0, pointHoverRadius: 5, pointHoverBackgroundColor: '#a78bfa', pointHoverBorderColor: '#fff', pointHoverBorderWidth: 2,
            },
          ],
        },
        options: {
          responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: true, position: 'top', align: 'end', labels: { color: tc.text, boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'circle', padding: 16, font: { family: tc.font, size: 11 } } },
            tooltip: { backgroundColor: 'rgba(6,12,25,.94)', titleFont: { family: tc.font, size: 11.5 }, bodyFont: { family: tc.font, size: 11.5 }, padding: 10, cornerRadius: 10, displayColors: true, boxWidth: 8, boxHeight: 8, usePointStyle: true, rtl: true, textDirection: 'rtl' },
          },
          scales: {
            x: { grid: { display: false }, border: { display: false }, ticks: { color: tc.text3, font: { family: tc.font, size: 10.5 } } },
            y: { beginAtZero: true, grid: { color: tc.grid }, border: { display: false, dash: [4, 4] }, ticks: { color: tc.text3, font: { family: tc.font, size: 10.5 }, precision: 0, stepSize: 2 } },
          },
        },
      });
    },

    /** میله‌ای افقی: فراوانی یافته‌های مدل به تفکیک بیماری */
    conditionBar(id, labels, values, colors) {
      const tc = themeColors();
      return this._base(id, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'تعداد یافته‌های مدل', data: values,
            backgroundColor: colors.map((c) => c + 'CC'), borderColor: colors, borderWidth: 1,
            borderRadius: 7, borderSkipped: false, barThickness: 15, hoverBackgroundColor: colors,
          }],
        },
        options: {
          indexAxis: 'y', responsive: true, maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { backgroundColor: 'rgba(6,12,25,.94)', titleFont: { family: tc.font, size: 11.5 }, bodyFont: { family: tc.font, size: 11.5 }, padding: 9, cornerRadius: 9, rtl: true, textDirection: 'rtl', callbacks: { label: (c) => ` ${D.faDigits(c.parsed.x)} یافته در تحلیل‌ها` } },
          },
          scales: {
            x: { beginAtZero: true, grid: { color: tc.grid }, border: { display: false }, ticks: { color: tc.text3, font: { family: tc.font, size: 10.5 }, precision: 0 } },
            y: { grid: { display: false }, border: { display: false }, ticks: { color: tc.text, font: { family: tc.font, size: 11 } } },
          },
        },
      });
    },

    /** دونات سطح خطر */
    riskDonut(id, counts) {
      const tc = themeColors();
      return this._base(id, {
        type: 'doughnut',
        data: {
          labels: ['خطر بالا', 'خطر متوسط', 'خطر کم', 'بدون یافته بالای آستانه'],
          datasets: [{
            data: [counts.high, counts.med, counts.low, counts.none],
            backgroundColor: ['#ef4444', '#f59e0b', '#10b981', '#64748b'],
            borderColor: 'transparent', borderWidth: 0, hoverOffset: 6, spacing: 2,
          }],
        },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: '72%',
          plugins: {
            legend: { display: false },
            tooltip: { backgroundColor: 'rgba(6,12,25,.94)', titleFont: { family: tc.font, size: 11.5 }, bodyFont: { family: tc.font, size: 11.5 }, padding: 9, cornerRadius: 9, rtl: true, textDirection: 'rtl', callbacks: { label: (c) => ` ${D.faDigits(c.parsed)} تحلیل` } },
          },
        },
      });
    },
  };
})();
