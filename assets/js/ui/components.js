/* =====================================================================
   DentAI — components.js
   کامپوننت‌های رابط: توست، مودال، دیالوگ تأیید، منوهای کشویی و…
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  /* ---------- Toast ---------- */
  const TOAST_ICONS = { success: 'circle-check', error: 'circle-x', warning: 'triangle-alert', info: 'info' };
  D.toast = function (title, opts) {
    const o = (typeof opts === 'string') ? { message: opts } : (opts || {});
    const type = o.type || 'info';
    const root = document.getElementById('toast-root');
    const el = D.el(`
      <div class="toast ${type}" role="status" style="--dur:${(o.duration || 4500)}ms">
        <span class="toast-icon"><i data-lucide="${TOAST_ICONS[type] || 'info'}"></i></span>
        <div class="toast-body">
          <strong>${D.esc(title)}</strong>
          ${o.message ? `<span>${D.esc(o.message)}</span>` : ''}
        </div>
        <button class="toast-close" type="button" aria-label="بستن"><i data-lucide="x"></i></button>
      </div>`);
    root.appendChild(el);
    D.refreshIcons(el);
    const remove = () => {
      if (!el.isConnected) return;
      el.classList.add('out');
      setTimeout(() => el.remove(), 230);
    };
    el.querySelector('.toast-close').addEventListener('click', remove);
    setTimeout(remove, o.duration || 4500);
    return el;
  };

  /* ---------- Modal system ---------- */
  let modalStack = [];
  D.modal = {
    open(opts) {
      const o = Object.assign({ title: '', icon: 'info', size: '', body: '', footer: '', closable: true, onMount: null, onClose: null, className: '' }, opts || {});
      const root = document.getElementById('modal-root');
      const backdrop = D.el(`
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="${D.esc(o.title || 'پنجره')}">
          <div class="modal ${o.size ? 'modal-' + o.size : ''} ${o.className}">
            <div class="modal-head">
              <h3>${o.icon ? `<i data-lucide="${o.icon}"></i>` : ''}<span>${D.esc(o.title)}</span></h3>
              ${o.closable ? '<button class="icon-btn btn-sm modal-x" type="button" aria-label="بستن"><i data-lucide="x"></i></button>' : ''}
            </div>
            <div class="modal-body">${o.body}</div>
            ${o.footer ? `<div class="modal-foot">${o.footer}</div>` : ''}
          </div>
        </div>`);
      const modalEl = backdrop.querySelector('.modal');
      const close = (result) => {
        if (!backdrop.isConnected) return;
        const idx = modalStack.indexOf(entry);
        if (idx >= 0) modalStack.splice(idx, 1);
        document.removeEventListener('keydown', onKey);
        backdrop.remove();
        if (!modalStack.length) document.body.style.overflow = '';
        if (typeof o.onClose === 'function') o.onClose(result);
      };
      const entry = { el: backdrop, modalEl, close };
      const onKey = (e) => {
        if (e.key === 'Escape' && o.closable && modalStack[modalStack.length - 1] === entry) { e.stopPropagation(); close(); }
      };
      backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop && o.closable) close(); });
      if (backdrop.querySelector('.modal-x')) backdrop.querySelector('.modal-x').addEventListener('click', () => close());
      root.appendChild(backdrop);
      D.refreshIcons(backdrop);
      modalStack.push(entry);
      document.body.style.overflow = 'hidden';
      document.addEventListener('keydown', onKey);
      if (typeof o.onMount === 'function') o.onMount(modalEl, close, backdrop);
      const firstFocusable = modalEl.querySelector('input, select, textarea, button:not(.modal-x)');
      if (firstFocusable) setTimeout(() => { try { firstFocusable.focus({ preventScroll: true }); } catch (e) {} }, 60);
      return entry;
    },
    closeAll() { [...modalStack].forEach((m) => m.close()); },
    get top() { return modalStack[modalStack.length - 1] || null; },
  };

  /* ---------- Confirm dialog ---------- */
  D.confirm = function (opts) {
    const o = Object.assign({
      title: 'تأیید عملیات', message: '', confirmText: 'تأیید', cancelText: 'انصراف',
      danger: false, icon: null, onConfirm: null, onCancel: null,
    }, opts || {});
    const icon = o.icon || (o.danger ? 'triangle-alert' : 'circle-help');
    const entry = D.modal.open({
      title: o.title,
      icon: icon,
      closable: true,
      body: `
        <div class="modal-icon-danger ${o.danger ? '' : 'modal-icon-warn'}"><i data-lucide="${icon}"></i></div>
        <p class="modal-text">${o.message}</p>`,
      footer: `
        <button class="btn btn-ghost" data-act="cancel" type="button">${D.esc(o.cancelText)}</button>
        <button class="btn ${o.danger ? 'btn-danger-solid' : 'btn-primary'}" data-act="ok" type="button">${D.esc(o.confirmText)}</button>`,
      onClose: (res) => { if (res !== 'ok' && typeof o.onCancel === 'function') o.onCancel(); },
    });
    entry.modalEl.querySelector('[data-act="cancel"]').addEventListener('click', () => entry.close('cancel'));
    entry.modalEl.querySelector('[data-act="ok"]').addEventListener('click', () => {
      entry.close('ok');
      if (typeof o.onConfirm === 'function') o.onConfirm();
    });
    return entry;
  };

  /* ---------- Dropdown helper ---------- */
  D.bindDropdown = function (btn, panel, opts) {
    const o = opts || {};
    const close = () => { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    const open = () => { panel.hidden = false; btn.setAttribute('aria-expanded', 'true'); if (o.onOpen) o.onOpen(); };
    const toggle = (e) => { e.stopPropagation(); panel.hidden ? open() : close(); };
    btn.addEventListener('click', toggle);
    document.addEventListener('click', (e) => {
      if (panel.hidden) return;
      if (panel.contains(e.target) || btn.contains(e.target)) return;
      close();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) close(); });
    return { open, close, toggle };
  };

  /* ---------- Small render helpers ---------- */
  D.ui = {
    riskBadge(level, opts) {
      const o = opts || {};
      const r = D.RISK[level] || D.RISK.none;
      const cls = level === 'low' ? 'badge-low' : level === 'med' ? 'badge-med' : level === 'high' ? 'badge-high' : 'badge-none';
      return `<span class="badge ${cls} badge-dot">${o.short ? r.label : r.full}</span>`;
    },
    riskPill(level) {
      const r = D.RISK[level] || D.RISK.none;
      return `<span class="risk-pill"><span class="risk-dot ${r.cls}"></span>${r.full}</span>`;
    },
    demoFlag(text) {
      // سازگاری با نسخه‌های قبلی: دیگر «داده نمایشی» وجود ندارد
      return `<span class="badge badge-info"><i data-lucide="cpu"></i>${D.esc(text || 'مدل')}</span>`;
    },
    emptyState(opts) {
      const o = Object.assign({ icon: 'inbox', title: 'موردی یافت نشد', text: '', action: '' }, opts || {});
      return `<div class="empty-state">
        <div class="empty-icon"><i data-lucide="${o.icon}"></i></div>
        <strong>${D.esc(o.title)}</strong>
        ${o.text ? `<p>${o.text}</p>` : ''}
        ${o.action || ''}
      </div>`;
    },
    avatar(name, size, extraStyle) {
      const s = size === 'sm' ? 'avatar-sm' : 'avatar';
      const inline = D.avatarColors(name) + (extraStyle ? ';' + extraStyle : '');
      return `<span class="${s}" style="${inline}">${D.esc(D.initials(name))}</span>`;
    },
    pageHead(opts) {
      const o = opts || {};
      return `<div class="page-head">
        <div class="page-head-main">
          ${o.eyebrow ? `<span class="page-eyebrow"><i data-lucide="${o.eyebrowIcon || 'sparkles'}"></i>${D.esc(o.eyebrow)}</span>` : ''}
          <h1 class="page-title">${D.esc(o.title || '')}</h1>
          ${o.sub ? `<p class="page-sub">${o.sub}</p>` : ''}
        </div>
        ${o.actions ? `<div class="page-actions">${o.actions}</div>` : ''}
      </div>`;
    },
    /** form field builder with error container */
    field(opts) {
      const o = Object.assign({ id: '', label: '', type: 'text', value: '', placeholder: '', required: false, hint: '', error: '', span: false, attrs: '', options: null, rows: 0 }, opts || {});
      let control;
      if (o.type === 'select') {
        control = `<select class="select" id="${o.id}" ${o.attrs}>${(o.options || []).map((op) => `<option value="${D.esc(op.value)}" ${String(op.value) === String(o.value) ? 'selected' : ''}>${D.esc(op.label)}</option>`).join('')}</select>`;
      } else if (o.type === 'textarea') {
        control = `<textarea class="textarea" id="${o.id}" rows="${o.rows || 3}" placeholder="${D.esc(o.placeholder)}" ${o.attrs}>${D.esc(o.value)}</textarea>`;
      } else {
        control = `<input class="input" id="${o.id}" type="${o.type}" value="${D.esc(o.value)}" placeholder="${D.esc(o.placeholder)}" ${o.attrs}>`;
      }
      return `<div class="field ${o.span ? 'span-2' : ''}" data-field="${o.id}">
        <label class="field-label" for="${o.id}">${D.esc(o.label)}${o.required ? ' <span class="req">*</span>' : ''}</label>
        ${control}
        ${o.hint ? `<span class="field-hint">${D.esc(o.hint)}</span>` : ''}
        <span class="field-error"><i data-lucide="circle-alert"></i><span>${D.esc(o.error || '')}</span></span>
      </div>`;
    },
  };

  /** set/clear field error; returns boolean */
  D.setFieldError = function (form, id, message) {
    const wrap = form.querySelector(`[data-field="${id}"]`);
    if (!wrap) return !message;
    if (message) {
      wrap.classList.add('has-error');
      const err = wrap.querySelector('.field-error span');
      if (err) err.textContent = message;
      return false;
    }
    wrap.classList.remove('has-error');
    return true;
  };

  /** simple validation helper: rules = [{id, test(value, form), message}] */
  D.validateForm = function (form, rules) {
    let ok = true;
    rules.forEach((r) => {
      const el = form.querySelector('#' + r.id);
      const val = el ? D.toLatinDigits((el.value || '').trim()) : '';
      const valid = r.test ? r.test(val, form) : !!val;
      D.setFieldError(form, r.id, valid ? '' : r.message);
      if (!valid && ok) { ok = false; if (el) el.focus(); }
    });
    return ok;
  };
})();
