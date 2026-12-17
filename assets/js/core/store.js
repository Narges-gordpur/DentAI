/* =====================================================================
   DentAI — store.js
   لایه‌ی داده‌ی برنامه:
   - تنظیمات رابط (پوسته، پروفایل، ترجیحات) در localStorage همین مرورگر
   - بیماران، تحلیل‌ها، اعلان‌ها: از بک‌اند واقعی (FastAPI + SQLite) خوانده
     و در حافظه کش می‌شوند — منبع حقیقت، سرور است نه مرورگر.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;
  const LS_KEY = 'dentai.prefs.v2';

  const DEFAULT_SETTINGS = {
    theme: 'dark',
    density: 'comfortable',
    animations: true,
    sidebarCollapsed: false,
    defaultView: 'dashboard',
    notifications: { analysis: true, patients: true, system: false },
    privacy: { anonymize: false },
    profile: { name: 'کاربر', role: '', email: '', license: '' },
    api: { baseUrl: '' },
  };

  const Store = {
    data: { settings: null, patients: [], analyses: [], notifications: [] },
    _lastSync: 0,
    _syncPromise: null,
    _online: null,       // null = هنوز نامعلوم، true/false پس از اولین تلاش
    _lastError: null,

    /* ---------------- settings (localStorage) ---------------- */
    load() {
      let s = null;
      try {
        const raw = localStorage.getItem(LS_KEY);
        if (raw) s = JSON.parse(raw);
      } catch (e) { /* ignore */ }
      const merged = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
      if (s && typeof s === 'object') {
        ['theme', 'density', 'animations', 'sidebarCollapsed', 'defaultView'].forEach((k) => {
          if (s[k] !== undefined) merged[k] = s[k];
        });
        ['notifications', 'privacy', 'profile', 'api'].forEach((k) => {
          if (s[k] && typeof s[k] === 'object') Object.assign(merged[k], s[k]);
        });
      }
      // Migrate only the previous built-in identity, preserving custom profiles.
      if (merged.profile.name === 'دکتر سارا محمدی') {
        merged.profile.name = 'کاربر';
        if (merged.profile.role === 'دندان‌پزشک') merged.profile.role = '';
        if (merged.profile.email === 's.mohammadi@dentai.ir') merged.profile.email = '';
        if (merged.profile.license === 'IR-DEN-10452') merged.profile.license = '';
      }
      merged.api.baseUrl = '';
      this.data.settings = merged;
      return this.data;
    },
    settings() { return this.data.settings; },
    updateSettings(patch) {
      const s = this.data.settings;
      Object.keys(patch).forEach((k) => {
        if (patch[k] && typeof patch[k] === 'object' && !Array.isArray(patch[k])) {
          s[k] = Object.assign({}, s[k] || {}, patch[k]);
        } else { s[k] = patch[k]; }
      });
      this.savePrefs();
      return s;
    },
    savePrefs() {
      try {
        const s = this.data.settings;
        localStorage.setItem(LS_KEY, JSON.stringify({
          theme: s.theme, density: s.density, animations: s.animations, sidebarCollapsed: s.sidebarCollapsed,
          defaultView: s.defaultView, notifications: s.notifications, privacy: s.privacy, profile: s.profile, api: s.api,
        }));
      } catch (e) { console.warn('[DentAI] localStorage write failed', e); }
    },
    resetPrefs() {
      try { localStorage.removeItem(LS_KEY); } catch (e) {}
      this.load();
    },

    /* ---------------- remote data (source of truth = server) ---------------- */
    /**
     * همگام‌سازی کش با سرور. اگر اتصال برقرار نباشد، کش قبلی حفظ می‌شود و
     * خطا برگردانده می‌شود (بدون هیچ داده ساختگی).
     */
    async refresh(force) {
      if (!force && this._syncPromise) return this._syncPromise;
      if (!force && Date.now() - this._lastSync < 1200 && this._online) return { ok: true, cached: true };
      this._syncPromise = (async () => {
        try {
          const [patients, analyses, notifications] = await Promise.all([
            D.api.getPatients(), D.api.getAnalyses(), D.api.getNotifications(),
          ]);
          this.data.patients = Array.isArray(patients) ? patients : [];
          this.data.analyses = Array.isArray(analyses) ? analyses : [];
          this.data.notifications = Array.isArray(notifications) ? notifications : [];
          this._lastSync = Date.now();
          this._online = true;
          this._lastError = null;
          if (D.app && D.app.refreshNotifUI) D.app.refreshNotifUI();
          return { ok: true };
        } catch (e) {
          this._online = false;
          this._lastError = e.message || 'اتصال به سرور برقرار نشد';
          return { ok: false, error: this._lastError };
        } finally {
          this._syncPromise = null;
        }
      })();
      return this._syncPromise;
    },
    get online() { return this._online; },
    get lastError() { return this._lastError; },

    /* ---------------- patients (cache; mutations via API) ---------------- */
    patients() { return this.data.patients; },
    patient(id) { return this.data.patients.find((p) => p.id === id) || null; },
    patientAnalyses(id) {
      return this.data.analyses.filter((a) => a.patientId === id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    },
    async addPatient(p) {
      const rec = await D.api.createPatient(p);   // throws ApiError on validation/server error
      this.data.patients.unshift(rec);
      this.refresh(true); // background resync
      return rec;
    },
    async updatePatient(id, patch) {
      const rec = await D.api.updatePatient(id, patch);
      const i = this.data.patients.findIndex((p) => p.id === id);
      if (i >= 0) this.data.patients[i] = rec;
      return rec;
    },
    async deletePatient(id) {
      await D.api.deletePatient(id);
      this.data.patients = this.data.patients.filter((p) => p.id !== id);
      this.data.analyses = this.data.analyses.map((a) => a.patientId === id ? Object.assign({}, a, { patientId: null }) : a);
    },

    /* ---------------- analyses (cache; mutations via API) ---------------- */
    analyses() { return this.data.analyses; },
    analysis(id) { return this.data.analyses.find((a) => a.id === id) || null; },
    async getAnalysisFresh(id) {
      const rec = await D.api.getAnalysis(id);
      this._upsertAnalysis(rec);
      return rec;
    },
    _upsertAnalysis(rec) {
      const i = this.data.analyses.findIndex((a) => a.id === rec.id);
      if (i >= 0) this.data.analyses[i] = rec; else this.data.analyses.unshift(rec);
      this.data.analyses.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    },
    async addAnalysis(rec) {
      // سرور خودش رکورد را ساخته؛ این‌جا فقط کش را به‌روز می‌کنیم
      this._upsertAnalysis(rec);
      this.refresh(true);
      return rec;
    },
    async setAnalysisStatus(id, status) {
      const updated = await D.api.setAnalysisStatus(id, status);
      this._upsertAnalysis(updated);
      return updated;
    },
    async deleteAnalysis(id) {
      await D.api.deleteAnalysis(id);
      this.data.analyses = this.data.analyses.filter((a) => a.id !== id);
    },

    /* ---------------- notifications ---------------- */
    notifications() {
      const prefs = (this.data.settings && this.data.settings.notifications) || {};
      return this.data.notifications.filter((n) => prefs[n.type] !== false);
    },
    unreadCount() { return this.notifications().filter((n) => !n.read).length; },
    async markNotificationRead(id) {
      const n = this.data.notifications.find((x) => x.id === id);
      if (n) n.read = true;
      try { await D.api.markNotification(id); } catch (e) {}
    },
    async markAllNotificationsRead() {
      this.data.notifications.forEach((n) => { n.read = true; });
      try { await D.api.markNotification('all'); } catch (e) {}
    },
    async clearNotifications() {
      this.data.notifications = [];
      try { await D.api.clearNotifications(); } catch (e) {}
    },
    async addNotification(n) {
      try {
        const rec = await D.api.addNotification(n);
        this.data.notifications.unshift(rec);
        if (D.app && D.app.refreshNotifUI) D.app.refreshNotifUI();
        return rec;
      } catch (e) { return null; }
    },
  };

  D.store = Store;
  D.DEFAULT_SETTINGS = DEFAULT_SETTINGS;
})();
