/* =====================================================================
   DentAI — imageViewer.js
   نمایشگر تعاملی تصویر با زوم (چرخ ماوس/دکمه)، جابه‌جایی (کشیدن)، چرخش،
   و لایه‌های کادرهای تشخیصی (فقط اگر داده‌ی مکانی واقعاً موجود باشد).
   بدون کتابخانه خارجی؛ Pointer Events + CSS transform.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.DentAI;

  /**
   * @param {HTMLElement} host عنصری که استیج+کنترل‌ها در آن ساخته می‌شود
   * @param {object} opts { src, alt, boxes: [{x,y,w,h,label,color,conditionId,hidden}], allowRotate, onBoxClick, showBoxes, compact }
   */
  function ImageViewer(host, opts) {
    const o = Object.assign({ src: '', alt: 'تصویر دندان‌پزشکی', boxes: [], allowRotate: true, showBoxes: true, compact: false, onBoxClick: null, onTransform: null }, opts || {});
    this.host = host;
    this.o = o;
    this.state = { scale: 1, rotate: 0, tx: 0, ty: 0, showBoxes: o.showBoxes, activeBox: null };
    this.minScale = 0.5; this.maxScale = 5;
    this.pointers = new Map();
    this.pinchStart = null;
    this.build();
  }

  ImageViewer.prototype.build = function () {
    const o = this.o, compact = o.compact;
    const stageH = compact ? 430 : 520;
    this.host.innerHTML = '';
    const wrap = D.el(`
      <div class="viewer-stage" style="height:${stageH}px" tabindex="0" role="application" aria-label="نمایشگر تصویر — با کشیدن جابه‌جا کنید و با چرخ ماوس بزرگ‌نمایی کنید">
        <div class="pv-topbar">
          <span class="pv-chip"><i data-lucide="${o.showBoxes && o.boxes.length ? 'scan-search' : 'image'}"></i>${o.showBoxes && o.boxes.length ? 'کادرهای مدل' : 'تصویر اصلی'}</span>
          ${o.showBoxes && !o.boxes.length ? '<span class="pv-chip" style="color:var(--warning-text)"><i data-lucide="info"></i>کادری بالاتر از آستانه شناسایی نشد</span>' : ''}
        </div>
        <div class="viewer-canvas">
          <img src="${D.esc(o.src)}" alt="${D.esc(o.alt)}" draggable="false">
          <div class="viewer-boxes"></div>
        </div>
        <div class="pv-toolbar" ${compact ? 'style="position:static;padding:12px 0 0;justify-content:flex-start"' : ''}>
          <div class="pv-toolgroup">
            <button type="button" class="pv-btn" data-v="zoom-out" title="کوچک‌نمایی" aria-label="کوچک‌نمایی"><i data-lucide="zoom-out"></i></button>
            <span class="pv-zoom-val" data-v="zoom-val">100%</span>
            <button type="button" class="pv-btn" data-v="zoom-in" title="بزرگ‌نمایی" aria-label="بزرگ‌نمایی"><i data-lucide="zoom-in"></i></button>
            ${compact ? '' : `
            <span class="pv-toolsep"></span>
            ${o.allowRotate ? `
            <button type="button" class="pv-btn" data-v="rot-ccw" title="چرخش ۹۰ درجه پادساعت‌گرد" aria-label="چرخش به چپ"><i data-lucide="rotate-ccw"></i></button>
            <button type="button" class="pv-btn" data-v="rot-cw" title="چرخش ۹۰ درجه ساعت‌گرد" aria-label="چرخش به راست"><i data-lucide="rotate-cw"></i></button>
            <span class="pv-toolsep"></span>` : ''}
            <button type="button" class="pv-btn" data-v="reset" title="بازنشانی نما" aria-label="بازنشانی نما"><i data-lucide="maximize-2"></i></button>
            ${o.boxes.length ? `<span class="pv-toolsep"></span>
            <button type="button" class="pv-btn active" data-v="toggle-boxes" title="نمایش/پنهان کردن کادرها" aria-label="کلید کادرها" aria-pressed="true"><i data-lucide="scan-search"></i></button>` : ''}`}
          </div>
        </div>
      </div>`);

    this.stage = wrap;
    this.canvas = wrap.querySelector('.viewer-canvas');
    this.img = wrap.querySelector('img');
    this.boxLayer = wrap.querySelector('.viewer-boxes');
    this.zoomVal = wrap.querySelector('[data-v="zoom-val"]');
    this.host.appendChild(wrap);

    // place boxes after image loads (need aspect ratio → use % positioning: independent of load)
    this.renderBoxes();
    this.bindControls();
    this.bindPointer();
    D.refreshIcons(wrap);
    this.apply();
    if (this.img.complete) this.fixCanvasSize(); else this.img.addEventListener('load', () => this.fixCanvasSize());
  };

  ImageViewer.prototype.fixCanvasSize = function () {
    // make canvas exactly size of image (so boxes in % of image align)
    this.canvas.style.width = this.img.clientWidth + 'px';
    this.canvas.style.height = this.img.clientHeight + 'px';
  };

  ImageViewer.prototype.renderBoxes = function () {
    const o = this.o;
    this.boxLayer.innerHTML = '';
    o.boxes.forEach((b, i) => {
      const color = b.color || D.RISK[b.risk] && D.RISK[b.risk].color || '#f59e0b';
      const bx = D.el(`<button type="button" class="viewer-box ${b.hidden ? 'hidden' : ''} ${b.label ? '' : 'no-label'}"
          data-box="${i}" data-label="${D.esc(b.label || '')}"
          style="left:${(b.x * 100).toFixed(3)}%;top:${(b.y * 100).toFixed(3)}%;width:${(b.w * 100).toFixed(3)}%;height:${(b.h * 100).toFixed(3)}%;--c:${color}"
          aria-label="${D.esc(b.label || 'ناحیه مشکوک')}"></button>`);
      bx.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setActiveBox(i);
        if (o.onBoxClick) o.onBoxClick(i, b);
      });
      this.boxLayer.appendChild(bx);
    });
  };

  ImageViewer.prototype.setActiveBox = function (i) {
    this.state.activeBox = (i === null || i === undefined) ? null : i;
    D.$$('.viewer-box', this.boxLayer).forEach((el, idx) => el.classList.toggle('selected', idx === this.state.activeBox));
    if (this.state.activeBox === null) D.$$('.viewer-box', this.boxLayer).forEach((el) => el.classList.remove('dim'));
    else D.$$('.viewer-box', this.boxLayer).forEach((el, idx) => el.classList.toggle('dim', idx !== this.state.activeBox));
  };

  ImageViewer.prototype.setBoxesVisible = function (visible) {
    this.state.showBoxes = visible;
    D.$$('.viewer-box', this.boxLayer).forEach((el) => el.classList.toggle('hidden', !visible));
    const btn = this.stage.querySelector('[data-v="toggle-boxes"]');
    if (btn) { btn.classList.toggle('active', visible); btn.setAttribute('aria-pressed', String(visible)); }
  };

  ImageViewer.prototype.apply = function () {
    this.canvas.style.transform = `translate(${this.state.tx}px, ${this.state.ty}px) rotate(${this.state.rotate}deg) scale(${this.state.scale})`;
    this.zoomVal.textContent = Math.round(this.state.scale * 100) + '%';
    if (this.o.onTransform) this.o.onTransform(this.state);
  };

  ImageViewer.prototype.zoom = function (factor, cx, cy) {
    const prev = this.state.scale;
    const next = D.clamp(prev * factor, this.minScale, this.maxScale);
    if (next === prev) return;
    // zoom around pointer point relative to stage center
    if (cx !== undefined) {
      const rect = this.stage.getBoundingClientRect();
      const dx = cx - (rect.left + rect.width / 2);
      const dy = cy - (rect.top + rect.height / 2);
      const k = next / prev;
      this.state.tx = dx - (dx - this.state.tx) * k;
      this.state.ty = dy - (dy - this.state.ty) * k;
    }
    this.state.scale = next;
    this.apply();
  };

  ImageViewer.prototype.rotate = function (delta) {
    this.state.rotate = (this.state.rotate + delta + 360) % 360;
    this.apply();
  };

  ImageViewer.prototype.reset = function () {
    this.state.scale = 1; this.state.rotate = 0; this.state.tx = 0; this.state.ty = 0;
    this.setActiveBox(null);
    this.apply();
  };

  ImageViewer.prototype.bindControls = function () {
    this.stage.querySelectorAll('.pv-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const v = btn.dataset.v;
        if (v === 'zoom-in') this.zoom(1.25);
        else if (v === 'zoom-out') this.zoom(0.8);
        else if (v === 'rot-cw') this.rotate(90);
        else if (v === 'rot-ccw') this.rotate(-90);
        else if (v === 'reset') this.reset();
        else if (v === 'toggle-boxes') this.setBoxesVisible(!this.state.showBoxes);
      });
    });
    this.stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      this.zoom(factor, e.clientX, e.clientY);
    }, { passive: false });
    this.stage.addEventListener('keydown', (e) => {
      if (e.key === '+' || e.key === '=') { e.preventDefault(); this.zoom(1.2); }
      if (e.key === '-') { e.preventDefault(); this.zoom(0.83); }
      if (e.key === 'r' || e.key === 'R') { e.preventDefault(); this.rotate(90); }
      if (e.key === '0') { e.preventDefault(); this.reset(); }
    });
  };

  ImageViewer.prototype.bindPointer = function () {
    const st = this.stage;
    st.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.pv-btn') || e.target.closest('.viewer-box') || e.target.closest('.pv-toolgroup')) return;
      st.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        this.pinchStart = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), scale: this.state.scale };
      }
      st.style.cursor = 'grabbing';
    });
    st.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const prev = this.pointers.get(e.pointerId);
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2 && this.pinchStart) {
        const pts = [...this.pointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const target = D.clamp(this.pinchStart.scale * (dist / this.pinchStart.dist), this.minScale, this.maxScale);
        this.state.scale = target; this.apply();
        return;
      }
      if (this.state.scale > 1 || this.pointers.size === 1) {
        this.state.tx += dx; this.state.ty += dy;
        // allow panning only when zoomed; gentle rubber-band when at 1x
        if (this.state.scale <= 1) { this.state.tx = D.clamp(this.state.tx, -40, 40); this.state.ty = D.clamp(this.state.ty, -40, 40); }
        this.apply();
      }
    });
    const end = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinchStart = null;
      if (this.pointers.size === 0) st.style.cursor = '';
    };
    st.addEventListener('pointerup', end);
    st.addEventListener('pointercancel', end);
    st.addEventListener('dblclick', (e) => {
      if (e.target.closest('.pv-btn') || e.target.closest('.viewer-box')) return;
      if (this.state.scale > 1.05) this.reset(); else this.zoom(2.2, e.clientX, e.clientY);
    });
  };

  ImageViewer.prototype.destroy = function () { this.host.innerHTML = ''; this.pointers.clear(); };
  ImageViewer.prototype.el = function () { return this.stage; };

  D.ImageViewer = ImageViewer;
})();
