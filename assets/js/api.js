(() => {
  if (window.SiteAPI) return;

  const BACKEND_URL_KEY = "site_backend_url";
  const AUTH_TOKEN_KEY = "site_auth_token";

  // Local-only storage keys (fallback khi không có backend)
  const LOCAL_USERS_KEY = "site_local_users";
  const LOCAL_USER_KEY = "site_local_user";
  const LOCAL_REACTIONS_PREFIX = "site_local_reactions_";
  const LOCAL_COMMENTS_PREFIX = "site_local_comments_";
  const LOCAL_CONTACTS_KEY = "site_local_contacts";

  let currentUser = null;
  let authReadyPromise = null;

  function getConfig() {
    return window.SITE_CONFIG || {};
  }

  function getBackendBaseUrl() {
    const saved = localStorage.getItem(BACKEND_URL_KEY);
    if (saved && saved.trim()) return saved.trim().replace(/\/+$/, "");
    const cfgUrl = getConfig().backend?.baseUrl ?? "";
    return typeof cfgUrl === "string" ? cfgUrl.trim().replace(/\/+$/, "") : "";
  }

  function hasBackend() {
    return Boolean(getBackendBaseUrl());
  }

  /* ---------- Local-only auth (fallback) ---------- */
  function simpleHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash & hash;
    }
    return String(hash);
  }

  function getLocalUsers() {
    try {
      const raw = localStorage.getItem(LOCAL_USERS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  }

  function saveLocalUsers(users) {
    try { localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users)); } catch {}
  }

  function getLocalUser() {
    try {
      const raw = localStorage.getItem(LOCAL_USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  function setLocalUser(user) {
    if (user) localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(LOCAL_USER_KEY);
  }

  async function localRegister({ identifier, password, displayName, username, email }) {
    const users = getLocalUsers();
    if (users.some((u) => u.username === username || u.email === email)) {
      const err = new Error("Tên đăng nhập hoặc email đã tồn tại.");
      err.status = 409;
      throw err;
    }
    const id = Date.now();
    const role = users.length === 0 ? "admin" : "user";
    const user = { id, username, email, display_name: displayName || username, role, created_at: new Date().toISOString() };
    users.push(user);
    saveLocalUsers(users);
    const token = simpleHash(`${id}:${Date.now()}`);
    localStorage.setItem(AUTH_TOKEN_KEY, token);
    currentUser = user;
    setLocalUser(user);
    document.dispatchEvent(new CustomEvent("site-auth-changed", { detail: { user: currentUser } }));
    return { token, user, isFirstAdmin: role === "admin" };
  }

  async function localLogin({ identifier, password }) {
    const users = getLocalUsers();
    const user = users.find((u) => u.username === identifier || u.email === identifier);
    if (!user) {
      const err = new Error("Sai tên đăng nhập/email hoặc mật khẩu.");
      err.status = 401;
      throw err;
    }
    if (!password) {
      const err = new Error("Vui lòng nhập mật khẩu.");
      err.status = 401;
      throw err;
    }
    const token = simpleHash(`${user.id}:${Date.now()}`);
    localStorage.setItem(AUTH_TOKEN_KEY, token);
    currentUser = user;
    setLocalUser(user);
    document.dispatchEvent(new CustomEvent("site-auth-changed", { detail: { user: currentUser } }));
    return { token, user };
  }

  function localLogout() {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(LOCAL_USER_KEY);
    currentUser = null;
    document.dispatchEvent(new CustomEvent("site-auth-changed", { detail: { user: null } }));
  }

  async function localRefreshMe() {
    const stored = getLocalUser();
    currentUser = stored || null;
    document.dispatchEvent(new CustomEvent("site-auth-changed", { detail: { user: currentUser } }));
    return { user: currentUser };
  }

  function setBackendBaseUrl(url) {
    const cleaned = typeof url === "string" ? url.trim().replace(/\/+$/, "") : "";
    if (cleaned) {
      localStorage.setItem(BACKEND_URL_KEY, cleaned);
    } else {
      localStorage.removeItem(BACKEND_URL_KEY);
    }
    return cleaned;
  }

  function buildUrl(path) {
    const base = getBackendBaseUrl();
    const p = path.startsWith("/") ? path : `/${path}`;
    return base ? `${base}${p}` : p;
  }

  function endpointUrl(key, suffix = "") {
    const path = getConfig().backend?.endpoints?.[key] || `/api/${key}`;
    return buildUrl(`${path}${suffix}`);
  }

  /* ---------- Local reactions (fallback) ---------- */
  function localGetReactions(slug) {
    try {
      const raw = localStorage.getItem(LOCAL_REACTIONS_PREFIX + slug);
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  }

  function localToggleReaction(slug, reaction) {
    const user = currentUser || getLocalUser();
    if (!user) {
      const err = new Error("Vui lòng đăng nhập để thả reaction.");
      err.status = 401;
      throw err;
    }
    const key = LOCAL_REACTIONS_PREFIX + slug;
    let data = localGetReactions(slug);
    const uid = String(user.id);
    if (data[reaction] && data[reaction].includes(uid)) {
      data[reaction] = data[reaction].filter((id) => id !== uid);
    } else {
      data[reaction] = data[reaction] || [];
      data[reaction].push(uid);
    }
    try { localStorage.setItem(key, JSON.stringify(data)); } catch {}
    return { ok: true, reactions: data, userReaction: data[reaction] && data[reaction].includes(uid) ? reaction : null };
  }

  /* ---------- Local comments (fallback) ---------- */
  function localGetComments(slug) {
    try {
      const raw = localStorage.getItem(LOCAL_COMMENTS_PREFIX + slug);
      let arr = raw ? JSON.parse(raw) : [];
      return arr.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    } catch { return []; }
  }

  function localAddComment(slug, content) {
    const user = currentUser || getLocalUser();
    if (!user) {
      const err = new Error("Vui lòng đăng nhập để bình luận.");
      err.status = 401;
      throw err;
    }
    const comment = {
      id: Date.now(),
      postSlug: slug,
      userId: user.id,
      author: { displayName: user.display_name || user.username, username: user.username, role: user.role },
      content,
      createdAt: new Date().toISOString()
    };
    const arr = localGetComments(slug);
    arr.unshift(comment);
    try { localStorage.setItem(LOCAL_COMMENTS_PREFIX + slug, JSON.stringify(arr)); } catch {}
    return comment;
  }

  function localDeleteComment(id) {
    const user = currentUser || getLocalUser();
    if (!user) {
      const err = new Error("Vui lòng đăng nhập.");
      err.status = 401;
      throw err;
    }
    let deletedSlug = null;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(LOCAL_COMMENTS_PREFIX)) continue;
      try {
        const arr = JSON.parse(localStorage.getItem(key) || "[]");
        const before = arr.length;
        const filtered = arr.filter((c) => c.id !== id);
        if (filtered.length !== before) {
          deletedSlug = key.replace(LOCAL_COMMENTS_PREFIX, "");
          localStorage.setItem(key, JSON.stringify(filtered));
        }
      } catch {}
    }
    return { ok: true, postSlug: deletedSlug };
  }

  /* ---------- Local contact (fallback) ---------- */
  function localSubmitContact(payload) {
    const contacts = JSON.parse(localStorage.getItem(LOCAL_CONTACTS_KEY) || "[]");
    const entry = { id: Date.now(), ...payload, createdAt: new Date().toISOString(), read: false };
    contacts.unshift(entry);
    try { localStorage.setItem(LOCAL_CONTACTS_KEY, JSON.stringify(contacts)); } catch {}
    return { ok: true, provider: "local" };
  }

  /* ---------- Local content (fallback) ---------- */
  async function localGetPosts() {
    const res = await fetch("/assets/context/posts.json", { cache: "no-store" });
    if (!res.ok) throw new Error("Không tải được dữ liệu bài viết cục bộ.");
    return res.json();
  }

  async function localGetProjects() {
    const res = await fetch("/assets/context/projects.json", { cache: "no-store" });
    if (!res.ok) throw new Error("Không tải được dữ liệu dự án cục bộ.");
    return res.json();
  }

  async function localGetPages() {
    const res = await fetch("/assets/context/pages.json", { cache: "no-store" });
    if (!res.ok) throw new Error("Không tải được dữ liệu trang cục bộ.");
    const list = await res.json();
    const enriched = await Promise.all(list.map(async (p) => {
      if (p.content) return p;
      if (p.file) {
        try {
          const mdRes = await fetch(p.file, { cache: "no-store" });
          if (mdRes.ok) p.content = await mdRes.text();
        } catch { /* keep p as-is */ }
      }
      return p;
    }));
    return enriched;
  }

  async function localGetPage(slug) {
    const pages = await localGetPages();
    return pages.find((p) => p.slug === slug) || null;
  }

  function getToken() {
    return localStorage.getItem(AUTH_TOKEN_KEY) || "";
  }

  function setToken(token) {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  }

  function setUser(user) {
    currentUser = user || null;
    document.dispatchEvent(new CustomEvent("site-auth-changed", { detail: { user: currentUser } }));
    return currentUser;
  }

  async function request(path, options = {}) {
    const url = /^https?:\/\//i.test(path) ? path : buildUrl(path);
    const headers = {
      Accept: "application/json",
      ...(options.headers || {})
    };
    const token = getToken();
    if (token && !headers.Authorization) {
      headers.Authorization = `Bearer ${token}`;
    }
    let body = options.body;
    if (body && typeof body === "object" && !(body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(body);
    }

    let res;
    try {
      res = await fetch(url, {
        ...options,
        headers,
        body,
        cache: "no-store"
      });
    } catch (err) {
      const e = new Error(
        `Không thể kết nối backend (${getBackendBaseUrl() || location.origin}). Hãy chạy Cloudflare Workers hoặc cấu hình lại URL backend.`
      );
      e.isNetworkError = true;
      e.cause = err;
      throw e;
    }

    let data = null;
    const text = await res.text();
    if (text) {
      try { data = JSON.parse(text); } catch { data = null; }
    }

    if (!res.ok) {
      const e = new Error(data?.error || data?.message || `HTTP ${res.status}`);
      e.status = res.status;
      e.data = data;
      throw e;
    }
    return data;
  }

  /* ---------- Auth ---------- */
  async function refreshMe() {
    if (!hasBackend()) return localRefreshMe();
    try {
      const data = await request(endpointUrl("auth", "/me"));
      return setUser(data?.user || null);
    } catch (err) {
      if (err.status === 401) setToken("");
      return setUser(null);
    }
  }

  function whenAuthReady() {
    if (!authReadyPromise) {
      authReadyPromise = refreshMe();
    }
    return authReadyPromise;
  }

  async function register({ username, email, displayName, password }) {
    if (!hasBackend()) return localRegister({ identifier: username, password, displayName, username, email });
    const data = await request(endpointUrl("auth", "/register"), {
      method: "POST",
      body: { username, email, displayName, password }
    });
    if (data.token) setToken(data.token);
    setUser(data.user);
    return data;
  }

  async function login({ identifier, password }) {
    if (!hasBackend()) return localLogin({ identifier, password });
    const data = await request(endpointUrl("auth", "/login"), {
      method: "POST",
      body: { identifier, password }
    });
    if (data.token) setToken(data.token);
    setUser(data.user);
    return data;
  }

  async function logout() {
    if (!hasBackend()) { localLogout(); return; }
    try {
      await request(endpointUrl("auth", "/logout"), { method: "POST" });
    } catch {
      // ignore network error on logout
    }
    setToken("");
    setUser(null);
  }

  /* ---------- Public Content (Backend Required, local fallback) ---------- */
  async function getRemoteConfig() {
    if (!hasBackend()) return null;
    return request(endpointUrl("config"));
  }
  async function getPosts() {
    if (!hasBackend()) return localGetPosts();
    return request(endpointUrl("posts"));
  }
  async function getPost(slug) {
    if (!hasBackend()) {
      const posts = await localGetPosts();
      return posts.find((p) => p.slug === slug) || null;
    }
    return request(endpointUrl("posts", `/${encodeURIComponent(slug)}`));
  }
  async function getProjects() {
    if (!hasBackend()) return localGetProjects();
    return request(endpointUrl("projects"));
  }
  async function getPages() {
    if (!hasBackend()) return localGetPages();
    return request(endpointUrl("pages"));
  }
  async function getPage(slug) {
    if (!hasBackend()) return localGetPage(slug);
    return request(endpointUrl("pages", `/${encodeURIComponent(slug)}`));
  }

  /* ---------- Reactions & Comments (local fallback) ---------- */
  async function getReactions(slug) {
    if (!hasBackend()) return localGetReactions(slug);
    return request(endpointUrl("posts", `/${encodeURIComponent(slug)}/reactions`));
  }
  async function toggleReaction(slug, reaction) {
    if (!hasBackend()) return localToggleReaction(slug, reaction);
    return request(endpointUrl("posts", `/${encodeURIComponent(slug)}/reactions`), {
      method: "POST",
      body: { reaction }
    });
  }
  async function getComments(slug) {
    if (!hasBackend()) return localGetComments(slug);
    return request(endpointUrl("posts", `/${encodeURIComponent(slug)}/comments`));
  }
  async function addComment(slug, content) {
    if (!hasBackend()) return localAddComment(slug, content);
    return request(endpointUrl("posts", `/${encodeURIComponent(slug)}/comments`), {
      method: "POST",
      body: { content }
    });
  }
  async function deleteComment(id) {
    if (!hasBackend()) return localDeleteComment(id);
    return request(`/api/comments/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  /* ---------- Contact (local fallback) ---------- */
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  async function submitContact(rawPayload) {
    const { website, ...payload } = rawPayload || {};
    if (website) return { ok: true, provider: "honeypot" };
    if (!payload.name || payload.name.length > 100) throw new Error("Vui lòng nhập tên (tối đa 100 ký tự).");
    if (!EMAIL_RE.test(payload.email) || payload.email.length > 200) throw new Error("Email không hợp lệ.");
    if (!payload.message || payload.message.length < 5) throw new Error("Nội dung quá ngắn.");
    if (payload.message.length > 5000) throw new Error("Nội dung quá dài (tối đa 5000 ký tự).");

    if (!hasBackend()) return localSubmitContact(payload);
    return request(endpointUrl("contact"), {
      method: "POST",
      body: payload
    });
  }

  /* ---------- Health ---------- */
  async function checkBackendHealth() {
    const target = endpointUrl("health");
    const started = performance.now();
    const data = await request(target);
    const latency = Math.round(performance.now() - started);
    return { ok: true, latency, url: target, data };
  }

  /* ---------- Admin ---------- */
  const adminRequest = (subPath, options = {}) => {
    if (!hasBackend()) {
      const err = new Error("Yêu cầu backend để truy cập trang quản trị.");
      err.status = 0;
      throw err;
    }
    const p = subPath.startsWith("/") ? subPath : `/${subPath}`;
    return request(`/api/admin${p}`, options);
  };

  /* ---------- AutoMigrate (frontend -> backend) ---------- */
  // Gom toàn bộ dữ liệu tĩnh ở frontend (assets/context/*) để đẩy lên backend (D1).
  async function collectFrontendData() {
    const [posts, projects, pages] = await Promise.all([
      localGetPosts().catch(() => []),
      localGetProjects().catch(() => []),
      localGetPages().catch(() => [])
    ]);
    const cfg = getConfig();
    const settings = {
      websiteName: cfg.websiteName,
      tagline: cfg.tagline,
      description: cfg.description,
      author: cfg.author,
      email: cfg.email,
      accent: cfg.theme?.accent,
      githubUsername: cfg.githubUsername,
      twitterUsername: cfg.twitterUsername
    };
    // Bỏ trường "file" (đã nạp nội dung Markdown vào "content")
    const cleanPages = pages.map(({ file, ...rest }) => rest);
    return { posts, projects, pages: cleanPages, settings };
  }

  async function getAutoMigrateStatus() {
    return adminRequest("/automigrate");
  }

  async function autoMigrate({ overwrite = false } = {}) {
    const data = await collectFrontendData();
    return adminRequest("/automigrate", { method: "POST", body: { ...data, overwrite: Boolean(overwrite) } });
  }

  async function resetAutoMigrate() {
    return adminRequest("/automigrate", { method: "DELETE" });
  }

  window.SiteAPI = {
    getBackendBaseUrl,
    setBackendBaseUrl,
    getToken,
    getCurrentUser: () => currentUser,
    whenAuthReady,
    refreshMe,
    register,
    login,
    logout,
    getRemoteConfig,
    getPosts,
    getPost,
    getProjects,
    getPages,
    getPage,
    getReactions,
    toggleReaction,
    getComments,
    addComment,
    deleteComment,
    submitContact,
    checkBackendHealth,
    adminRequest,
    collectFrontendData,
    getAutoMigrateStatus,
    autoMigrate,
    resetAutoMigrate,
    request
  };
})();
