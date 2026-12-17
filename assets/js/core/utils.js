/* =====================================================================
   DentAI — utils.js
   ابزارهای پایه: تبدیل تاریخ جلالی، ارقام فارسی، DOM، فرمت‌دهی
   ===================================================================== */
(function () {
  'use strict';

  const D = window.DentAI = window.DentAI || {};
  D.views = D.views || {};          // رجیستری صفحات (viewName -> {title, render, mount, unmount})
  D.state = D.state || {};          // وضعیت موقت صفحه‌ها

  /* ---------- Jalali (jalaali-js algorithm) ---------- */
  function div(a, b) { return ~~(a / b); }
  function mod(a, b) { return a - ~~(a / b) * b; }

  function jalCal(jy) {
    const breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
    let jyOut = jy, bl = breaks.length, gy = jy + 621, leapJ = -14, jp = breaks[0], jm, jump = 0, n, i;
    if (jy < jp || jy >= breaks[bl - 1]) throw new Error('Invalid Jalali year ' + jy);
    for (i = 1; i < bl; i += 1) {
      jm = breaks[i];
      jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
      jp = jm;
    }
    n = jy - jp;
    leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
    if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
    const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    const march = 20 + leapJ - leapG;
    if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
    let leap = mod(mod(n + 1, 33) - 1, 4);
    if (leap === -1) leap = 4;
    return { leap: leap, gy: gy, march: march };
  }

  function g2d(gy, gm, gd) {
    let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4)
      + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
    d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
    return d;
  }
  function d2g(jdn) {
    let j = 4 * jdn + 139361631;
    j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    const i = div(mod(j, 1461), 4) * 5 + 308;
    const gd = div(mod(i, 153), 5) + 1;
    const gm = mod(div(i, 153), 12) + 1;
    const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
    return { gy: gy, gm: gm, gd: gd };
  }

  function d2j(jdn) {
    const gy = d2g(jdn).gy;
    let jy = gy - 621;
    const r = jalCal(jy);
    const jdn1f = g2d(gy, 3, r.march);
    let jd, jm, k = jdn - jdn1f;
    if (k >= 0) {
      if (k <= 185) {
        jm = 1 + div(k, 31);
        jd = mod(k, 31) + 1;
        return { jy: jy, jm: jm, jd: jd };
      }
      k -= 186;
    } else {
      jy -= 1;
      k += 179;
      if (r.leap === 1) k += 1;
    }
    jm = 7 + div(k, 30);
    jd = mod(k, 30) + 1;
    return { jy: jy, jm: jm, jd: jd };
  }

  function toJalaali(date) {
    const gy = date.getFullYear(), gm = date.getMonth() + 1, gd = date.getDate();
    return d2j(g2d(gy, gm, gd));
  }

  D.jalali = toJalaali;

  /* ---------- digits & numbers ---------- */
  const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  D.faDigits = function (input) {
    return String(input).replace(/\d/g, (d) => FA_DIGITS[+d]);
  };
  /** convert Persian/Arabic digits in a string to latin digits */
  D.toLatinDigits = function (str) {
    return String(str)
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  };
  D.num = function (n, opts) {
    if (n === null || n === undefined || Number.isNaN(Number(n))) return '—';
    const o = opts || {};
    const v = Number(n);
    const str = o.maxFrac !== undefined ? v.toLocaleString('en-US', { maximumFractionDigits: o.maxFrac }) : v.toLocaleString('en-US');
    return D.faDigits(str);
  };
  D.pct = function (n, maxFrac) {
    if (n === null || n === undefined) return '—';
    return D.faDigits(Number(n).toFixed(maxFrac === undefined ? 0 : maxFrac)) + '٪';
  };
  D.faPrice = function (n) { return D.num(n); };

  /* ---------- dates ---------- */
  const J_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  D.J_MONTHS = J_MONTHS;

  D.fmtJalali = function (input, opts) {
    const o = opts || {};
    const d = input instanceof Date ? input : new Date(input);
    if (isNaN(d.getTime())) return '—';
    const j = toJalaali(d);
    const monthName = J_MONTHS[j.jm - 1];
    let out = o.short ? `${D.faDigits(j.jd)} ${monthName}` : `${D.faDigits(j.jd)} ${monthName} ${D.faDigits(j.jy)}`;
    if (o.time) {
      out += `، ${D.faDigits(String(d.getHours()).padStart(2, '0'))}:${D.faDigits(String(d.getMinutes()).padStart(2, '0'))}`;
    }
    return out;
  };
  D.fmtJalaliFull = function (input) {
    return D.fmtJalali(input, { time: true });
  };
  D.relativeTime = function (input) {
    const d = input instanceof Date ? input : new Date(input);
    const diff = Date.now() - d.getTime();
    const mins = Math.round(diff / 60000);
    if (mins < 1) return 'هم‌اکنون';
    if (mins < 60) return `${D.faDigits(mins)} دقیقه پیش`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${D.faDigits(hrs)} ساعت پیش`;
    const days = Math.round(hrs / 24);
    if (days < 30) return `${D.faDigits(days)} روز پیش`;
    return D.fmtJalali(d, {});
  };

  /* ---------- strings ---------- */
  D.esc = function (s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  D.uid = function (prefix) {
    const rand = Math.random().toString(36).slice(2, 8);
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + rand;
  };

  /* ---------- DOM helpers ---------- */
  D.$ = function (sel, root) { return (root || document).querySelector(sel); };
  D.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  D.el = function (html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  };

  D.refreshIcons = function (root) {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons({ root: root || document.body });
    }
  };

  D.debounce = function (fn, wait) {
    let t;
    return function () {
      const args = arguments, ctx = this;
      clearTimeout(t);
      t = setTimeout(() => fn.apply(ctx, args), wait || 200);
    };
  };
  D.throttle = function (fn, wait) {
    let last = 0, timer;
    return function () {
      const now = Date.now(), args = arguments, ctx = this;
      const remaining = wait - (now - last);
      if (remaining <= 0) { last = now; fn.apply(ctx, args); }
      else if (!timer) {
        timer = setTimeout(() => { last = Date.now(); timer = null; fn.apply(ctx, args); }, remaining);
      }
    };
  };

  D.sleep = function (ms) { return new Promise((r) => setTimeout(r, ms)); };

  D.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  /** avatar gradient pair chosen deterministically per name */
  D.avatarColors = function (seed) {
    const palettes = [
      ['#2563eb', '#06b6d4'], ['#7c3aed', '#3b82f6'], ['#0ea5e9', '#22d3ee'],
      ['#059669', '#0d9488'], ['#d97706', '#f59e0b'], ['#dc2626', '#f97316'],
      ['#4f46e5', '#8b5cf6'], ['#0284c7', '#38bdf8'],
    ];
    let h = 0;
    const s = String(seed || 'x');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    const p = palettes[h % palettes.length];
    return `--av-a:${p[0]};--av-b:${p[1]}`;
  };
  D.initials = function (name) {
    const parts = String(name || '').replace(/^دکتر\s*/, '').trim().split(/\s+/);
    if (!parts[0]) return '؟';
    return parts[0].charAt(0) + (parts[1] ? parts[1].charAt(0) : '');
  };

  /** tiny safe markdown-ish: **bold** -> <strong> */
  D.bold = function (s) {
    return D.esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  };

  /** build query params */
  D.qs = function (obj) {
    return Object.keys(obj).filter((k) => obj[k] !== undefined && obj[k] !== null && obj[k] !== '')
      .map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(obj[k])).join('&');
  };

  D.download = function (filename, content, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 400);
  };
})();
