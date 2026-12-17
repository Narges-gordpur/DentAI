/* =====================================================================
   DentAI — analysisModel.js
   توابع مشترک درباره رکوردهای تحلیل: دسترسی به یافته‌ها، نقشهٔ دندان‌ها،
   سطح خطر کلی، نشانی تصویر (از سرور) و خروجی JSON.
   همه‌ی رکوردها خروجی واقعی مدل YOLO هستند — هیچ داده‌ای ساخته نمی‌شود.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  const STATUS = {
    completed: { fa: 'تکمیل‌شده', icon: 'circle-check', cls: 'badge-low' },
    review: { fa: 'نیازمند بازبینی', icon: 'eye', cls: 'badge-med' },
    confirmed: { fa: 'تأییدشده توسط پزشک', icon: 'badge-check', cls: 'badge-info' },
    pending: { fa: 'در حال پردازش', icon: 'loader-circle', cls: 'badge-info' },
    failed: { fa: 'ناموفق', icon: 'circle-x', cls: 'badge-high' },
  };

  // راهنمای ورودی آموزشی است، نه دستور تجویز تصویربرداری یا تشخیص بالینی.
  const COVERAGE = [
    ['caries','پوسیدگی دندان','بایت‌وینگ یا پری‌اپیکال؛ گاهی پانورامیک'],
    ['interproximal','پوسیدگی بین‌دندانی','بایت‌وینگ و معاینه'],
    ['gingivitis','التهاب لثه','عکس داخل‌دهانی و معاینه لثه'],
    ['periodontal','پریودنتیت / یافته فورکیشن','رادیوگرافی و معاینه پریودنتال'],
    ['bone','تحلیل استخوان','رادیوگرافی و بررسی پریودنتال'],
    ['plaque','پلاک دندانی','عکس داخل‌دهانی و معاینه'],
    ['calculus','جرم دندانی','عکس داخل‌دهانی و معاینه'],
    ['periapical','ضایعات اطراف ریشه','پری‌اپیکال؛ گاهی پانورامیک و تست پالپ'],
    ['abscess','آبسه مشکوک','معاینه، علائم و رادیوگرافی در صورت نیاز'],
    ['fracture','شکستگی دندان','عکس داخل‌دهانی و رادیوگرافی متناسب با معاینه'],
    ['root_resorption','تحلیل ریشه','رادیوگرافی پری‌اپیکال؛ گاهی CBCT'],
    ['impacted','دندان نهفته','رادیوگرافی پانورامیک و معاینه'],
    ['jaw_lesion','ضایعات مشکوک استخوان فک','رادیوگرافی؛ گاهی CBCT و بررسی تخصصی'],
    ['pulp','بیماری پالپ','معاینه و تست‌های پالپ؛ رادیوگرافی تکمیلی'],
    ['cyst','کیست فکی','رادیوگرافی یا CBCT و بررسی تخصصی'],
    ['development','ناهنجاری رشد دندان','معاینه و رادیوگرافی متناسب'],
    ['trauma','تروما','معاینه و تصویربرداری متناسب با آسیب'],
    ['mucosa','بیماری مخاط','عکس داخل‌دهانی و معاینه'],
    ['implant','بیماری اطراف ایمپلنت','معاینه پری‌ ایمپلنت و رادیوگرافی'],
    ['enamel','تغییرات مینا','عکس داخل‌دهانی و معاینه'],
    ['structural','اختلالات ساختاری','معاینه و تصویربرداری متناسب'],
    ['oral_cancer','ضایعات مشکوک سرطان و بالقوه بدخیم','معاینه مخاط، عکس و در صورت لزوم نمونه‌برداری'],
    ['odontogenic_tumor','تومور ادنتوژنیک','رادیوگرافی یا CBCT و بررسی تخصصی'],
    ['salivary','بیماری غدد بزاقی','معاینه و تصویربرداری یا آزمایش متناسب'],
    ['jaw_anomaly','ناهنجاری فک و صورت','معاینه و تصویربرداری متناسب'],
    ['tmj','اختلال مفصل گیجگاهی‌فکی','معاینه؛ در صورت لزوم MRI یا CBCT'],
    ['complex_perio','اختلالات پیچیده پریودنتال','معاینه کامل پریودنتال و رادیوگرافی'],
  ].map(([id, name, required]) => ({id, name, required}));

  const AnalysisModel = {
    STATUS,
    COVERAGE,

    /** رکورد تحلیل (از سرور) را برای نمایش آماده می‌کند. */
    hydrate(rec) {
      if (!rec) return null;
      const a = Object.assign({}, rec);
      if (!Array.isArray(a.findings)) a.findings = [];
      a.findings = a.findings.map((f) => Object.assign({ simulated: false }, f));
      if (!Array.isArray(a.notEvaluated)) a.notEvaluated = [];
      if (!a.overall) a.overall = this.overallFromFindings(a.findings);
      if (!a.teeth) a.teeth = this.teethMap(a.findings);
      return a;
    },

    /** متن کلی بر پایهٔ یافته‌ها (فقط وقتی سرور overall نفرستاده باشد) */
    overallFromFindings(findings) {
      const list = findings || [];
      if (!list.length) {
        return {
          level: 'none',
          title: 'یافتهٔ قابل‌اعتمادی شناسایی نشد',
          text: 'مدل در این تصویر هیچ یافته‌ای بالاتر از آستانهٔ اطمینان پیدا نکرد. نبود یافته به معنای سالم بودن دندان‌ها نیست.',
        };
      }
      const risks = new Set(list.map((f) => f.risk));
      if (risks.has('high')) {
        return { level: 'high', title: 'یافتهٔ با اولویت بالا شناسایی شد', text: `مدل ${D.faDigits(list.length)} یافته شناسایی کرد که دست‌کم یکی در سطح «اولویت بالا» است. بررسی بالینی توصیه می‌شود.` };
      }
      if (risks.has('med')) {
        return { level: 'med', title: 'یافته‌هایی با اولویت متوسط شناسایی شد', text: `مدل ${D.faDigits(list.length)} یافته شناسایی کرد. این یافته‌ها باید در معاینهٔ بالینی تأیید یا رد شوند.` };
      }
      return { level: 'low', title: 'یافته‌های با اولویت پایین', text: `مدل ${D.faDigits(list.length)} یافته با اولویت پایین شناسایی کرد.` };
    },

    /** map: tooth -> [{conditionId, risk, confidence}] */
    teethMap(findings) {
      const map = {};
      (findings || []).forEach((f) => {
        (f.teeth || []).forEach((t) => {
          if (!map[t]) map[t] = [];
          map[t].push({ conditionId: f.conditionId, risk: f.risk, confidence: f.confidence, status: f.status });
        });
      });
      return map;
    },

    /** سطح خطر کلی از روی یافته‌ها */
    overallLevel(findings) {
      const set = new Set((findings || []).map((f) => f.risk));
      if (set.has('high')) return 'high';
      if (set.has('med')) return 'med';
      if (set.has('low')) return 'low';
      return 'none';
    },

    /** نشانی تصویر تحلیل — همیشه از سرور (endpoint تصویر) */
    imageUrl(rec) {
      if (!rec || !rec.id) return null;
      if (rec.imageAvailable === false) return null;
      return D.api.imageUrl(rec);
    },

    /** short fa outcome for tables */
    summaryLevel(rec) {
      const a = this.hydrate(rec);
      return this.overallLevel(a.findings);
    },

    /** export JSON of a record */
    toExportJson(rec, patient) {
      const a = this.hydrate(rec);
      return {
        platform: 'DentAI',
        disclaimer: 'خروجی مدل هوش مصنوعی است و جایگزین تشخیص قطعی دندان‌پزشک نمی‌شود؛ یافته‌ها اولیه‌اند و نیازمند تأیید بالینی هستند.',
        exportedAt: new Date().toISOString(),
        analysis: {
          id: a.id, createdAt: a.createdAt, status: a.status, source: a.source || 'model',
          modality: a.modality || null,
          model: a.model || null,
          inferenceMs: a.inferenceMs || null,
          quality: a.quality || null,
          overall: a.overall,
          findings: (a.findings || []).map((f) => ({
            condition: f.conditionId, nameFa: D.condName(f.conditionId), risk: f.risk,
            confidence: f.confidence, status: f.status, region: f.region, teeth: f.teeth, boxes: f.boxes,
          })),
          notEvaluated: a.notEvaluated || [],
        },
        patient: patient ? { id: patient.id, name: patient.name, age: patient.age, gender: patient.gender } : null,
      };
    },
  };

  D.analysisModel = AnalysisModel;
})();
