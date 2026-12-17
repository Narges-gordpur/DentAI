/* =====================================================================
   DentAI — imaging.js
   پردازش سمت‌کلاینت تصویر: اعتبارسنجی نوع/حجم، محاسبه شاخص‌های کیفیت
   (روشنایی، کنتراست، شارپنس، رزولوشن) با Canvas، بندانگشتی‌سازی و چرخش.
   ⚠️ این ماژول «تصویر» را پردازش می‌کند؛ هیچ تحلیلی از نظر پزشکی انجام نمی‌دهد.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  const ALLOWED = {
    'image/jpeg': ['jpg', 'jpeg'],
    'image/png': ['png'],
    'image/webp': ['webp'],
    'image/jpg': ['jpg'],
  };
  const MAX_BYTES = 12 * 1024 * 1024; // 12MB
  const MIN_DIM = 160;

  D.imaging = {
    ALLOWED, MAX_BYTES, MIN_DIM,

    /* ---------- validation ---------- */
    validate(file) {
      if (!file) return { ok: false, error: 'فایلی انتخاب نشده است.' };
      const name = (file.name || '').toLowerCase();
      const ext = name.split('.').pop();
      const typeOk = Object.prototype.hasOwnProperty.call(ALLOWED, file.type) || ['jpg', 'jpeg', 'png', 'webp'].includes(ext);
      if (!typeOk) {
        return { ok: false, error: 'فرمت فایل پشتیبانی نمی‌شود. فقط JPG، JPEG، PNG و WebP مجاز است.' };
      }
      if (file.size === 0) return { ok: false, error: 'فایل خالی است.' };
      if (file.size > MAX_BYTES) {
        return { ok: false, error: `حجم فایل بیش از حد مجاز است (${D.faDigits((file.size / 1048576).toFixed(1))} مگابایت). حداکثر ${D.faDigits(12)} مگابایت.` };
      }
      return { ok: true };
    },

    /* ---------- loading ---------- */
    loadImageFromBlob(blob) {
      return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => resolve({ img, url });
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('تصویر قابل خواندن نیست.')); };
        img.src = url;
      });
    },
    loadImageFromUrl(url) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('بارگذاری تصویر ناموفق بود.'));
        img.src = url;
      });
    },

    /* ---------- thumbnails (data URL, small) ---------- */
    makeThumb(img, maxSize, quality) {
      const M = maxSize || 420;
      const scale = Math.min(1, M / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
      const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#040914';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      return c.toDataURL('image/jpeg', quality || 0.72);
    },

    /* ---------- rotate JPEG via canvas (lossless-ish re-encode) ---------- */
    async rotateBlob(blob, degrees) {
      const { img, url } = await this.loadImageFromBlob(blob);
      const d = ((degrees % 360) + 360) % 360;
      const w0 = img.naturalWidth, h0 = img.naturalHeight;
      const swap = d === 90 || d === 270;
      const c = document.createElement('canvas');
      c.width = swap ? h0 : w0; c.height = swap ? w0 : h0;
      const ctx = c.getContext('2d');
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate((d * Math.PI) / 180);
      ctx.drawImage(img, -w0 / 2, -h0 / 2);
      URL.revokeObjectURL(url);
      return new Promise((resolve, reject) => c.toBlob((b) => b ? resolve(b) : reject(new Error('چرخش تصویر ممکن نشد.')), 'image/jpeg', 0.95));
    },

    /* ---------- quality metrics (genuine client-side measurements) ---------- */
    async analyzeQuality(img) {
      const W0 = img.naturalWidth || img.width, H0 = img.naturalHeight || img.height;
      const S = 512;
      const scale = Math.min(1, S / Math.max(W0, H0));
      const w = Math.max(32, Math.round(W0 * scale)), h = Math.max(32, Math.round(H0 * scale));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);
      let data;
      try { data = ctx.getImageData(0, 0, w, h).data; }
      catch (e) { return this._fallbackQuality(W0, H0); }

      // luminance
      const n = w * h;
      const gray = new Float32Array(n);
      let sum = 0;
      for (let i = 0, p = 0; i < n; i++, p += 4) {
        const g = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
        gray[i] = g; sum += g;
      }
      const mean = sum / n;
      let varSum = 0, clipDark = 0, clipBright = 0;
      for (let i = 0; i < n; i++) {
        const d = gray[i] - mean; varSum += d * d;
        if (gray[i] < 12) clipDark++;
        if (gray[i] > 245) clipBright++;
      }
      const std = Math.sqrt(varSum / n);

      // Laplacian variance as sharpness proxy
      let lapSum = 0, lapSq = 0, cnt = 0;
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          const lap = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
          lapSum += lap; lapSq += lap * lap; cnt++;
        }
      }
      const lapVar = lapSq / cnt - Math.pow(lapSum / cnt, 2);

      const sharpness = D.clamp(Math.round(100 * Math.log10(1 + lapVar) / 3.1), 5, 100);
      const contrast = D.clamp(Math.round((std / 70) * 100), 5, 100);
      const brightness = D.clamp(Math.round((mean / 255) * 100), 1, 100);
      const megapixels = (W0 * H0) / 1e6;
      const resolutionScore = D.clamp(Math.round((Math.min(W0, H0) / 600) * 100), 10, 100);
      const clip = (clipDark + clipBright) / n;

      const issues = [];
      let penalty = 0;
      if (sharpness < 35) { issues.push('تصویر ممکن است کمی تار باشد'); penalty += 18; }
      else if (sharpness < 50) { penalty += 8; }
      if (brightness < 18) { issues.push('تصویر بیش از حد تیره است'); penalty += 16; }
      if (brightness > 90) { issues.push('تصویر بیش از حد روشن است'); penalty += 14; }
      if (contrast < 28) { issues.push('کنتراست تصویر پایین است'); penalty += 14; }
      else if (contrast < 40) { penalty += 7; }
      if (Math.min(W0, H0) < 300) { issues.push('رزولوشن برای تحلیل دقیق کافی نیست'); penalty += 14; }
      if (clip > 0.35) { issues.push('بخش زیادی از تصویر دچار اشباع نوری یا تاریکی کامل است'); penalty += 10; }

      let score = D.clamp(Math.round(100 - penalty), 10, 100);
      // hard caps for unusable images (e.g. all-black / blank frames)
      if (brightness < 8 || contrast < 15) {
        score = Math.min(score, 30);
        if (!issues.length) issues.push('تصویر فاقد محتوای قابل ارزیابی است');
      }
      const verdict = score >= 80 ? 'excellent' : score >= 60 ? 'good' : score >= 42 ? 'fair' : 'poor';
      const verdictFa = { excellent: 'عالی', good: 'قابل قبول', fair: 'محدود', poor: 'نامناسب' }[verdict];

      return {
        width: W0, height: H0, megapixels: Number(megapixels.toFixed(2)),
        brightness, contrast, sharpness, resolutionScore, score, verdict, verdictFa,
        meanLuma: Math.round(mean), issues,
        measuredBy: 'client-canvas',
      };
    },
    _fallbackQuality(w, h) {
      return { width: w, height: h, megapixels: Number(((w * h) / 1e6).toFixed(2)), brightness: 50, contrast: 50, sharpness: 50, resolutionScore: 50, score: 60, verdict: 'good', verdictFa: 'قابل قبول', issues: [], measuredBy: 'fallback' };
    },
  };
})();
