(() => {
  const U = window.SiteUtils;
  const root = document.getElementById("admin-root");

  const NAV_ITEMS = [
    { id: "dashboard", icon: "dashboard", label: "Tổng quan" },
    { id: "posts", icon: "article", label: "Bài viết" },
    { id: "projects", icon: "folder_open", label: "Dự án" },
    { id: "pages", icon: "description", label: "Custom Page" },
    { id: "comments", icon: "chat_bubble", label: "Bình luận" },
    { id: "messages", icon: "mail", label: "Tin nhắn" },
    { id: "users", icon: "group", label: "Thành viên" },
    { id: "settings", icon: "settings", label: "Cài đặt" }
  ];

  const state = {
    tab: "dashboard",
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

  /* ---------- Gate Screens ---------- */
  function renderBackendError(err) {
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

  function renderAuthGate() {
    const isSetup = !state.hasUsers;
    const wrongRole = state.user && state.user.role !== "admin";

    root.innerHTML = `
      <div class="adm-gate">
        <div class="adm-gate-card">
          <div style="display:flex;align-items:center;gap:10px">
            <span class="material-symbols-outlined" style="font-size:32px;color:var(--primary)">admin_panel_settings</span>
            <div>
              <h1 style="font-size:1.3rem">/__noobie-admin</h1>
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
                  <input type="text" class="input" name="displayName" required placeholder="Abc's Noob">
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
          renderShell();
          loadTab(state.tab);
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

  /* ---------- Main Admin Shell ---------- */
  function renderShell() {
    const unread = state.stats?.unreadMessages || 0;
    const navButtons = (mobile = false) => NAV_ITEMS.map((item) => `
      <button type="button" class="${mobile ? "" : "adm-nav-btn"}${state.tab === item.id ? " active" : ""}" data-admin-tab="${item.id}">
        <span class="material-symbols-outlined${mobile ? " icon-sm" : ""}" aria-hidden="true">${item.icon}</span>
        <span>${item.label}</span>
        ${!mobile && item.id === "messages" && unread > 0 ? `<span class="m3-badge">${unread}</span>` : ""}
      </button>`).join("");

    const activeMeta = NAV_ITEMS.find((i) => i.id === state.tab) || NAV_ITEMS[0];
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";

    root.innerHTML = `
      <div class="adm-shell">
        <aside class="adm-sidebar">
          <div class="adm-brand">
            <span class="material-symbols-outlined" style="color:var(--primary)">admin_panel_settings</span>
            <span>Noobie Admin</span>
            <code>v1</code>
          </div>
          <nav class="adm-nav">${navButtons(false)}</nav>
          <hr class="m3-divider" style="margin:8px 0">
          <a href="/" class="adm-nav-btn"><span class="material-symbols-outlined">open_in_new</span>Xem website</a>
          <button type="button" class="adm-nav-btn" id="adm-logout-btn"><span class="material-symbols-outlined">logout</span>Đăng xuất</button>
        </aside>

        <div class="adm-main">
          <header class="adm-topbar">
            <div class="adm-topbar-left">
              <h1 id="adm-title">${activeMeta.label}</h1>
            </div>
            <div class="adm-topbar-right">
              <span class="adm-pill">@${U.escapeHtml(state.user?.username || "admin")}</span>
              <button type="button" class="icon-btn" id="adm-theme-btn" aria-label="Đổi giao diện">
                <span class="material-symbols-outlined">${isDark ? "light_mode" : "dark_mode"}</span>
              </button>
            </div>
          </header>
          <main class="adm-content" id="adm-content"></main>
        </div>
      </div>
      <nav class="adm-mobile-nav">${navButtons(true)}</nav>
    `;

    root.querySelectorAll("[data-admin-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tab = btn.dataset.adminTab;
        renderShell();
        loadTab(state.tab);
      });
    });

    root.querySelector("#adm-theme-btn").addEventListener("click", () => {
      const dark = document.documentElement.getAttribute("data-theme") === "dark";
      if (dark) {
        document.documentElement.removeAttribute("data-theme");
        localStorage.setItem("theme", "light");
      } else {
        document.documentElement.setAttribute("data-theme", "dark");
        localStorage.setItem("theme", "dark");
      }
      renderShell();
      loadTab(state.tab);
    });

    root.querySelector("#adm-logout-btn").addEventListener("click", async () => {
      await window.SiteAPI.logout();
      state.user = null;
      renderAuthGate();
    });
  }

  /* ---------- Modal Helper ---------- */
  function openModal({ title, bodyHtml, onSubmit, submitLabel = "Lưu", wide = true }) {
    const backdrop = document.createElement("div");
    backdrop.className = "adm-modal-backdrop";
    backdrop.innerHTML = `
      <form class="adm-modal" style="${wide ? "" : "width:min(520px,100%)"}">
        <div class="adm-modal-head">
          <h2>${U.escapeHtml(title)}</h2>
          <button type="button" class="icon-btn" data-cancel-modal aria-label="Đóng"><span class="material-symbols-outlined">close</span></button>
        </div>
        <div class="adm-modal-body">${bodyHtml}</div>
        <div class="adm-modal-foot">
          <button type="button" class="btn btn-text" data-cancel-modal>Hủy</button>
          <button type="submit" class="btn btn-primary">${U.escapeHtml(submitLabel)}</button>
        </div>
      </form>`;
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    backdrop.querySelectorAll("[data-cancel-modal]").forEach((b) => b.addEventListener("click", close));
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) close(); });

    const form = backdrop.querySelector("form");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        await onSubmit(form);
        close();
      } catch (err) {
        window.showSnackbar?.(err.message);
      } finally {
        btn.disabled = false;
      }
    });
    return backdrop;
  }

  const switchHtml = (name, label, checked) => `
    <label class="m3-switch">
      <input type="checkbox" name="${name}"${checked ? " checked" : ""}>
      <span class="m3-switch-track"></span>
      <span>${label}</span>
    </label>`;

  /* ---------- Tab Loaders ---------- */
  async function loadTab(tab) {
    const box = document.getElementById("adm-content");
    if (!box) return;
    box.innerHTML = window.m3SpinnerHtml("Đang tải dữ liệu...", 56);
    try {
      if (tab === "dashboard") return await renderDashboard(box);
      if (tab === "posts") return await renderPosts(box);
      if (tab === "projects") return await renderProjects(box);
      if (tab === "pages") return await renderPages(box);
      if (tab === "comments") return await renderComments(box);
      if (tab === "messages") return await renderMessages(box);
      if (tab === "users") return await renderUsers(box);
      if (tab === "settings") return await renderSettings(box);
    } catch (err) {
      box.innerHTML = U.stateHtml("error", `Lỗi tải dữ liệu: ${err.message}`);
    }
  }

  async function renderDashboard(box) {
    const stats = await window.SiteAPI.adminRequest("/stats");
    state.stats = stats;
    const cards = [
      { icon: "article", label: "Bài viết", val: stats.posts, sub: stats.draftPosts ? `${stats.draftPosts} nháp` : "Đã xuất bản" },
      { icon: "folder_open", label: "Dự án", val: stats.projects },
      { icon: "description", label: "Custom Page", val: stats.pages },
      { icon: "chat_bubble", label: "Bình luận", val: stats.comments },
      { icon: "favorite", label: "Reactions", val: stats.reactions },
      { icon: "group", label: "Thành viên", val: stats.users },
      { icon: "mail", label: "Tin nhắn", val: stats.messages, sub: stats.unreadMessages ? `${stats.unreadMessages} chưa đọc` : "Đã đọc hết" }
    ];
    box.innerHTML = `
      <div class="adm-stats-grid">
        ${cards.map((c) => `
          <div class="adm-stat-card">
            <span class="material-symbols-outlined">${c.icon}</span>
            <div class="adm-stat-value">${c.val}</div>
            <div class="meta">${c.label}${c.sub ? ` · ${c.sub}` : ""}</div>
          </div>`).join("")}
      </div>
      <div class="card card-filled">
        <h2 style="font-size:1.1rem">Thao tác nhanh</h2>
        <div class="m3-row">
          <button type="button" class="btn btn-primary" data-quick="posts"><span class="material-symbols-outlined icon-sm">edit_square</span>Viết bài mới</button>
          <button type="button" class="btn btn-tonal" data-quick="pages"><span class="material-symbols-outlined icon-sm">create</span>Tạo Custom Page</button>
          <button type="button" class="btn btn-outline" data-quick="projects"><span class="material-symbols-outlined icon-sm">folder_open</span>Thêm dự án</button>
          <button type="button" class="btn btn-outline" data-quick="messages"><span class="material-symbols-outlined icon-sm">inbox</span>Xem hộp thư</button>
        </div>
      </div>`;
    box.querySelectorAll("[data-quick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tab = btn.dataset.quick;
        renderShell();
        loadTab(state.tab);
      });
    });
  }

  async function renderPosts(box) {
    const posts = await window.SiteAPI.adminRequest("/posts");
    box.innerHTML = `
      <div class="adm-panel-head">
        <p class="meta">${posts.length} bài viết</p>
        <button type="button" class="btn btn-primary" id="add-post-btn"><span class="material-symbols-outlined icon-sm">create</span>Bài viết mới</button>
      </div>
      <div class="adm-table-wrap">
        <table class="adm-table">
          <thead><tr><th>Tiêu đề</th><th>Slug</th><th>Ngày</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>
            ${posts.map((p) => `
              <tr>
                <td><strong>${U.escapeHtml(p.title)}</strong>${p.pinned ? ' <span class="adm-pill warn">Ghim</span>' : ""}</td>
                <td><code>${U.escapeHtml(p.slug)}</code></td>
                <td>${U.escapeHtml(p.date)}</td>
                <td>${p.draft ? '<span class="adm-pill muted">Nháp</span>' : '<span class="adm-pill">Công khai</span>'}</td>
                <td class="adm-actions">
                  <a href="/post.html?slug=${encodeURIComponent(p.slug)}" target="_blank" class="icon-btn" title="Xem"><span class="material-symbols-outlined icon-sm">open_in_new</span></a>
                  <button type="button" class="icon-btn" data-edit-post="${p.id}" title="Sửa"><span class="material-symbols-outlined icon-sm">edit</span></button>
                  <button type="button" class="icon-btn" data-del-post="${p.id}" title="Xóa"><span class="material-symbols-outlined icon-sm">delete</span></button>
                </td>
              </tr>`).join("") || '<tr><td colspan="5" class="meta">Chưa có bài viết.</td></tr>'}
          </tbody>
        </table>
      </div>`;

    const openEditor = (post = null) => {
      const m = openModal({
        title: post ? "Chỉnh sửa bài viết" : "Tạo bài viết mới",
        bodyHtml: `
          <div class="adm-form-grid">
            <div class="m3-field"><span class="m3-field-label">Tiêu đề *</span><input class="input" name="title" required value="${U.escapeHtml(post?.title || "")}"></div>
            <div class="m3-field"><span class="m3-field-label">Slug (tự tạo nếu trống)</span><input class="input" name="slug" value="${U.escapeHtml(post?.slug || "")}"></div>
            <div class="m3-field"><span class="m3-field-label">Ngày đăng</span><input type="date" class="input" name="date" value="${U.escapeHtml(post?.date || new Date().toISOString().slice(0, 10))}"></div>
            <div class="m3-field"><span class="m3-field-label">Tags (phân cách dấu phẩy)</span><input class="input" name="tags" value="${U.escapeHtml((post?.tags || []).join(", "))}"></div>
          </div>
          <div class="adm-form-grid">
            <div class="m3-field"><span class="m3-field-label">Ảnh bìa (URL)</span><input class="input" name="cover" value="${U.escapeHtml(post?.cover || "")}"></div>
            <div class="m3-field"><span class="m3-field-label">Thời gian đọc</span><input class="input" name="readTime" value="${U.escapeHtml(post?.readTime || "")}" placeholder="3 phút đọc"></div>
          </div>
          <div class="m3-field"><span class="m3-field-label">Mô tả ngắn (excerpt)</span><input class="input" name="excerpt" value="${U.escapeHtml(post?.excerpt || "")}"></div>
          <div>
            <div class="m3-tabs" data-m3-tabs>
              <button type="button" class="m3-tab active" data-tab="write">Markdown</button>
              <button type="button" class="m3-tab" data-tab="preview" id="post-preview-tab">Xem trước</button>
            </div>
            <div class="m3-tab-panel active" data-tab-panel="write">
              <textarea class="textarea" name="content" rows="10" placeholder="## Tiêu đề...">${U.escapeHtml(post?.content || "")}</textarea>
            </div>
            <div class="m3-tab-panel" data-tab-panel="preview">
              <div class="adm-preview-box article-body" id="post-preview-box"></div>
            </div>
          </div>
          <div class="adm-switch-row">
            ${switchHtml("pinned", "Ghim bài viết", post?.pinned)}
            ${switchHtml("draft", "Lưu nháp", post?.draft)}
          </div>`,
        onSubmit: async (form) => {
          const fd = new FormData(form);
          const payload = {
            title: String(fd.get("title") || "").trim(),
            slug: String(fd.get("slug") || "").trim(),
            date: String(fd.get("date") || "").trim(),
            tags: String(fd.get("tags") || ""),
            cover: String(fd.get("cover") || "").trim(),
            readTime: String(fd.get("readTime") || "").trim(),
            excerpt: String(fd.get("excerpt") || "").trim(),
            content: String(fd.get("content") || ""),
            pinned: form.querySelector('[name="pinned"]').checked,
            draft: form.querySelector('[name="draft"]').checked
          };
          if (post) await window.SiteAPI.adminRequest(`/posts/${post.id}`, { method: "PUT", body: payload });
          else await window.SiteAPI.adminRequest("/posts", { method: "POST", body: payload });
          window.showSnackbar?.("Đã lưu bài viết");
          await renderPosts(box);
        }
      });
      m.querySelector("#post-preview-tab")?.addEventListener("click", () => {
        const md = m.querySelector('[name="content"]').value;
        m.querySelector("#post-preview-box").innerHTML = U.renderMarkdown(md).html;
      });
    };

    box.querySelector("#add-post-btn").addEventListener("click", () => openEditor(null));
    box.querySelectorAll("[data-edit-post]").forEach((b) => {
      b.addEventListener("click", () => openEditor(posts.find((p) => p.id === Number(b.dataset.editPost))));
    });
    box.querySelectorAll("[data-del-post]").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!confirm("Xóa bài viết này? (Bình luận và reaction liên quan cũng sẽ bị xóa)")) return;
        await window.SiteAPI.adminRequest(`/posts/${b.dataset.delPost}`, { method: "DELETE" });
        window.showSnackbar?.("Đã xóa bài viết");
        renderPosts(box);
      });
    });
  }

  async function renderProjects(box) {
    const list = await window.SiteAPI.adminRequest("/projects");
    box.innerHTML = `
      <div class="adm-panel-head">
        <p class="meta">${list.length} dự án</p>
        <button type="button" class="btn btn-primary" id="add-proj-btn"><span class="material-symbols-outlined icon-sm">create</span>Thêm dự án</button>
      </div>
      <div class="adm-table-wrap">
        <table class="adm-table">
          <thead><tr><th>Tên dự án</th><th>Tags</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>
            ${list.map((p) => `
              <tr>
                <td><strong>${U.escapeHtml(p.title)}</strong>${p.featured ? ' <span class="adm-pill warn">Nổi bật</span>' : ""}</td>
                <td>${(p.tags || []).map((t) => `<span class="adm-pill muted">${U.escapeHtml(t)}</span>`).join(" ")}</td>
                <td>${p.draft ? '<span class="adm-pill muted">Nháp</span>' : '<span class="adm-pill">Hiện</span>'}</td>
                <td class="adm-actions">
                  <button type="button" class="icon-btn" data-edit-proj="${p.id}"><span class="material-symbols-outlined icon-sm">edit</span></button>
                  <button type="button" class="icon-btn" data-del-proj="${p.id}"><span class="material-symbols-outlined icon-sm">delete</span></button>
                </td>
              </tr>`).join("") || '<tr><td colspan="4" class="meta">Chưa có dự án.</td></tr>'}
          </tbody>
        </table>
      </div>`;

    const openEditor = (pr = null) => openModal({
      title: pr ? "Sửa dự án" : "Thêm dự án",
      bodyHtml: `
        <div class="adm-form-grid">
          <div class="m3-field"><span class="m3-field-label">Tên dự án *</span><input class="input" name="title" required value="${U.escapeHtml(pr?.title || "")}"></div>
          <div class="m3-field"><span class="m3-field-label">Thứ tự</span><input type="number" class="input" name="sortOrder" value="${U.escapeHtml(pr?.sortOrder ?? 0)}"></div>
        </div>
        <div class="m3-field"><span class="m3-field-label">Mô tả</span><textarea class="textarea" name="description" rows="3">${U.escapeHtml(pr?.description || "")}</textarea></div>
        <div class="adm-form-grid">
          <div class="m3-field"><span class="m3-field-label">Demo URL</span><input class="input" name="demoUrl" value="${U.escapeHtml(pr?.demoUrl || "")}"></div>
          <div class="m3-field"><span class="m3-field-label">GitHub URL</span><input class="input" name="githubUrl" value="${U.escapeHtml(pr?.githubUrl || "")}"></div>
          <div class="m3-field"><span class="m3-field-label">Ảnh (URL)</span><input class="input" name="image" value="${U.escapeHtml(pr?.image || "")}"></div>
          <div class="m3-field"><span class="m3-field-label">Tags</span><input class="input" name="tags" value="${U.escapeHtml((pr?.tags || []).join(", "))}"></div>
        </div>
        <div class="adm-switch-row">
          ${switchHtml("featured", "Nổi bật trên trang chủ", pr ? pr.featured : true)}
          ${switchHtml("draft", "Ẩn (nháp)", pr?.draft)}
        </div>`,
      onSubmit: async (form) => {
        const fd = new FormData(form);
        const payload = {
          title: String(fd.get("title") || "").trim(),
          sortOrder: Number(fd.get("sortOrder") || 0),
          description: String(fd.get("description") || "").trim(),
          demoUrl: String(fd.get("demoUrl") || "").trim(),
          githubUrl: String(fd.get("githubUrl") || "").trim(),
          image: String(fd.get("image") || "").trim(),
          tags: String(fd.get("tags") || ""),
          featured: form.querySelector('[name="featured"]').checked,
          draft: form.querySelector('[name="draft"]').checked
        };
        if (pr) await window.SiteAPI.adminRequest(`/projects/${pr.id}`, { method: "PUT", body: payload });
        else await window.SiteAPI.adminRequest("/projects", { method: "POST", body: payload });
        window.showSnackbar?.("Đã lưu dự án");
        await renderProjects(box);
      }
    });

    box.querySelector("#add-proj-btn").addEventListener("click", () => openEditor(null));
    box.querySelectorAll("[data-edit-proj]").forEach((b) => {
      b.addEventListener("click", () => openEditor(list.find((p) => p.id === Number(b.dataset.editProj))));
    });
    box.querySelectorAll("[data-del-proj]").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!confirm("Xóa dự án này?")) return;
        await window.SiteAPI.adminRequest(`/projects/${b.dataset.delProj}`, { method: "DELETE" });
        window.showSnackbar?.("Đã xóa dự án");
        renderProjects(box);
      });
    });
  }

  async function renderPages(box) {
    const list = await window.SiteAPI.adminRequest("/pages");
    box.innerHTML = `
      <div class="adm-panel-head">
        <p class="meta">${list.length} Custom Page (truy cập qua <code>/page.html?slug=&lt;slug&gt;</code> hoặc <code>/p/&lt;slug&gt;</code>)</p>
        <button type="button" class="btn btn-primary" id="add-page-btn"><span class="material-symbols-outlined icon-sm">create</span>Tạo Custom Page</button>
      </div>
      <div class="adm-table-wrap">
        <table class="adm-table">
          <thead><tr><th>Tiêu đề</th><th>Slug</th><th>Loại</th><th>Hiển thị</th><th>Thao tác</th></tr></thead>
          <tbody>
            ${list.map((p) => `
              <tr>
                <td><strong>${U.escapeHtml(p.title)}</strong></td>
                <td><code>${U.escapeHtml(p.slug)}</code></td>
                <td><span class="adm-pill muted">${p.type} · ${p.layout}</span></td>
                <td>${p.nav ? '<span class="adm-pill">Navbar</span> ' : ""}${p.footer ? '<span class="adm-pill">Footer</span> ' : ""}${p.draft ? '<span class="adm-pill muted">Nháp</span>' : ""}</td>
                <td class="adm-actions">
                  <a href="/page.html?slug=${encodeURIComponent(p.slug)}" target="_blank" class="icon-btn" title="Xem"><span class="material-symbols-outlined icon-sm">open_in_new</span></a>
                  <button type="button" class="icon-btn" data-edit-page="${p.id}"><span class="material-symbols-outlined icon-sm">edit</span></button>
                  <button type="button" class="icon-btn" data-del-page="${p.id}"><span class="material-symbols-outlined icon-sm">delete</span></button>
                </td>
              </tr>`).join("") || '<tr><td colspan="5" class="meta">Chưa có Custom Page.</td></tr>'}
          </tbody>
        </table>
      </div>`;

    const openEditor = (pg = null) => openModal({
      title: pg ? "Sửa Custom Page" : "Tạo Custom Page",
      bodyHtml: `
        <div class="adm-form-grid">
          <div class="m3-field"><span class="m3-field-label">Tiêu đề *</span><input class="input" name="title" required value="${U.escapeHtml(pg?.title || "")}"></div>
          <div class="m3-field"><span class="m3-field-label">Slug</span><input class="input" name="slug" value="${U.escapeHtml(pg?.slug || "")}" placeholder="vd: uses"></div>
          <div class="m3-field"><span class="m3-field-label">Icon (Material Symbols)</span><input class="input" name="icon" value="${U.escapeHtml(pg?.icon || "")}" placeholder="devices"></div>
          <div class="m3-field"><span class="m3-field-label">Loại nội dung</span>
            <select class="input" name="type">
              <option value="markdown"${pg?.type !== "html" ? " selected" : ""}>markdown (an toàn)</option>
              <option value="html"${pg?.type === "html" ? " selected" : ""}>html (nâng cao)</option>
            </select>
          </div>
          <div class="m3-field"><span class="m3-field-label">Layout</span>
            <select class="input" name="layout">
              <option value="article"${(pg?.layout || "article") === "article" ? " selected" : ""}>article</option>
              <option value="wide"${pg?.layout === "wide" ? " selected" : ""}>wide</option>
              <option value="blank"${pg?.layout === "blank" ? " selected" : ""}>blank</option>
            </select>
          </div>
          <div class="m3-field"><span class="m3-field-label">Nhãn Navbar</span><input class="input" name="navLabel" value="${U.escapeHtml(pg?.navLabel || "")}"></div>
          <div class="m3-field"><span class="m3-field-label">Vị trí Navbar</span><input type="number" class="input" name="navOrder" value="${U.escapeHtml(pg?.navOrder ?? "")}"></div>
          <div class="m3-field"><span class="m3-field-label">Mô tả SEO</span><input class="input" name="description" value="${U.escapeHtml(pg?.description || "")}"></div>
        </div>
        <div class="m3-field">
          <span class="m3-field-label">Nội dung</span>
          <textarea class="textarea" name="content" rows="10">${U.escapeHtml(pg?.content || "")}</textarea>
        </div>
        <div class="adm-switch-row">
          ${switchHtml("showTitle", "Hiện tiêu đề", pg ? pg.showTitle : true)}
          ${switchHtml("nav", "Hiện ở Navbar", pg?.nav)}
          ${switchHtml("footer", "Hiện ở Footer", pg?.footer)}
          ${switchHtml("noindex", "Chặn SEO (noindex)", pg?.noindex)}
          ${switchHtml("draft", "Nháp", pg?.draft)}
        </div>`,
      onSubmit: async (form) => {
        const fd = new FormData(form);
        const navOrderRaw = String(fd.get("navOrder") || "").trim();
        const payload = {
          title: String(fd.get("title") || "").trim(),
          slug: String(fd.get("slug") || "").trim(),
          icon: String(fd.get("icon") || "").trim(),
          type: String(fd.get("type") || "markdown"),
          layout: String(fd.get("layout") || "article"),
          navLabel: String(fd.get("navLabel") || "").trim(),
          navOrder: navOrderRaw === "" ? null : Number(navOrderRaw),
          description: String(fd.get("description") || "").trim(),
          content: String(fd.get("content") || ""),
          showTitle: form.querySelector('[name="showTitle"]').checked,
          nav: form.querySelector('[name="nav"]').checked,
          footer: form.querySelector('[name="footer"]').checked,
          noindex: form.querySelector('[name="noindex"]').checked,
          draft: form.querySelector('[name="draft"]').checked
        };
        if (pg) await window.SiteAPI.adminRequest(`/pages/${pg.id}`, { method: "PUT", body: payload });
        else await window.SiteAPI.adminRequest("/pages", { method: "POST", body: payload });
        window.showSnackbar?.("Đã lưu Custom Page");
        await renderPages(box);
      }
    });

    box.querySelector("#add-page-btn").addEventListener("click", () => openEditor(null));
    box.querySelectorAll("[data-edit-page]").forEach((b) => {
      b.addEventListener("click", () => openEditor(list.find((p) => p.id === Number(b.dataset.editPage))));
    });
    box.querySelectorAll("[data-del-page]").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!confirm("Xóa Custom Page này?")) return;
        await window.SiteAPI.adminRequest(`/pages/${b.dataset.delPage}`, { method: "DELETE" });
        window.showSnackbar?.("Đã xóa trang");
        renderPages(box);
      });
    });
  }

  async function renderComments(box) {
    const list = await window.SiteAPI.adminRequest("/comments");
    box.innerHTML = `
      <div class="adm-panel-head"><p class="meta">${list.length} bình luận</p></div>
      <div class="adm-table-wrap">
        <table class="adm-table">
          <thead><tr><th>Người gửi</th><th>Bài viết</th><th>Nội dung</th><th>Ngày</th><th></th></tr></thead>
          <tbody>
            ${list.map((c) => `
              <tr>
                <td><strong>${U.escapeHtml(c.displayName)}</strong><br><span class="meta">@${U.escapeHtml(c.username)}</span></td>
                <td><a href="/post.html?slug=${encodeURIComponent(c.postSlug)}" target="_blank">${U.escapeHtml(c.postTitle)}</a></td>
                <td>${U.escapeHtml(c.content)}</td>
                <td>${U.escapeHtml(U.formatDate(c.createdAt))}</td>
                <td><button type="button" class="icon-btn" data-del-c="${c.id}"><span class="material-symbols-outlined icon-sm">delete</span></button></td>
              </tr>`).join("") || '<tr><td colspan="5" class="meta">Chưa có bình luận nào.</td></tr>'}
          </tbody>
        </table>
      </div>`;
    box.querySelectorAll("[data-del-c]").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!confirm("Xóa bình luận này?")) return;
        await window.SiteAPI.adminRequest(`/comments/${b.dataset.delC}`, { method: "DELETE" });
        window.showSnackbar?.("Đã xóa bình luận");
        renderComments(box);
      });
    });
  }

  async function renderMessages(box) {
    const list = await window.SiteAPI.adminRequest("/messages");
    box.innerHTML = `
      <div class="adm-panel-head"><p class="meta">${list.length} tin nhắn liên hệ</p></div>
      <div class="adm-table-wrap">
        <table class="adm-table">
          <thead><tr><th>Người gửi</th><th>Nội dung</th><th>Ngày</th><th>Trạng thái</th><th></th></tr></thead>
          <tbody>
            ${list.map((m) => `
              <tr>
                <td><strong>${U.escapeHtml(m.name)}</strong><br><a href="mailto:${U.escapeHtml(m.email)}" class="meta">${U.escapeHtml(m.email)}</a></td>
                <td style="white-space:pre-wrap;max-width:360px">${U.escapeHtml(m.message)}</td>
                <td>${U.escapeHtml(U.formatDate(m.createdAt))}</td>
                <td>${m.isRead ? '<span class="adm-pill muted">Đã đọc</span>' : '<span class="adm-pill warn">Mới</span>'}</td>
                <td class="adm-actions">
                  <button type="button" class="icon-btn" data-toggle-m="${m.id}" data-read="${m.isRead ? 1 : 0}" title="${m.isRead ? "Đánh dấu chưa đọc" : "Đánh dấu đã đọc"}"><span class="material-symbols-outlined icon-sm">${m.isRead ? "mark_email_unread" : "mark_email_read"}</span></button>
                  <button type="button" class="icon-btn" data-del-m="${m.id}"><span class="material-symbols-outlined icon-sm">delete</span></button>
                </td>
              </tr>`).join("") || '<tr><td colspan="5" class="meta">Chưa có tin nhắn liên hệ.</td></tr>'}
          </tbody>
        </table>
      </div>`;
    box.querySelectorAll("[data-toggle-m]").forEach((b) => {
      b.addEventListener("click", async () => {
        const next = b.dataset.read !== "1";
        await window.SiteAPI.adminRequest(`/messages/${b.dataset.toggleM}`, { method: "PATCH", body: { isRead: next } });
        renderMessages(box);
      });
    });
    box.querySelectorAll("[data-del-m]").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!confirm("Xóa tin nhắn này?")) return;
        await window.SiteAPI.adminRequest(`/messages/${b.dataset.delM}`, { method: "DELETE" });
        window.showSnackbar?.("Đã xóa tin nhắn");
        renderMessages(box);
      });
    });
  }

  async function renderUsers(box) {
    const list = await window.SiteAPI.adminRequest("/users");
    box.innerHTML = `
      <div class="adm-panel-head"><p class="meta">${list.length} thành viên</p></div>
      <div class="adm-table-wrap">
        <table class="adm-table">
          <thead><tr><th>Thành viên</th><th>Email</th><th>Vai trò</th><th>Tham gia</th><th></th></tr></thead>
          <tbody>
            ${list.map((u) => `
              <tr>
                <td><strong>${U.escapeHtml(u.displayName)}</strong><br><span class="meta">@${U.escapeHtml(u.username)}</span></td>
                <td>${U.escapeHtml(u.email)}</td>
                <td><span class="adm-pill${u.role === "admin" ? "" : " muted"}">${u.role}</span></td>
                <td>${U.escapeHtml(U.formatDate(u.createdAt))}</td>
                <td class="adm-actions">
                  ${u.id !== state.user.id ? `
                    <button type="button" class="btn btn-text" data-role-u="${u.id}" data-next="${u.role === "admin" ? "user" : "admin"}">${u.role === "admin" ? "Hạ xuống user" : "Cấp admin"}</button>
                    <button type="button" class="icon-btn" data-del-u="${u.id}"><span class="material-symbols-outlined icon-sm">delete</span></button>
                  ` : '<span class="meta">Bạn</span>'}
                </td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>`;
    box.querySelectorAll("[data-role-u]").forEach((b) => {
      b.addEventListener("click", async () => {
        await window.SiteAPI.adminRequest(`/users/${b.dataset.roleU}`, { method: "PATCH", body: { role: b.dataset.next } });
        window.showSnackbar?.("Đã cập nhật vai trò");
        renderUsers(box);
      });
    });
    box.querySelectorAll("[data-del-u]").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!confirm("Xóa thành viên này?")) return;
        await window.SiteAPI.adminRequest(`/users/${b.dataset.delU}`, { method: "DELETE" });
        window.showSnackbar?.("Đã xóa thành viên");
        renderUsers(box);
      });
    });
  }

  async function renderSettings(box) {
    const s = await window.SiteAPI.adminRequest("/settings");
    box.innerHTML = `
      <form id="settings-form" class="card form" style="max-width:680px">
        <h2 style="font-size:1.15rem">Cài đặt website (lưu trên D1)</h2>
        <div class="adm-form-grid">
          <div class="m3-field"><span class="m3-field-label">Tên website</span><input class="input" name="websiteName" value="${U.escapeHtml(s.websiteName || "")}"></div>
          <div class="m3-field"><span class="m3-field-label">Tagline</span><input class="input" name="tagline" value="${U.escapeHtml(s.tagline || "")}"></div>
          <div class="m3-field"><span class="m3-field-label">Tác giả</span><input class="input" name="author" value="${U.escapeHtml(s.author || "")}"></div>
          <div class="m3-field"><span class="m3-field-label">Email</span><input class="input" name="email" value="${U.escapeHtml(s.email || "")}"></div>
          <div class="m3-field"><span class="m3-field-label">Màu chủ đạo M3 (hex)</span><input class="input" name="accent" value="${U.escapeHtml(s.accent || "#cd7a7b")}"></div>
          <div class="m3-field"><span class="m3-field-label">GitHub username</span><input class="input" name="githubUsername" value="${U.escapeHtml(s.githubUsername || "")}"></div>
          <div class="m3-field"><span class="m3-field-label">X / Twitter username</span><input class="input" name="twitterUsername" value="${U.escapeHtml(s.twitterUsername || "")}"></div>
        </div>
        <div class="m3-field"><span class="m3-field-label">Mô tả</span><textarea class="textarea" name="description" rows="3">${U.escapeHtml(s.description || "")}</textarea></div>
        <div class="m3-row">
          <button type="submit" class="btn btn-primary"><span class="material-symbols-outlined icon-sm">save</span>Lưu cài đặt</button>
          <span class="meta">Backend: <code>${U.escapeHtml(window.SiteAPI.getBackendBaseUrl() || location.origin)}</code></span>
        </div>
      </form>
      <div class="card form" id="automigrate-card" style="max-width:680px;margin-top:16px">
        <h2 style="font-size:1.15rem">AutoMigrate: frontend → backend</h2>
        <p class="meta">Chuyển bài viết, dự án, Custom Page (kể cả file Markdown) và cài đặt từ <code>assets/context/</code> vào D1.
        Mặc định chỉ <strong>thêm phần còn thiếu</strong>, không ghi đè dữ liệu bạn đã sửa trong admin.</p>
        <p class="meta" id="automigrate-status">Đang kiểm tra trạng thái...</p>
        <div class="m3-row">
          <button type="button" class="btn btn-primary" id="automigrate-run"><span class="material-symbols-outlined icon-sm">cloud_upload</span>Chạy AutoMigrate</button>
          <button type="button" class="btn btn-outline" id="automigrate-overwrite"><span class="material-symbols-outlined icon-sm">sync</span>Ghi đè theo frontend</button>
          <button type="button" class="btn btn-outline" id="automigrate-reset"><span class="material-symbols-outlined icon-sm">restart_alt</span>Đặt lại cờ</button>
        </div>
      </div>`;
    bindAutoMigrate(box);
    box.querySelector("#settings-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const body = Object.fromEntries(fd.entries());
      await window.SiteAPI.adminRequest("/settings", { method: "PUT", body });
      window.showSnackbar?.("Đã lưu cài đặt website");
    });
  }

  /* ---------- AutoMigrate ---------- */
  function migrateSummaryText(sum) {
    if (!sum) return "";
    const part = (label, o) => `${label}: +${o.created} mới, ${o.updated} cập nhật, ${o.skipped} bỏ qua${o.invalid ? `, ${o.invalid} lỗi` : ""}`;
    return [part("Bài viết", sum.posts), part("Dự án", sum.projects), part("Trang", sum.pages), part("Cài đặt", sum.settings)].join(" · ");
  }

  async function refreshAutoMigrateStatus(box) {
    const el = box.querySelector("#automigrate-status");
    if (!el) return;
    try {
      const st = await window.SiteAPI.getAutoMigrateStatus();
      el.textContent = st.done
        ? `Đã migrate lúc ${new Date(st.at).toLocaleString("vi-VN")} bởi @${st.by}. ${migrateSummaryText(st.summary)}`
        : `Chưa migrate. Backend hiện có ${st.counts.posts} bài viết, ${st.counts.projects} dự án, ${st.counts.pages} trang.`;
    } catch (err) {
      el.textContent = `Không đọc được trạng thái: ${err.message}`;
    }
  }

  function bindAutoMigrate(box) {
    const run = async (overwrite) => {
      if (overwrite && !confirm("Ghi đè bài viết/dự án/trang/cài đặt trùng khóa bằng dữ liệu ở frontend? Thay đổi đã sửa trong admin sẽ bị mất.")) return;
      try {
        const r = await window.SiteAPI.autoMigrate({ overwrite });
        window.showSnackbar?.("AutoMigrate hoàn tất");
        const el = box.querySelector("#automigrate-status");
        if (el) el.textContent = `Hoàn tất. ${migrateSummaryText(r.summary)}`;
      } catch (err) {
        window.showSnackbar?.(`AutoMigrate lỗi: ${err.message}`);
      }
    };
    box.querySelector("#automigrate-run")?.addEventListener("click", () => run(false));
    box.querySelector("#automigrate-overwrite")?.addEventListener("click", () => run(true));
    box.querySelector("#automigrate-reset")?.addEventListener("click", async () => {
      await window.SiteAPI.resetAutoMigrate();
      window.showSnackbar?.("Đã đặt lại cờ AutoMigrate");
      refreshAutoMigrateStatus(box);
    });
    refreshAutoMigrateStatus(box);
  }

  // Tự động chạy một lần khi admin đăng nhập mà backend chưa từng migrate.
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

  /* ---------- Boot ---------- */
  async function boot() {
    window.showPageLoader?.("Đang khởi động /__noobie-admin...");
    await loadBaseConfig();
    try {
      const [cfg, user] = await Promise.all([
        window.SiteAPI.getRemoteConfig(),
        window.SiteAPI.refreshMe()
      ]);
      state.hasUsers = cfg?.hasUsers !== false;
      state.user = user;
      if (state.user?.role === "admin") {
        await runAutoMigrateOnBoot();
        state.stats = await window.SiteAPI.adminRequest("/stats").catch(() => null);
        renderShell();
        await loadTab(state.tab);
      } else {
        renderAuthGate();
      }
    } catch (err) {
      renderBackendError(err);
    } finally {
      window.hidePageLoader?.(true);
    }
  }

  boot();
})();
