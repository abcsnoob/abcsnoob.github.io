/**
 * admin-boot.js — phần khởi động dùng chung cho /noobie-admin:
 *  - nạp config cục bộ + config từ backend
 *  - màn hình lỗi "Backend chưa kết nối" (cho phép đổi URL backend)
 *  - màn hình đăng nhập / tạo admin đầu tiên
 *  - AutoMigrate tự động khi admin đăng nhập (chỉ chạy ở dashboard)
 * Dùng chung bởi admin.js (dashboard) và các trang soạn thảo post-new, post-edit, page-new, page-edit.
 */
(() => {
  const U = window.SiteUtils;
  if (window.NoobieAdmin) return;

  const state = {
    user: null,
    stats: null,
    hasUsers: true,
    siteConfig: {}
  };

  /* ---------- Config bootstrap ---------- */
  async function loadBaseConfig() {
    try {
      const savedTheme = localStorage.getItem("theme");
      if (savedTheme === "dark") document.documentElement.setAttribute("data-theme", "dark");

      const res = await fetch("/assets/context/config.jsonc", { cache: "no-store" });
      const text = await res.text();
      const cleaned = text
        .replace(/^\uFEFF/, "")
        .replace(/\\"|"(?:\\"|[^"])*"|(\/\/.*|\/\*[\s\S]*?\*\/)/g, (m, c) => (c ? "" : m))
        .replace(/\\"|"(?:\\"|[^"])*"|(,\s*(?=[}\]]))/g, (m, c) => (c ? "" : m));
      state.siteConfig = JSON.parse(cleaned);
      window.SITE_CONFIG = state.siteConfig;
    } catch {
      window.SITE_CONFIG = window.SITE_CONFIG || {};
    }
  }

  /* ---------- Màn hình lỗi backend ---------- */
  function renderBackendError(err) {
    const root = document.getElementById("admin-root");
    root.innerHTML = `
      <div class="adm-gate">
        <div class="adm-gate-card">
          <div style="display:flex;align-items:center;gap:10px">
            <span class="material-symbols-outlined" style="font-size:32px;color:var(--primary)">cloud_off</span>
            <h1>Backend chưa kết nối</h1>
          </div>
          <p class="meta">${U.escapeHtml(err?.message || "Không thể kết nối tới backend.")}</p>
          <div class="m3-field">
            <span class="m3-field-label">Backend Base URL</span>
            <input type="url" class="input" id="gate-backend-url" value="${U.escapeHtml(window.SiteAPI.getBackendBaseUrl())}" placeholder="https://your-worker.workers.dev">
          </div>
          <div class="m3-row">
            <button type="button" class="btn btn-primary" id="gate-save-url">Lưu &amp; kết nối lại</button>
            <a href="/" class="btn btn-outline">Về trang chủ</a>
          </div>
        </div>
      </div>`;
    root.querySelector("#gate-save-url").addEventListener("click", () => {
      window.SiteAPI.setBackendBaseUrl(root.querySelector("#gate-backend-url").value);
      boot();
    });
  }

  /* ---------- Màn hình đăng nhập / thiết lập admin đầu tiên ---------- */
  function renderAuthGate() {
    const root = document.getElementById("admin-root");
    const isSetup = !state.hasUsers;
    const wrongRole = state.user && state.user.role !== "admin";

    root.innerHTML = `
      <div class="adm-gate">
        <div class="adm-gate-card">
          <div style="display:flex;align-items:center;gap:10px">
            <span class="material-symbols-outlined" style="font-size:32px;color:var(--primary)">admin_panel_settings</span>
            <div>
              <h1 style="font-size:1.3rem">/noobie-admin</h1>
              <p class="meta">${isSetup ? "Thiết lập tài khoản Admin đầu tiên" : "Đăng nhập quản trị viên"}</p>
            </div>
          </div>

          ${wrongRole ? `
            <p class="m3-auth-error">Tài khoản <strong>@${U.escapeHtml(state.user.username)}</strong> không có quyền admin.</p>
            <div class="m3-row">
              <button type="button" class="btn btn-primary" id="gate-logout">Đăng xuất &amp; đổi tài khoản</button>
              <a href="/" class="btn btn-outline">Về trang chủ</a>
            </div>
          ` : `
            <p class="m3-auth-error" id="gate-error" hidden></p>
            <form id="gate-form" class="form">
              ${isSetup ? `
                <div class="m3-field">
                  <span class="m3-field-label">Tên hiển thị</span>
                  <input type="text" class="input" name="displayName" required placeholder="John Doe">
                </div>
                <div class="m3-field">
                  <span class="m3-field-label">Username</span>
                  <input type="text" class="input" name="username" required minlength="3" placeholder="admin">
                </div>
                <div class="m3-field">
                  <span class="m3-field-label">Email</span>
                  <input type="email" class="input" name="email" required placeholder="admin@example.com">
                </div>
              ` : `
                <div class="m3-field">
                  <span class="m3-field-label">Username hoặc Email</span>
                  <input type="text" class="input" name="identifier" required autocomplete="username">
                </div>
              `}
              <div class="m3-field">
                <span class="m3-field-label">Mật khẩu</span>
                <input type="password" class="input" name="password" required minlength="6" autocomplete="${isSetup ? "new-password" : "current-password"}">
              </div>
              <button type="submit" class="btn btn-primary" style="width:100%">
                <span class="material-symbols-outlined icon-sm">${isSetup ? "person" : "login"}</span>
                ${isSetup ? "Tạo Admin đầu tiên" : "Đăng nhập Admin"}
              </button>
            </form>
            <a href="/" class="btn btn-text" style="width:100%"><span class="material-symbols-outlined icon-sm">arrow_back</span>Về trang chủ</a>
          `}
        </div>
      </div>`;

    root.querySelector("#gate-logout")?.addEventListener("click", async () => {
      await window.SiteAPI.logout();
      state.user = null;
      renderAuthGate();
    });

    root.querySelector("#gate-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = root.querySelector("#gate-error");
      const btn = e.target.querySelector('button[type="submit"]');
      const fd = new FormData(e.target);
      errEl.hidden = true;
      btn.disabled = true;
      try {
        if (isSetup) {
          const res = await window.SiteAPI.register({
            displayName: String(fd.get("displayName") || "").trim(),
            username: String(fd.get("username") || "").trim(),
            email: String(fd.get("email") || "").trim(),
            password: String(fd.get("password") || "")
          });
          state.user = res.user;
          state.hasUsers = true;
        } else {
          const res = await window.SiteAPI.login({
            identifier: String(fd.get("identifier") || "").trim(),
            password: String(fd.get("password") || "")
          });
          state.user = res.user;
        }
        if (state.user?.role === "admin") {
          await continueAsAdmin();
        } else {
          renderAuthGate();
        }
      } catch (err) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      } finally {
        btn.disabled = false;
      }
    });
  }

  /* ---------- AutoMigrate (chỉ dashboard) ---------- */
  async function runAutoMigrateOnBoot() {
    if (state.siteConfig?.autoMigrate === false) return;
    try {
      const st = await window.SiteAPI.getAutoMigrateStatus();
      if (st.done) return;
      const r = await window.SiteAPI.autoMigrate({ overwrite: false });
      const c = r.summary;
      const created = c.posts.created + c.projects.created + c.pages.created;
      window.showSnackbar?.(`AutoMigrate: đã chuyển ${created} mục từ frontend lên backend`);
      state.stats = await window.SiteAPI.adminRequest("/stats").catch(() => state.stats);
    } catch (err) {
      console.warn("AutoMigrate thất bại:", err);
      window.showSnackbar?.(`AutoMigrate lỗi: ${err.message}`);
    }
  }

  let activeOnReady = null;

  async function continueAsAdmin({ skipAutoMigrate = false } = {}) {
    if (!skipAutoMigrate) await runAutoMigrateOnBoot();
    if (typeof activeOnReady === "function") await activeOnReady(state);
  }

  /* ---------- Boot ---------- */
  async function boot({ onReady, skipAutoMigrate = false } = {}) {
    activeOnReady = onReady;
    const root = document.getElementById("admin-root");
    if (root) root.innerHTML = "";
    window.showPageLoader?.("Đang khởi động /noobie-admin...");
    await loadBaseConfig();
    try {
      const [cfg, user] = await Promise.all([
        window.SiteAPI.getRemoteConfig(),
        window.SiteAPI.refreshMe()
      ]);
      state.hasUsers = cfg?.hasUsers !== false;
      state.user = user;
      if (state.user?.role === "admin") {
        await continueAsAdmin({ skipAutoMigrate });
      } else {
        renderAuthGate();
      }
    } catch (err) {
      renderBackendError(err);
    } finally {
      window.hidePageLoader?.(true);
    }
  }

  window.NoobieAdmin = { state, boot, renderAuthGate, renderBackendError };
})();
