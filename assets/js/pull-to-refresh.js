(() => {
  if (window.__ptrInitialized) return;
  window.__ptrInitialized = true;

  const PULL_THRESHOLD = 72;
  const MAX_PULL = 112;
  const RESISTANCE = 0.55;
  const INTERACTIVE_SELECTOR = "a, button, input, textarea, select, label, [role='button'], pre, code";

  function initPullToRefresh() {
    if (!customElements.get("m3-loading-indicator")) return;
    if (document.getElementById("ptr-overlay")) return;

    const overlay = document.createElement("div");
    overlay.id = "ptr-overlay";
    overlay.className = "ptr-overlay";
    overlay.setAttribute("aria-hidden", "true");
    overlay.innerHTML = `<m3-loading-indicator variant="contained"></m3-loading-indicator>`;
    document.body.prepend(overlay);

    const indicator = overlay.querySelector("m3-loading-indicator");

    let active = false;
    let refreshing = false;
    let startY = 0;
    let startX = 0;
    let currentPull = 0;
    let pointerId = null;

    function updateVisual(pullPx) {
      const progress = Math.max(0, Math.min(1, pullPx / PULL_THRESHOLD));
      const scale = 0.65 + progress * 0.35;
      const translateY = Math.min(MAX_PULL, pullPx) - 56;
      overlay.style.transform = `translate(-50%, ${translateY}px) scale(${scale.toFixed(3)})`;
      overlay.style.opacity = String(Math.min(1, progress * 1.15));
      overlay.classList.toggle("armed", progress >= 1);
      indicator.setProgress(progress);
    }

    function resetOverlay() {
      overlay.classList.remove("dragging", "armed", "refreshing");
      overlay.style.transform = "translate(-50%, -64px) scale(0.65)";
      overlay.style.opacity = "0";
      indicator.stop();
      currentPull = 0;
    }

    async function triggerRefresh() {
      refreshing = true;
      overlay.classList.remove("dragging", "armed");
      overlay.classList.add("refreshing");
      overlay.style.transform = `translate(-50%, 20px) scale(1)`;
      overlay.style.opacity = "1";
      overlay.setAttribute("aria-hidden", "false");
      indicator.start();

      try {
        if (typeof window.spaRefresh === "function") {
          await window.spaRefresh();
        } else {
          await new Promise((resolve) => setTimeout(resolve, 650));
          document.dispatchEvent(new CustomEvent("spa-refresh"));
        }
        window.showSnackbar?.("Đã tải lại nội dung");
      } finally {
        refreshing = false;
        overlay.setAttribute("aria-hidden", "true");
        resetOverlay();
      }
    }

    function canStart(target) {
      if (refreshing || window.scrollY > 0) return false;
      if (target instanceof Element && target.closest(INTERACTIVE_SELECTOR)) return false;
      const selection = window.getSelection?.();
      if (selection && !selection.isCollapsed) return false;
      return true;
    }

    // Touch support
    window.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length !== 1 || !canStart(e.target)) return;
        active = true;
        startY = e.touches[0].clientY;
        startX = e.touches[0].clientX;
        currentPull = 0;
      },
      { passive: true }
    );

    window.addEventListener(
      "touchmove",
      (e) => {
        if (!active || refreshing || e.touches.length !== 1) return;
        const dy = e.touches[0].clientY - startY;
        const dx = Math.abs(e.touches[0].clientX - startX);

        if (dy <= 0 || window.scrollY > 0 || (dx > dy && currentPull === 0)) {
          if (currentPull > 0) resetOverlay();
          return;
        }

        if (dy > 8) {
          e.preventDefault();
          overlay.classList.add("dragging");
          currentPull = Math.min(MAX_PULL, (dy - 8) * RESISTANCE);
          updateVisual(currentPull);
        }
      },
      { passive: false }
    );

    const endTouch = () => {
      if (!active) return;
      active = false;
      if (refreshing) return;
      if (currentPull >= PULL_THRESHOLD) {
        triggerRefresh();
      } else {
        resetOverlay();
      }
    };

    window.addEventListener("touchend", endTouch, { passive: true });
    window.addEventListener("touchcancel", endTouch, { passive: true });

    // Mouse support (via Pointer Events)
    window.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || !canStart(e.target)) return;
      active = true;
      pointerId = e.pointerId;
      startY = e.clientY;
      startX = e.clientX;
      currentPull = 0;
    });

    window.addEventListener("pointermove", (e) => {
      if (!active || refreshing || e.pointerType !== "mouse" || e.pointerId !== pointerId) return;
      const dy = e.clientY - startY;
      const dx = Math.abs(e.clientX - startX);

      if (dy <= 8 || window.scrollY > 0 || (dx > dy && currentPull === 0)) {
        if (currentPull > 0) resetOverlay();
        return;
      }

      overlay.classList.add("dragging");
      currentPull = Math.min(MAX_PULL, (dy - 8) * RESISTANCE);
      updateVisual(currentPull);
    });

    const endMouse = (e) => {
      if (!active || (e.pointerId !== undefined && e.pointerId !== pointerId)) return;
      active = false;
      pointerId = null;
      if (refreshing) return;
      if (currentPull >= PULL_THRESHOLD) {
        triggerRefresh();
      } else {
        resetOverlay();
      }
    };

    window.addEventListener("pointerup", endMouse);
    window.addEventListener("pointercancel", endMouse);

    // Mouse wheel / trackpad overscroll-up support at top of page
    let wheelPull = 0;
    let wheelResetTimer = null;

    window.addEventListener(
      "wheel",
      (e) => {
        if (refreshing || active) return;
        if (window.scrollY > 0 || e.deltaY >= 0) {
          if (wheelPull > 0) {
            clearTimeout(wheelResetTimer);
            wheelPull = 0;
            resetOverlay();
          }
          return;
        }
        if (e.target instanceof Element && e.target.closest("pre, code, textarea")) return;

        wheelPull = Math.min(MAX_PULL, wheelPull + Math.abs(e.deltaY) * 0.42);
        overlay.classList.add("dragging");
        updateVisual(wheelPull);

        clearTimeout(wheelResetTimer);
        if (wheelPull >= PULL_THRESHOLD) {
          wheelPull = 0;
          triggerRefresh();
          return;
        }

        wheelResetTimer = setTimeout(() => {
          if (!refreshing) {
            wheelPull = 0;
            resetOverlay();
          }
        }, 320);
      },
      { passive: true }
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPullToRefresh, { once: true });
  } else {
    initPullToRefresh();
  }
})();
