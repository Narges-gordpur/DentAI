/* =====================================================================
   DentAI — api.js
   لایه‌ی ارتباط با بک‌اند واقعی (FastAPI + PyTorch/YOLO11).
   پیش‌فرض: همان مبدأ (same-origin) — برنامه از خود سرور FastAPI سرو می‌شود.
   قابل بازنویسی با settings.api.baseUrl برای استقرار جدا.

   قراردادها:
      GET  /api/health
      POST /api/analyze            multipart: image, patientId?, conf?, iou?, rotation?, meta?
      GET  /api/analyses           GET /api/analyses/{id}      DELETE /api/analyses/{id}
      GET  /api/analyses/{id}/image
      GET  /api/patients           POST /api/patients         PUT /api/patients/{id}   DELETE /api/patients/{id}
      GET  /api/notifications      POST /api/notifications    POST /api/notifications/{id}/read
      DELETE /api/notifications
   هیچ حالت نمایشی یا شبیه‌ساز وجود ندارد؛ خطای واقعی سرور به کاربر نشان
   داده می‌شود و هیچ یافته‌ای ساخته نمی‌شود.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  class ApiError extends Error {
    constructor(message, status, payload) {
      super(message);
      this.name = 'ApiError';
      this.status = status || 0;
      this.payload = payload || null;
    }
  }

  const API = {
    get baseUrl() { return ''; },

    url(path) { return this.baseUrl + path; },

    /** درخواست JSON با خطای ساخت‌یافته */
    async _fetch(path, options) {
      const o = Object.assign({ headers: { Accept: 'application/json' } }, options || {});
      let res;
      try {
        res = await fetch(this.url(path), o);
      } catch (e) {
        throw new ApiError('اتصال به سرور برقرار نشد. مطمئن شوید بک‌اند DentAI در حال اجراست.', 0, null);
      }
      const text = await res.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }
      if (!res.ok) {
        let detail = '';
        if (json && typeof json === 'object') {
          if (typeof json.detail === 'string') detail = json.detail;
          else if (json.detail && typeof json.detail === 'object') detail = json.detail.message || JSON.stringify(json.detail);
          else if (json.message) detail = json.message;
        }
        if (!detail) detail = text ? text.slice(0, 200) : res.statusText;
        throw new ApiError(detail || `خطای سرور (${res.status})`, res.status, json);
      }
      return json;
    },

    /** وضعیت سلامت سرور + مدل */
    async health() {
      try {
        const j = await this._fetch('/api/health');
        return Object.assign({ ok: true, mode: 'live' }, j);
      } catch (e) {
        return { ok: false, mode: 'down', error: e.message };
      }
    },

    /* =============== تحلیل =============== */
    /**
     * ارسال تصویر به مدل واقعی.
     * req: { blob, fileName, patientId, rotation, quality, meta }
     * onProgress({ pct, label, done }) — نوار پیشرفت واقعی تا رسیدن پاسخ سرور.
     */
    async analyze(req, onProgress) {
      if (!req || !req.blob) throw new ApiError('فایلی برای تحلیل ارسال نشده است.', 0);
      const fd = new FormData();
      fd.append('image', req.blob, req.fileName || 'image.jpg');
      if (req.patientId) fd.append('patientId', req.patientId);
      if (req.rotation) fd.append('rotation', String(req.rotation));
      if (req.quality) fd.append('meta', JSON.stringify({ quality: req.quality }));

      // پیشرفت: درخواست ارسال شده و منتظر پاسخ مدل هستیم
      onProgress && onProgress({ pct: 12, label: 'اعتبارسنجی و ارسال تصویر به سرور', done: false });
      let pct = 12;
      const timer = setInterval(() => {
        // رشد تدریجی و واقع‌بینانه تا رسیدن پاسخ مدل (سقف ۹۲٪)
        pct = Math.min(92, pct + Math.max(1, Math.round((92 - pct) * 0.12)));
        onProgress && onProgress({ pct, label: 'اجرای مدل YOLO روی تصویر (استنتاج)', done: false });
      }, 350);

      let json;
      try {
        json = await this._fetch('/api/analyze', { method: 'POST', body: fd });
      } catch (e) {
        clearInterval(timer);
        throw e;
      }
      clearInterval(timer);
      onProgress && onProgress({ pct: 100, label: 'تکمیل تحلیل و ذخیره نتیجه', done: true });
      return this._normalize(json, req);
    },

    /** نرمال‌سازی پاسخ سرور به schema داخلی رابط */
    _normalize(json, req) {
      const j = json || {};
      const findings = (j.findings || j.detections || []).map((f) => ({
        conditionId: f.conditionId || f.condition || f.class || 'unknown',
        risk: f.risk || 'none',
        confidence: typeof f.confidence === 'number' ? f.confidence : (typeof f.score === 'number' ? f.score : null),
        maxConfidence: typeof f.maxConfidence === 'number' ? f.maxConfidence : null,
        count: f.count || ((f.boxes || []).length || 1),
        status: f.status || 'detected',
        region: f.region || null,
        teeth: f.teeth || (f.tooth ? [String(f.tooth)] : []),
        boxes: (f.boxes || (f.bbox ? [f.bbox] : f.box ? [f.box] : [])).map((b) => ({
          x: b.x, y: b.y, w: b.w !== undefined ? b.w : b.width, h: b.h !== undefined ? b.h : b.height,
          label: b.label || '', confidence: b.confidence !== undefined ? b.confidence : null,
        })),
        simulated: false,
      }));
      const overall = j.overall || D.analysisModel.overallFromFindings(findings);
      return {
        analysisId: j.analysisId || j.id,
        id: j.id || j.analysisId,
        createdAt: j.createdAt || new Date().toISOString(),
        patientId: j.patientId || req.patientId || null,
        status: j.status || 'completed',
        modality: j.modality || null,
        fileName: j.fileName || req.fileName || null,
        imageMeta: j.imageMeta || req.meta || null,
        rotation: j.rotation !== undefined ? j.rotation : (req.rotation || 0),
        quality: j.quality || req.quality || null,
        model: Object.assign({ name: 'DentAI YOLO11n-Pano', version: j.modelVersion || '1.0.0', mode: 'live' }, j.model || {}),
        overall,
        findings,
        notEvaluated: j.notEvaluated || [],
        teeth: j.teeth || {},
        inferenceMs: j.inferenceMs || null,
        imageAvailable: j.imageAvailable !== false,
        source: 'model',
        simulated: false,
      };
    },

    /* =============== بیماران =============== */
    getPatients() { return this._fetch('/api/patients').then((r) => (r && r.items) || r || []); },
    createPatient(p) {
      return this._fetch('/api/patients', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(p),
      });
    },
    updatePatient(id, p) {
      return this._fetch('/api/patients/' + encodeURIComponent(id), {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(p),
      });
    },
    deletePatient(id) { return this._fetch('/api/patients/' + encodeURIComponent(id), { method: 'DELETE' }); },

    /* =============== تحلیل‌ها =============== */
    getAnalyses() { return this._fetch('/api/analyses').then((r) => (r && r.items) || r || []); },
    getAnalysis(id) { return this._fetch('/api/analyses/' + encodeURIComponent(id)); },
    deleteAnalysis(id) { return this._fetch('/api/analyses/' + encodeURIComponent(id), { method: 'DELETE' }); },
    setAnalysisStatus(id, status) {
      return this._fetch('/api/analyses/' + encodeURIComponent(id) + '/status', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ status }),
      });
    },

    /* =============== اعلان‌ها =============== */
    getNotifications() { return this._fetch('/api/notifications').then((r) => (r && r.items) || r || []); },
    addNotification(n) {
      return this._fetch('/api/notifications', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(n),
      });
    },
    markNotification(nid) { return this._fetch('/api/notifications/' + encodeURIComponent(nid) + '/read', { method: 'POST' }); },
    clearNotifications() { return this._fetch('/api/notifications', { method: 'DELETE' }); },

    ApiError,
  };

  D.api = API;
})();
