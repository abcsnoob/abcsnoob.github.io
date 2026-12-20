(() => {
  if (window.__m3UiInitialized) return;
  window.__m3UiInitialized = true;

  // 1. Custom Elements: M3 Linear & Circular Progress Indicators (flat & wavy)
  function buildWavePath(width, height, progress, amplitude = 2.6, wavelength = 24, phase = 0) {
    const midY = height / 2;
    const endX = Math.max(0, Math.min(1, progress)) * width;
    if (endX <= 1) return "";
    let d = "";
    for (let x = 0; x <= endX; x += 2) {
      const y = midY + Math.sin(((x + phase) / wavelength) * Math.PI * 2) * amplitude;
      d += x === 0 ? `M${x.toFixed(1)},${y.toFixed(1)}` : `L${x.toFixed(1)},${y.toFixed(1)}`;
    }
    return d;
  }

  if (!customElements.get("m3-progress-linear")) {
    class M3ProgressLinear extends HTMLElement {
      connectedCallback() {
        this.classList.add("m3-progress-linear");
        const isWavy = this.hasAttribute("wavy");
        const isIndeterminate = this.hasAttribute("indeterminate");
        const value = Number(this.getAttribute("value") || 50) / 100;
        const w = 240;
        const h = 12;
        const midY = h / 2;

        if (!isWavy && !isIndeterminate) {
          const endX = Math.max(0, Math.min(1, value)) * w;
          this.innerHTML = `
            <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
              <line x1="0" y1="${midY}" x2="${w}" y2="${midY}" stroke="var(--secondary-container, var(--border))" stroke-width="4" stroke-linecap="round"/>
              <line x1="0" y1="${midY}" x2="${endX}" y2="${midY}" stroke="var(--primary)" stroke-width="4" stroke-linecap="round"/>
            </svg>`;
          return;
        }

        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
        svg.setAttribute("preserveAspectRatio", "none");
        svg.setAttribute("aria-hidden", "true");

        const track = document.createElementNS("http://www.w3.org/2000/svg", "line");
        track.setAttribute("x1", "0");
        track.setAttribute("y1", String(midY));
        track.setAttribute("x2", String(w));
        track.setAttribute("y2", String(midY));
        track.setAttribute("stroke", "var(--secondary-container, var(--border))");
        track.setAttribute("stroke-width", "4");
        track.setAttribute("stroke-linecap", "round");

        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", "var(--primary)");
        path.setAttribute("stroke-width", "3.5");
        path.setAttribute("stroke-linecap", "round");
        path.setAttribute("d", buildWavePath(w, h, isIndeterminate ? 0.35 : value, isWavy ? 2.6 : 0, 22, 0));

        svg.append(track, path);
        this.innerHTML = "";
        this.appendChild(svg);

        let phase = 0;
        let offset = 0;
        const animate = () => {
          if (!this.isConnected) return;
          phase += isWavy ? 0.8 : 0;
          if (isIndeterminate) {
            offset = (offset + 2.4) % (w + 90);
            const startX = Math.max(0, offset - 90);
            const segEnd = Math.min(w, offset);
            if (segEnd > startX) {
              let d = "";
              for (let x = startX; x <= segEnd; x += 2) {
                const amp = isWavy ? 2.6 : 0;
                const y = midY + Math.sin(((x + phase) / 22) * Math.PI * 2) * amp;
                d += x === startX ? `M${x.toFixed(1)},${y.toFixed(1)}` : `L${x.toFixed(1)},${y.toFixed(1)}`;
              }
              path.setAttribute("d", d);
            }
          } else {
            path.setAttribute("d", buildWavePath(w, h, value, 2.6, 22, phase));
          }
          this._raf = requestAnimationFrame(animate);
        };
        this._raf = requestAnimationFrame(animate);
      }
      disconnectedCallback() {
        if (this._raf) cancelAnimationFrame(this._raf);
      }
    }
    customElements.define("m3-progress-linear", M3ProgressLinear);
  }

  // 2. Top SPA Linear Progress Bar
  let topBarEl = null;
  function ensureTopBar() {
    if (topBarEl) return topBarEl;
    topBarEl = document.createElement("div");
    topBarEl.className = "m3-top-progress";
    topBarEl.setAttribute("aria-hidden", "true");
    document.body.prepend(topBarEl);
    return topBarEl;
  }
  window.startTopProgress = () => ensureTopBar().classList.add("active");
  window.finishTopProgress = () => ensureTopBar().classList.remove("active");

  // 3. Snackbar with optional action button
  let snackbarEl = null;
  let snackbarTimer = null;
  function ensureSnackbar() {
    if (snackbarEl) return snackbarEl;
    snackbarEl = document.createElement("div");
    snackbarEl.className = "m3-snackbar";
    snackbarEl.setAttribute("role", "status");
    snackbarEl.setAttribute("aria-live", "polite");
    document.body.appendChild(snackbarEl);
    return snackbarEl;
  }

  window.showSnackbar = (message, options = {}) => {
    const duration = typeof options === "number" ? options : options.duration || 3000;
    const actionLabel = typeof options === "object" ? options.actionLabel : "";
    const onAction = typeof options === "object" ? options.onAction : null;

    const el = ensureSnackbar();
    el.innerHTML = "";
    const textSpan = document.createElement("span");
    textSpan.textContent = message;
    el.appendChild(textSpan);

    if (actionLabel && typeof onAction === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "m3-snackbar-action";
      btn.textContent = actionLabel;
      btn.addEventListener("click", () => {
        el.classList.remove("show");
        clearTimeout(snackbarTimer);
        onAction();
      });
      el.appendChild(btn);
    }

    el.classList.add("show");
    clearTimeout(snackbarTimer);
    snackbarTimer = setTimeout(() => el.classList.remove("show"), duration);
  };

  // 4. Sheets (Bottom & Side Sheet) + Backdrop
  let backdropEl = null;
  function ensureBackdrop() {
    if (backdropEl) return backdropEl;
    backdropEl = document.createElement("div");
    backdropEl.className = "m3-sheet-backdrop";
    backdropEl.addEventListener("click", () => {
      window.closeSheets();
      window.closeAuthDialog();
    });
    document.body.appendChild(backdropEl);
    return backdropEl;
  }

  window.closeSheets = () => {
    document.querySelectorAll(".m3-side-sheet.open, .m3-bottom-sheet.open").forEach((el) => {
      el.classList.remove("open");
      el.setAttribute("aria-hidden", "true");
    });
    if (!document.querySelector(".m3-dialog.open")) {
      ensureBackdrop().classList.remove("open");
    }
  };

  window.openSideSheet = (id) => {
    window.closeSheets();
    const sheet = document.getElementById(id);
    if (!sheet) return;
    ensureBackdrop().classList.add("open");
    sheet.classList.add("open");
    sheet.setAttribute("aria-hidden", "false");
  };

  window.openBottomSheet = (id) => {
    window.closeSheets();
    const sheet = document.getElementById(id);
    if (!sheet) return;
    ensureBackdrop().classList.add("open");
    sheet.classList.add("open");
    sheet.setAttribute("aria-hidden", "false");
  };

  // 5. M3 Auth Dialog (Login / Register)
  function ensureAuthDialog() {
    let dialog = document.getElementById("m3-auth-dialog");
    if (dialog) return dialog;
    dialog = document.createElement("div");
    dialog.id = "m3-auth-dialog";
    dialog.className = "m3-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "auth-dialog-title");
    dialog.setAttribute("aria-hidden", "true");
    dialog.innerHTML = `
      <div class="m3-dialog-header">
        <h2 id="auth-dialog-title">Tài khoản</h2>
        <button type="button" class="icon-btn" data-close-dialog aria-label="Đóng">
          <span class="material-symbols-outlined">close</span>
        </button>
      </div>
      <div class="m3-tabs" data-m3-tabs id="auth-tabs">
        <button type="button" class="m3-tab active" data-tab="login">Đăng nhập</button>
        <button type="button" class="m3-tab" data-tab="register">Đăng ký</button>
      </div>
      <div class="m3-dialog-body">
        <p class="m3-auth-error" id="auth-error" hidden></p>

        <form class="m3-tab-panel active form" data-tab-panel="login" id="auth-login-form">
          <div class="m3-field">
            <span class="m3-field-label">Username hoặc Email</span>
            <input type="text" class="input" name="identifier" required autocomplete="username">
          </div>
          <div class="m3-field">
            <span class="m3-field-label">Mật khẩu</span>
            <input type="password" class="input" name="password" required autocomplete="current-password">
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%">
            <span class="material-symbols-outlined icon-sm">login</span>Đăng nhập
          </button>
        </form>

        <form class="m3-tab-panel form" data-tab-panel="register" id="auth-register-form">
          <div class="m3-field">
            <span class="m3-field-label">Tên hiển thị</span>
            <input type="text" class="input" name="displayName" maxlength="60" placeholder="Abc's Noob">
          </div>
          <div class="m3-field">
            <span class="m3-field-label">Username</span>
            <input type="text" class="input" name="username" required minlength="3" maxlength="32" autocomplete="username" placeholder="vd: abcsnoob">
          </div>
          <div class="m3-field">
            <span class="m3-field-label">Email</span>
            <input type="email" class="input" name="email" required autocomplete="email">
          </div>
          <div class="m3-field">
            <span class="m3-field-label">Mật khẩu (≥ 6 ký tự)</span>
            <input type="password" class="input" name="password" required minlength="6" autocomplete="new-password">
          </div>
          <p class="meta" style="margin:0">Người dùng đầu tiên đăng ký trên backend mới sẽ tự động được cấp quyền <strong>admin</strong> để vào <code>/__noobie-admin</code>.</p>
          <button type="submit" class="btn btn-primary" style="width:100%">
            <span class="material-symbols-outlined icon-sm">person</span>Tạo tài khoản
          </button>
        </form>
      </div>
    `;
    document.body.appendChild(dialog);

    const errEl = dialog.querySelector("#auth-error");
    const showErr = (msg) => {
      errEl.textContent = msg;
      errEl.hidden = !msg;
    };

    dialog.querySelector("[data-close-dialog]").addEventListener("click", () => window.closeAuthDialog());

    dialog.querySelector("#auth-login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      showErr("");
      const btn = e.target.querySelector('button[type="submit"]');
      const fd = new FormData(e.target);
      btn.disabled = true;
      try {
        const res = await window.SiteAPI.login({
          identifier: String(fd.get("identifier") || "").trim(),
          password: String(fd.get("password") || "")
        });
        window.showSnackbar?.(`Xin chào, ${res.user.displayName}!`);
        window.closeAuthDialog();
        e.target.reset();
      } catch (err) {
        showErr(err.message);
      } finally {
        btn.disabled = false;
      }
    });

    dialog.querySelector("#auth-register-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      showErr("");
      const btn = e.target.querySelector('button[type="submit"]');
      const fd = new FormData(e.target);
      btn.disabled = true;
      try {
        const res = await window.SiteAPI.register({
          displayName: String(fd.get("displayName") || "").trim(),
          username: String(fd.get("username") || "").trim(),
          email: String(fd.get("email") || "").trim(),
          password: String(fd.get("password") || "")
        });
        window.showSnackbar?.(
          res.isFirstAdmin
            ? "Đã tạo tài khoản Admin đầu tiên! Bạn có thể vào /__noobie-admin."
            : `Đăng ký thành công! Xin chào, ${res.user.displayName}.`,
          { duration: 4200 }
        );
        window.closeAuthDialog();
        e.target.reset();
      } catch (err) {
        showErr(err.message);
      } finally {
        btn.disabled = false;
      }
    });

    return dialog;
  }

  window.openAuthDialog = (tab = "login") => {
    window.closeSheets();
    const dialog = ensureAuthDialog();
    const errEl = dialog.querySelector("#auth-error");
    if (errEl) errEl.hidden = true;
    dialog.querySelectorAll("#auth-tabs .m3-tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    dialog.querySelectorAll("[data-tab-panel]").forEach((p) => p.classList.toggle("active", p.dataset.tabPanel === tab));
    ensureBackdrop().classList.add("open");
    dialog.classList.add("open");
    dialog.setAttribute("aria-hidden", "false");
  };

  window.closeAuthDialog = () => {
    const dialog = document.getElementById("m3-auth-dialog");
    if (dialog) {
      dialog.classList.remove("open");
      dialog.setAttribute("aria-hidden", "true");
    }
    if (!document.querySelector(".m3-side-sheet.open, .m3-bottom-sheet.open")) {
      ensureBackdrop().classList.remove("open");
    }
  };

  // 6. Backend Settings Side Sheet
  function ensureSettingsSheet() {
    if (document.getElementById("m3-settings-sheet")) return;
    const sheet = document.createElement("aside");
    sheet.id = "m3-settings-sheet";
    sheet.className = "m3-side-sheet";
    sheet.setAttribute("aria-hidden", "true");
    sheet.innerHTML = `
      <div class="m3-sheet-header">
        <h2>Backend &amp; Tài khoản</h2>
        <button type="button" class="icon-btn" data-close-sheet aria-label="Đóng">
          <span class="material-symbols-outlined">close</span>
        </button>
      </div>
      <div class="m3-sheet-body">
        <div class="card card-filled" id="sheet-user-card" style="padding:14px"></div>

        <hr class="m3-divider" style="margin:4px 0">

        <div>
          <p style="font-weight:600;margin-bottom:6px">Backend API</p>
          <p class="meta" style="margin-bottom:14px">Website chạy được mà không cần backend (dữ liệu cục bộ). Cấu hình backend nếu muốn bật đồng bộ dữ liệu, auth và quản trị trên server.</p>
          <div class="m3-field">
            <span class="m3-field-label">Backend Base URL</span>
            <input type="url" class="input" id="backend-url-input" placeholder="https://your-worker.workers.dev">
            <button type="button" class="m3-field-clear" data-clear-target="backend-url-input" aria-label="Xóa">
              <span class="material-symbols-outlined icon-sm">cancel</span>
            </button>
          </div>
          <div class="m3-row" style="margin-top:12px">
            <button type="button" class="btn btn-primary" id="save-backend-btn">Lưu &amp; tải lại</button>
            <button type="button" class="btn btn-tonal" id="test-backend-btn">Kiểm tra</button>
          </div>
          <p class="meta" id="backend-status-text" style="margin-top:8px"></p>
        </div>

        <hr class="m3-divider" style="margin:4px 0">

        <a href="/__noobie-admin/" class="btn btn-outline" data-close-sheet>
          <span class="material-symbols-outlined icon-sm">admin_panel_settings</span>
          Mở /__noobie-admin
        </a>
      </div>
    `;
    document.body.appendChild(sheet);

    const esc = (v) => window.SiteUtils?.escapeHtml(v) ?? String(v ?? "");

    const syncUi = () => {
      const urlInput = sheet.querySelector("#backend-url-input");
      if (urlInput && window.SiteAPI) urlInput.value = window.SiteAPI.getBackendBaseUrl();
      const userCard = sheet.querySelector("#sheet-user-card");
      const user = window.SiteAPI?.getCurrentUser?.();
      if (userCard) {
        if (user) {
          userCard.innerHTML = `
            <div style="display:flex;align-items:center;gap:12px">
              <span class="m3-avatar">${esc((user.displayName || user.username || "?").charAt(0).toUpperCase())}</span>
              <div style="flex:1;min-width:0">
                <div style="font-weight:600">${esc(user.displayName)} ${user.role === "admin" ? '<span class="m3-badge">Admin</span>' : ""}</div>
                <div class="meta">@${esc(user.username)}</div>
              </div>
            </div>
            <div class="m3-row" style="margin-top:10px">
              ${user.role === "admin" ? '<a href="/__noobie-admin/" class="btn btn-tonal" data-close-sheet><span class="material-symbols-outlined icon-sm">dashboard</span>Quản trị</a>' : ""}
              <button type="button" class="btn btn-text" id="sheet-logout-btn"><span class="material-symbols-outlined icon-sm">logout</span>Đăng xuất</button>
            </div>`;
          userCard.querySelector("#sheet-logout-btn")?.addEventListener("click", async () => {
            await window.SiteAPI.logout();
            window.showSnackbar?.("Đã đăng xuất");
          });
        } else {
          userCard.innerHTML = `
            <p class="meta" style="margin-bottom:10px">Đăng nhập để thả reaction và bình luận bài viết.</p>
            <div class="m3-row">
              <button type="button" class="btn btn-primary" data-open-auth="login"><span class="material-symbols-outlined icon-sm">login</span>Đăng nhập</button>
              <button type="button" class="btn btn-outline" data-open-auth="register">Đăng ký</button>
            </div>`;
        }
      }
    };

    sheet.addEventListener("click", async (e) => {
      if (e.target.closest("#save-backend-btn") && window.SiteAPI) {
        const val = sheet.querySelector("#backend-url-input").value;
        window.SiteAPI.setBackendBaseUrl(val);
        window.showSnackbar?.("Đã lưu URL backend, đang tải lại...");
        window.closeSheets();
        await window.reloadSiteConfig?.();
        await window.SiteAPI.refreshMe();
        window.spaRefresh?.();
        return;
      }

      if (e.target.closest("#test-backend-btn") && window.SiteAPI) {
        const statusEl = sheet.querySelector("#backend-status-text");
        const val = sheet.querySelector("#backend-url-input").value;
        window.SiteAPI.setBackendBaseUrl(val);
        statusEl.textContent = "Đang kiểm tra /api/health...";
        try {
          const result = await window.SiteAPI.checkBackendHealth();
          statusEl.textContent = `Kết nối OK (${result.latency}ms) — ${result.url}`;
          window.showSnackbar?.(`Backend sẵn sàng (${result.latency}ms)`);
        } catch (err) {
          statusEl.textContent = `Không kết nối được backend: ${err.message}`;
          window.showSnackbar?.("Backend không phản hồi");
        }
      }
    });

    document.addEventListener("site-auth-changed", syncUi);
    document.addEventListener("site-config-loaded", syncUi);
    syncUi();
  }

  // 7. Global M3 FAB Menu
  function ensureFabMenu() {
    if (document.getElementById("m3-global-fab-menu")) return;
    const menu = document.createElement("div");
    menu.id = "m3-global-fab-menu";
    menu.className = "m3-fab-menu";
    menu.innerHTML = `
      <div class="m3-fab-menu-items" id="fab-menu-items"></div>
      <button type="button" class="m3-fab-menu-trigger" aria-label="Menu thao tác nhanh">
        <span class="material-symbols-outlined">more_horiz</span>
      </button>
    `;
    document.body.appendChild(menu);

    const renderItems = () => {
      const user = window.SiteAPI?.getCurrentUser?.();
      const box = menu.querySelector("#fab-menu-items");
      box.innerHTML = `
        ${user?.role === "admin" ? `<a href="/__noobie-admin/" class="m3-fab-menu-item"><span class="material-symbols-outlined icon-sm">admin_panel_settings</span>/__noobie-admin</a>` : ""}
        <button type="button" class="m3-fab-menu-item" ${user ? 'data-open-side-sheet="m3-settings-sheet"' : 'data-open-auth="login"'}>
          <span class="material-symbols-outlined icon-sm">${user ? "person" : "login"}</span>${user ? (user.displayName || "Tài khoản") : "Đăng nhập"}
        </button>
        <button type="button" class="m3-fab-menu-item" data-open-side-sheet="m3-settings-sheet">
          <span class="material-symbols-outlined icon-sm">dns</span>Cấu hình Backend
        </button>
        <button type="button" class="m3-fab-menu-item" id="fab-scroll-top-item">
          <span class="material-symbols-outlined icon-sm">arrow_upward</span>Lên đầu trang
        </button>
      `;
      box.querySelector("#fab-scroll-top-item")?.addEventListener("click", () => {
        menu.classList.remove("open");
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      box.querySelectorAll("a, button").forEach((el) => {
        el.addEventListener("click", () => menu.classList.remove("open"));
      });
    };

    menu.querySelector(".m3-fab-menu-trigger").addEventListener("click", () => {
      menu.classList.toggle("open");
    });

    document.addEventListener("site-auth-changed", renderItems);
    renderItems();
  }

  // 8. Delegated interactions
  document.addEventListener("click", (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;

    const authBtn = target.closest("[data-open-auth]");
    if (authBtn) {
      window.openAuthDialog(authBtn.dataset.openAuth || "login");
      return;
    }

    const sideBtn = target.closest("[data-open-side-sheet]");
    if (sideBtn) {
      window.openSideSheet(sideBtn.dataset.openSideSheet);
      return;
    }

    const bottomBtn = target.closest("[data-open-bottom-sheet]");
    if (bottomBtn) {
      window.openBottomSheet(bottomBtn.dataset.openBottomSheet);
      return;
    }

    if (target.closest("[data-close-sheet]")) {
      window.closeSheets();
      return;
    }

    const clearBtn = target.closest("[data-clear-target]");
    if (clearBtn) {
      const input = document.getElementById(clearBtn.dataset.clearTarget);
      if (input) {
        input.value = "";
        input.focus();
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
      return;
    }

    const segBtn = target.closest("[data-m3-group] .m3-btn-seg");
    if (segBtn) {
      segBtn.closest("[data-m3-group]").querySelectorAll(".m3-btn-seg").forEach((el) => {
        el.classList.toggle("active", el === segBtn);
      });
      return;
    }

    const tabBtn = target.closest("[data-m3-tabs] .m3-tab");
    if (tabBtn) {
      const tabsEl = tabBtn.closest("[data-m3-tabs]");
      const container = tabsEl.closest(".m3-dialog") || tabsEl.parentElement;
      const tabKey = tabBtn.dataset.tab;
      tabsEl.querySelectorAll(".m3-tab").forEach((el) => el.classList.toggle("active", el === tabBtn));
      container?.querySelectorAll("[data-tab-panel]").forEach((panel) => {
        panel.classList.toggle("active", panel.dataset.tabPanel === tabKey);
      });
      return;
    }

    const navBarItem = target.closest(".m3-nav-bar .m3-nav-bar-item");
    if (navBarItem) {
      navBarItem.closest(".m3-nav-bar").querySelectorAll(".m3-nav-bar-item").forEach((el) => {
        el.classList.toggle("active", el === navBarItem);
      });
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      window.closeSheets();
      window.closeAuthDialog();
    }
  });

  function initScrollAndComponents() {
    ensureTopBar();
    ensureSettingsSheet();
    ensureFabMenu();

    const updateScrollState = () => {
      document.querySelector(".navbar")?.classList.toggle("scrolled", window.scrollY > 12);
    };

    window.addEventListener("scroll", updateScrollState, { passive: true });
    document.addEventListener("spa-navigated", updateScrollState);
    updateScrollState();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initScrollAndComponents, { once: true });
  } else {
    initScrollAndComponents();
  }
})();
