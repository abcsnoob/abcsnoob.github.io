/**
 * Material 3 Expressive Loading Indicator (<m3-loading-indicator>)
 * 7-shape morphing spring-rotated SVG spinner + full-page loading overlay.
 */
(() => {
  if (!customElements.get("m3-loading-indicator")) {
    const SAMPLES = 72;
    const CENTER = 24;
    const BASE_RADIUS = 19;
    const MORPH_DURATION = 650;
    const ROTATION_DURATION = 4666;

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    function regularPolygonRadius(angle, sides, roundness = 0.35) {
      const sector = (Math.PI * 2) / sides;
      const local = (((angle % sector) + sector) % sector) - sector / 2;
      const poly = Math.cos(Math.PI / sides) / Math.cos(local);
      return 1 + (poly - 1) * (1 - roundness);
    }

    function ellipseRadius(angle, rx, ry) {
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      return (rx * ry) / Math.sqrt((ry * c) ** 2 + (rx * s) ** 2);
    }

    function superellipseRadius(angle, rx, ry, n = 4) {
      const c = Math.abs(Math.cos(angle) / rx);
      const s = Math.abs(Math.sin(angle) / ry);
      return 1 / Math.pow(Math.pow(c, n) + Math.pow(s, n), 1 / n);
    }

    // Official M3 Expressive 7-shape morph sequence:
    // soft-burst -> cookie-9 -> pentagon -> pill -> sunny -> cookie-4 -> oval
    const SHAPE_GENERATORS = [
      (a) => 0.86 + 0.14 * Math.cos(a * 10),
      (a) => 0.90 + 0.10 * Math.cos(a * 9),
      (a) => 0.94 * regularPolygonRadius(a + Math.PI / 2, 5, 0.32),
      (a) => superellipseRadius(a, 1.0, 0.58, 3.6),
      (a) => 0.84 + 0.16 * Math.cos(a * 8),
      (a) => 0.86 + 0.14 * Math.cos(a * 4),
      (a) => ellipseRadius(a, 0.98, 0.70)
    ];

    const SHAPES = SHAPE_GENERATORS.map((fn) => {
      const radii = new Float32Array(SAMPLES);
      for (let i = 0; i < SAMPLES; i++) {
        radii[i] = fn((i / SAMPLES) * Math.PI * 2) * BASE_RADIUS;
      }
      return radii;
    });

    function buildPathFromRadii(radii, rotationRad = 0) {
      let d = "";
      for (let i = 0; i < SAMPLES; i++) {
        const angle = (i / SAMPLES) * Math.PI * 2 + rotationRad;
        const r = radii[i];
        const x = (CENTER + Math.cos(angle) * r).toFixed(2);
        const y = (CENTER + Math.sin(angle) * r).toFixed(2);
        d += i === 0 ? `M${x},${y}` : `L${x},${y}`;
      }
      return `${d}Z`;
    }

    function easeOutSpring(t) {
      if (reducedMotionQuery.matches) return 1 - Math.pow(1 - t, 3);
      const c4 = (2 * Math.PI) / 3.4;
      if (t <= 0) return 0;
      if (t >= 1) return 1;
      return Math.pow(2, -8.5 * t) * Math.sin((t * 8.5 - 0.75) * c4) + 1;
    }

    const interpolated = new Float32Array(SAMPLES);

    class M3LoadingIndicator extends HTMLElement {
      connectedCallback() {
        const variant = this.getAttribute("variant") === "contained" ? "contained" : "uncontained";
        const size = Number(this.getAttribute("size") || 0);
        this.classList.add("m3-loading-indicator", `m3-loading-indicator--${variant}`);
        this.setAttribute("role", "progressbar");
        this.setAttribute("aria-valuemin", "0");
        this.setAttribute("aria-valuemax", "100");
        this.setAttribute("aria-valuenow", "0");
        if (!this.hasAttribute("aria-label")) {
          this.setAttribute("aria-label", "Đang tải...");
        }
        if (size > 0) {
          this.style.width = `${size}px`;
          this.style.height = `${size}px`;
        }

        this.innerHTML = `
          <svg viewBox="0 0 48 48" width="${size || 48}" height="${size || 48}" aria-hidden="true">
            <path class="m3-loading-shape" d="${buildPathFromRadii(SHAPES[0])}"></path>
          </svg>
        `;

        this._path = this.querySelector(".m3-loading-shape");
        this._rafId = null;
        this._running = false;
        this._startTime = 0;

        if (this.hasAttribute("autoplay")) {
          this.start();
        }
      }

      disconnectedCallback() {
        this.stop();
      }

      setProgress(progress) {
        const raw = Number(progress);
        const p = Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 0;
        if (!this._path || this._running) return;
        const shapePos = p * 2;
        const idx = Number.isFinite(shapePos) ? Math.floor(shapePos) % SHAPES.length : 0;
        const next = (idx + 1) % SHAPES.length;
        const localT = shapePos - Math.floor(shapePos);
        const from = SHAPES[idx] || SHAPES[0];
        const to = SHAPES[next] || SHAPES[0];

        for (let i = 0; i < SAMPLES; i++) {
          interpolated[i] = from[i] + (to[i] - from[i]) * localT;
        }
        this._path.setAttribute("d", buildPathFromRadii(interpolated, p * Math.PI * 1.1));
      }

      start() {
        if (this._running || !this._path) return;
        this._running = true;
        this._startTime = performance.now();

        const tick = (now) => {
          if (!this._running) return;
          const elapsed = now - this._startTime;
          const cyclePos = elapsed / MORPH_DURATION;
          const idx = Number.isFinite(cyclePos) ? Math.floor(cyclePos) % SHAPES.length : 0;
          const next = (idx + 1) % SHAPES.length;
          const localT = cyclePos - Math.floor(cyclePos);
          const eased = easeOutSpring(Number.isFinite(localT) ? localT : 0);

          const from = SHAPES[idx] || SHAPES[0];
          const to = SHAPES[next] || SHAPES[0];
          for (let i = 0; i < SAMPLES; i++) {
            interpolated[i] = from[i] + (to[i] - from[i]) * eased;
          }

          const rotation = reducedMotionQuery.matches
            ? 0
            : ((elapsed % ROTATION_DURATION) / ROTATION_DURATION) * Math.PI * 2;

          this._path.setAttribute("d", buildPathFromRadii(interpolated, rotation));
          this._rafId = requestAnimationFrame(tick);
        };

        this._rafId = requestAnimationFrame(tick);
      }

      stop() {
        this._running = false;
        if (this._rafId !== null) {
          cancelAnimationFrame(this._rafId);
          this._rafId = null;
        }
      }
    }

    customElements.define("m3-loading-indicator", M3LoadingIndicator);
  }

  /* ---------- Full-page M3 Expressive Loader ---------- */
  let loaderDepth = 0;

  function ensurePageLoader() {
    let el = document.getElementById("m3-page-loader");
    if (el) return el;
    el = document.createElement("div");
    el.id = "m3-page-loader";
    el.className = "m3-page-loader";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.innerHTML = `
      <m3-loading-indicator variant="contained" size="64" autoplay></m3-loading-indicator>
      <p class="m3-page-loader-text">Đang tải nội dung...</p>
    `;
    (document.body || document.documentElement).appendChild(el);
    return el;
  }

  window.showPageLoader = (text = "Đang tải nội dung...") => {
    loaderDepth += 1;
    const el = ensurePageLoader();
    const label = el.querySelector(".m3-page-loader-text");
    if (label && text) label.textContent = text;
    el.classList.remove("hidden");
    const ind = el.querySelector("m3-loading-indicator");
    ind?.start?.();
  };

  window.hidePageLoader = (force = false) => {
    loaderDepth = force ? 0 : Math.max(0, loaderDepth - 1);
    if (loaderDepth > 0) return;
    const el = document.getElementById("m3-page-loader");
    if (!el) return;
    el.classList.add("hidden");
    const ind = el.querySelector("m3-loading-indicator");
    setTimeout(() => {
      if (el.classList.contains("hidden")) ind?.stop?.();
    }, 320);
  };

  window.m3SpinnerHtml = (label = "Đang tải...", size = 56) =>
    `<div class="m3-inline-loader" role="status" aria-live="polite">
      <m3-loading-indicator variant="contained" size="${size}" autoplay></m3-loading-indicator>
      <p class="meta">${label}</p>
    </div>`;
})();
