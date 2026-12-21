/**
 * NoobieCMS — Cloudflare Workers + D1 Backend
 * Zero-dependency REST API:
 *   - Auth (register, login, logout, me) — PBKDF2-SHA256 + random SHA-256-hashed session tokens
 *   - Posts, Projects, Custom Pages (public read + admin CRUD)
 *   - Reactions & Comments on posts (authenticated users)
 *   - Contact form submissions (public submit + admin inbox)
 *   - Admin dashboard (/api/admin/*) for /noobie-admin
 *   - Site Settings (/api/config + /api/admin/settings)
 *   - AutoMigrate (/api/admin/automigrate): chuyển dữ liệu frontend (assets/context) sang D1
 */

const REACTION_TYPES = ["like", "love", "fire", "idea", "clap"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,32}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,80}$/;

function log(level, event, meta = {}) {
  console.log(JSON.stringify({ level, event, ts: new Date().toISOString(), ...meta }));
}

function getCorsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = String(env.ALLOWED_ORIGINS || "*").trim();
  let allowOrigin = "*";

  if (allowed !== "*") {
    const list = allowed.split(",").map((s) => s.trim()).filter(Boolean);
    allowOrigin = list.includes(origin) ? origin : list[0] || "";
  } else if (origin) {
    allowOrigin = origin;
  }

  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
  if (allowOrigin) headers["Access-Control-Allow-Origin"] = allowOrigin;
  if (allowOrigin && allowOrigin !== "*") headers["Access-Control-Allow-Credentials"] = "true";
  return headers;
}

function json(data, status, corsHeaders, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders,
      ...extraHeaders
    }
  });
}

function error(message, status, corsHeaders) {
  return json({ ok: false, error: message }, status, corsHeaders);
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function safeParseJson(str, fallback) {
  try {
    const parsed = JSON.parse(str);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function normalizeTags(tags) {
  if (Array.isArray(tags)) {
    return tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 20);
  }
  if (typeof tags === "string") {
    return tags.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 20);
  }
  return [];
}

function slugify(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/* ---------------- Crypto helpers (Web Crypto API) ---------------- */
function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

async function sha256Hex(input) {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return toHex(digest);
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
    key,
    256
  );
  return `pbkdf2$100000$${toHex(salt)}$${toHex(bits)}`;
}

async function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  const salt = fromHex(parts[2]);
  const expectedHex = parts[3];

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key,
    256
  );
  const actualHex = toHex(bits);
  if (actualHex.length !== expectedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < actualHex.length; i++) {
    diff |= actualHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  }
  return diff === 0;
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toHex(bytes);
}

function getBearerToken(request) {
  const auth = request.headers.get("Authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)noob_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

async function getSessionUser(request, env) {
  const token = getBearerToken(request);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT u.id, u.username, u.email, u.display_name, u.role, u.avatar_url, u.created_at, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`
  ).bind(tokenHash).first();

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    avatarUrl: row.avatar_url || "",
    createdAt: row.created_at
  };
}

async function createSession(userId, env) {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const ttlDays = Math.max(1, Number(env.SESSION_TTL_DAYS || 14));
  const expiresAt = new Date(Date.now() + ttlDays * 86400 * 1000).toISOString();
  await env.DB.prepare(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)"
  ).bind(tokenHash, userId, expiresAt).run();
  return { token, expiresAt, ttlDays };
}

function sessionCookieHeader(token, ttlDays, isHttps) {
  const maxAge = ttlDays * 86400;
  return `noob_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps ? "; Secure" : ""}`;
}

/* ---------------- Data formatters ---------------- */
function mapPost(row) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt || "",
    content: row.content || "",
    contentType: row.content_type === "html" ? "html" : "markdown",
    cover: row.cover || "",
    tags: safeParseJson(row.tags, []),
    author: row.author || "",
    date: row.date,
    updated: row.updated || "",
    readTime: row.read_time || "",
    pinned: Boolean(row.pinned),
    draft: Boolean(row.draft),
    createdAt: row.created_at
  };
}

/* Database created from an older schema may miss posts.content_type — add it lazily. */
let postsContentTypeMigration = null;
function ensurePostsContentType(env) {
  if (!postsContentTypeMigration) {
    postsContentTypeMigration = (async () => {
      const info = await env.DB.prepare("PRAGMA table_info(posts)").all();
      const hasColumn = (info.results || []).some((r) => r.name === "content_type");
      if (!hasColumn) {
        await env.DB.prepare(
          "ALTER TABLE posts ADD COLUMN content_type TEXT NOT NULL DEFAULT 'markdown'"
        ).run();
      }
    })();
  }
  return postsContentTypeMigration;
}

function mapProject(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description || "",
    image: row.image || "",
    tags: safeParseJson(row.tags, []),
    demoUrl: row.demo_url || "",
    githubUrl: row.github_url || "",
    featured: Boolean(row.featured),
    draft: Boolean(row.draft),
    sortOrder: Number(row.sort_order || 0),
    createdAt: row.created_at
  };
}

function mapPage(row) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description || "",
    icon: row.icon || "",
    type: row.type === "html" ? "html" : "markdown",
    layout: ["article", "wide", "blank"].includes(row.layout) ? row.layout : "article",
    content: row.content || "",
    showTitle: Boolean(row.show_title),
    nav: Boolean(row.nav),
    navLabel: row.nav_label || "",
    navOrder: row.nav_order === null || row.nav_order === undefined ? null : Number(row.nav_order),
    footer: Boolean(row.footer),
    image: row.image || "",
    noindex: Boolean(row.noindex),
    draft: Boolean(row.draft),
    updated: row.updated || "",
    createdAt: row.created_at
  };
}

async function getReactionsSummary(env, postSlug, userId) {
  const countsRows = await env.DB.prepare(
    "SELECT reaction, COUNT(*) AS count FROM reactions WHERE post_slug = ? GROUP BY reaction"
  ).bind(postSlug).all();

  const counts = {};
  for (const type of REACTION_TYPES) counts[type] = 0;
  for (const r of countsRows.results || []) {
    counts[r.reaction] = Number(r.count || 0);
  }

  let mine = [];
  if (userId) {
    const mineRows = await env.DB.prepare(
      "SELECT reaction FROM reactions WHERE post_slug = ? AND user_id = ?"
    ).bind(postSlug, userId).all();
    mine = (mineRows.results || []).map((r) => r.reaction);
  }

  return { counts, mine, total: Object.values(counts).reduce((a, b) => a + b, 0) };
}

async function getSettingsMap(env) {
  const rows = await env.DB.prepare("SELECT key, value FROM settings").all();
  const map = {};
  for (const r of rows.results || []) map[r.key] = r.value;
  return map;
}


/* ---------------- AutoMigrate (frontend -> backend) ---------------- */
const MIGRATE_FLAG_KEY = "_automigrate";
const MIGRATE_SETTING_KEYS = ["websiteName", "tagline", "description", "author", "email", "accent", "githubUsername", "twitterUsername"];
const MIGRATE_LIMITS = { posts: 500, projects: 200, pages: 200 };

function migrateSlug(item) {
  const raw = String(item?.slug || "").trim();
  return SLUG_RE.test(raw) ? raw : slugify(item?.title || "");
}

function migrateDate(value) {
  const d = String(value || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : new Date().toISOString().slice(0, 10);
}

async function runAutoMigrate(env, payload, adminUser) {
  const overwrite = payload.overwrite === true;
  const summary = {
    posts: { created: 0, updated: 0, skipped: 0, invalid: 0 },
    projects: { created: 0, updated: 0, skipped: 0, invalid: 0 },
    pages: { created: 0, updated: 0, skipped: 0, invalid: 0 },
    settings: { created: 0, updated: 0, skipped: 0 }
  };
  const stmts = [];

  // ----- Posts (khóa: slug) -----
  await ensurePostsContentType(env);
  const posts = Array.isArray(payload.posts) ? payload.posts.slice(0, MIGRATE_LIMITS.posts) : [];
  const existingPosts = new Set(((await env.DB.prepare("SELECT slug FROM posts").all()).results || []).map((r) => r.slug));
  const seenPosts = new Set();
  for (const b of posts) {
    const slug = migrateSlug(b);
    if (!b?.title || !slug || seenPosts.has(slug)) { summary.posts.invalid++; continue; }
    seenPosts.add(slug);
    const exists = existingPosts.has(slug);
    if (exists && !overwrite) { summary.posts.skipped++; continue; }
    const date = migrateDate(b.date);
    const args = [
      slug, String(b.title).trim(), String(b.excerpt || "").trim(), String(b.content || ""),
      b.contentType === "html" ? "html" : "markdown", String(b.cover || "").trim(),
      JSON.stringify(normalizeTags(b.tags)), String(b.author || adminUser.displayName).trim(), date,
      String(b.updated || "").trim(), String(b.readTime || b.read_time || "").trim(), b.pinned ? 1 : 0, b.draft ? 1 : 0
    ];
    stmts.push(env.DB.prepare(
      `INSERT INTO posts (slug, title, excerpt, content, content_type, cover, tags, author, date, updated, read_time, pinned, draft)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(slug) DO UPDATE SET title=excluded.title, excerpt=excluded.excerpt, content=excluded.content, content_type=excluded.content_type,
         cover=excluded.cover, tags=excluded.tags, author=excluded.author, date=excluded.date, updated=excluded.updated,
         read_time=excluded.read_time, pinned=excluded.pinned, draft=excluded.draft`
    ).bind(...args));
    summary.posts[exists ? "updated" : "created"]++;
  }

  // ----- Projects (khóa: title) -----
  const projects = Array.isArray(payload.projects) ? payload.projects.slice(0, MIGRATE_LIMITS.projects) : [];
  const existingProjects = new Set(((await env.DB.prepare("SELECT title FROM projects").all()).results || []).map((r) => r.title));
  const seenProjects = new Set();
  let projectOrder = 0;
  for (const b of projects) {
    projectOrder++;
    const title = String(b?.title || "").trim();
    if (!title || seenProjects.has(title)) { summary.projects.invalid++; continue; }
    seenProjects.add(title);
    const exists = existingProjects.has(title);
    if (exists && !overwrite) { summary.projects.skipped++; continue; }
    const common = [
      String(b.description || "").trim(), String(b.image || "").trim(), JSON.stringify(normalizeTags(b.tags)),
      String(b.demoUrl || "").trim(), String(b.githubUrl || "").trim(), b.featured === false ? 0 : 1, b.draft ? 1 : 0,
      Number.isFinite(Number(b.sortOrder)) && b.sortOrder !== undefined ? Number(b.sortOrder) : projectOrder
    ];
    if (exists) {
      stmts.push(env.DB.prepare(
        "UPDATE projects SET description=?, image=?, tags=?, demo_url=?, github_url=?, featured=?, draft=?, sort_order=? WHERE title=?"
      ).bind(...common, title));
      summary.projects.updated++;
    } else {
      stmts.push(env.DB.prepare(
        "INSERT INTO projects (title, description, image, tags, demo_url, github_url, featured, draft, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(title, ...common));
      summary.projects.created++;
    }
  }

  // ----- Pages (khóa: slug) -----
  const pages = Array.isArray(payload.pages) ? payload.pages.slice(0, MIGRATE_LIMITS.pages) : [];
  const existingPages = new Set(((await env.DB.prepare("SELECT slug FROM pages").all()).results || []).map((r) => r.slug));
  const seenPages = new Set();
  for (const b of pages) {
    const slug = migrateSlug(b);
    if (!b?.title || !slug || seenPages.has(slug)) { summary.pages.invalid++; continue; }
    seenPages.add(slug);
    const exists = existingPages.has(slug);
    if (exists && !overwrite) { summary.pages.skipped++; continue; }
    const navOrder = b.navOrder === "" || b.navOrder === null || b.navOrder === undefined || !Number.isFinite(Number(b.navOrder)) ? null : Number(b.navOrder);
    stmts.push(env.DB.prepare(
      `INSERT INTO pages (slug, title, description, icon, type, layout, content, show_title, nav, nav_label, nav_order, footer, image, noindex, draft, updated)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(slug) DO UPDATE SET title=excluded.title, description=excluded.description, icon=excluded.icon, type=excluded.type,
         layout=excluded.layout, content=excluded.content, show_title=excluded.show_title, nav=excluded.nav, nav_label=excluded.nav_label,
         nav_order=excluded.nav_order, footer=excluded.footer, image=excluded.image, noindex=excluded.noindex, draft=excluded.draft,
         updated=excluded.updated`
    ).bind(
      slug, String(b.title).trim(), String(b.description || "").trim(), String(b.icon || "").trim(),
      b.type === "html" ? "html" : "markdown",
      ["article", "wide", "blank"].includes(b.layout) ? b.layout : "article",
      String(b.content || ""), b.showTitle === false ? 0 : 1, b.nav ? 1 : 0,
      String(b.navLabel || "").trim(), navOrder, b.footer ? 1 : 0, String(b.image || "").trim(),
      b.noindex ? 1 : 0, b.draft ? 1 : 0, String(b.updated || new Date().toISOString().slice(0, 10)).slice(0, 10)
    ));
    summary.pages[exists ? "updated" : "created"]++;
  }

  // ----- Settings (khóa: key) -----
  const incoming = payload.settings && typeof payload.settings === "object" ? payload.settings : {};
  const existingSettings = await getSettingsMap(env);
  for (const key of MIGRATE_SETTING_KEYS) {
    if (!(key in incoming)) continue;
    const value = String(incoming[key] ?? "").trim();
    if (!value) continue;
    const exists = key in existingSettings;
    if (exists && !overwrite) { summary.settings.skipped++; continue; }
    stmts.push(env.DB.prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(key, value));
    summary.settings[exists ? "updated" : "created"]++;
  }

  // ----- Cờ đã migrate: ghi CUỐI CÙNG, chỉ khi mọi batch trước đó thành công (lỗi giữa chừng => chạy lại an toàn) -----
  const flag = { at: new Date().toISOString(), by: adminUser.username, overwrite, summary };
  stmts.push(env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).bind(MIGRATE_FLAG_KEY, JSON.stringify(flag)));

  // D1 batch chạy như một transaction; chia nhỏ để tránh vượt giới hạn.
  const CHUNK = 50;
  for (let i = 0; i < stmts.length; i += CHUNK) {
    await env.DB.batch(stmts.slice(i, i + CHUNK));
  }
  return flag;
}

/* ---------------- Main Router ---------------- */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();
    const cors = getCorsHeaders(request, env);
    const isHttps = url.protocol === "https:";

    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    try {
      // Health check
      if (path === "/api/health" && method === "GET") {
        const dbCheck = await env.DB.prepare("SELECT COUNT(*) AS posts FROM posts").first();
        return json({ ok: true, status: "healthy", posts: Number(dbCheck?.posts || 0), runtime: "cloudflare-workers" }, 200, cors);
      }

      // Public config from D1
      if (path === "/api/config" && method === "GET") {
        const settings = await getSettingsMap(env);
        const userCountRow = await env.DB.prepare("SELECT COUNT(*) AS count FROM users").first();
        return json({
          websiteName: settings.websiteName || "",
          tagline: settings.tagline || "",
          description: settings.description || "",
          author: settings.author || "",
          email: settings.email || "",
          githubUsername: settings.githubUsername || "",
          twitterUsername: settings.twitterUsername || "",
          theme: settings.accent ? { accent: settings.accent } : undefined,
          hasUsers: Number(userCountRow?.count || 0) > 0
        }, 200, cors);
      }

      /* ---------------- AUTH ---------------- */
      if (path === "/api/auth/register" && method === "POST") {
        const body = await readJson(request);
        if (!body) return error("Dữ liệu không hợp lệ.", 400, cors);

        const username = String(body.username || "").trim().toLowerCase();
        const email = String(body.email || "").trim().toLowerCase();
        const displayName = String(body.displayName || username).trim().slice(0, 60);
        const password = String(body.password || "");

        if (!USERNAME_RE.test(username)) {
          return error("Username phải dài 3–32 ký tự (chữ, số, _, ., -).", 400, cors);
        }
        if (!EMAIL_RE.test(email) || email.length > 180) {
          return error("Email không hợp lệ.", 400, cors);
        }
        if (password.length < 6 || password.length > 128) {
          return error("Mật khẩu phải từ 6 đến 128 ký tự.", 400, cors);
        }

        const existing = await env.DB.prepare(
          "SELECT id FROM users WHERE username = ? OR email = ?"
        ).bind(username, email).first();
        if (existing) {
          return error("Username hoặc email đã được sử dụng.", 409, cors);
        }

        // First registered user becomes admin automatically
        const countRow = await env.DB.prepare("SELECT COUNT(*) AS count FROM users").first();
        const isFirstUser = Number(countRow?.count || 0) === 0;
        const role = isFirstUser ? "admin" : "user";
        const passwordHash = await hashPassword(password);

        const inserted = await env.DB.prepare(
          `INSERT INTO users (username, email, display_name, password_hash, role)
           VALUES (?, ?, ?, ?, ?)`
        ).bind(username, email, displayName, passwordHash, role).run();

        const userId = inserted.meta.last_row_id;
        const { token, expiresAt, ttlDays } = await createSession(userId, env);
        const user = { id: userId, username, email, displayName, role, avatarUrl: "" };

        log("info", "user_registered", { userId, username, role });
        return json(
          { ok: true, token, expiresAt, user, isFirstAdmin: isFirstUser },
          201,
          cors,
          { "Set-Cookie": sessionCookieHeader(token, ttlDays, isHttps) }
        );
      }

      if (path === "/api/auth/login" && method === "POST") {
        const body = await readJson(request);
        if (!body) return error("Dữ liệu không hợp lệ.", 400, cors);

        const identifier = String(body.identifier || body.username || body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        if (!identifier || !password) {
          return error("Vui lòng nhập tài khoản và mật khẩu.", 400, cors);
        }

        const userRow = await env.DB.prepare(
          "SELECT * FROM users WHERE username = ? OR email = ?"
        ).bind(identifier, identifier).first();

        if (!userRow || !(await verifyPassword(password, userRow.password_hash))) {
          return error("Sai tài khoản hoặc mật khẩu.", 401, cors);
        }

        const { token, expiresAt, ttlDays } = await createSession(userRow.id, env);
        const user = {
          id: userRow.id,
          username: userRow.username,
          email: userRow.email,
          displayName: userRow.display_name,
          role: userRow.role,
          avatarUrl: userRow.avatar_url || "",
          createdAt: userRow.created_at
        };

        log("info", "user_logged_in", { userId: user.id, role: user.role });
        return json(
          { ok: true, token, expiresAt, user },
          200,
          cors,
          { "Set-Cookie": sessionCookieHeader(token, ttlDays, isHttps) }
        );
      }

      if (path === "/api/auth/logout" && method === "POST") {
        const token = getBearerToken(request);
        if (token) {
          const tokenHash = await sha256Hex(token);
          await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
        }
        return json(
          { ok: true },
          200,
          cors,
          { "Set-Cookie": `noob_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isHttps ? "; Secure" : ""}` }
        );
      }

      if (path === "/api/auth/me" && method === "GET") {
        const user = await getSessionUser(request, env);
        return json({ ok: true, user }, 200, cors);
      }

      /* ---------------- PUBLIC CONTENT ---------------- */
      if (path === "/api/posts" && method === "GET") {
        const rows = await env.DB.prepare(
          "SELECT * FROM posts WHERE draft = 0 ORDER BY pinned DESC, date DESC, id DESC"
        ).all();
        return json((rows.results || []).map(mapPost), 200, cors);
      }

      const postMatch = path.match(/^\/api\/posts\/([^/]+)$/);
      if (postMatch && method === "GET") {
        const slug = decodeURIComponent(postMatch[1]);
        const row = await env.DB.prepare(
          "SELECT * FROM posts WHERE slug = ? AND draft = 0"
        ).bind(slug).first();
        if (!row) return error("Không tìm thấy bài viết.", 404, cors);
        return json(mapPost(row), 200, cors);
      }

      const reactionsMatch = path.match(/^\/api\/posts\/([^/]+)\/reactions$/);
      if (reactionsMatch) {
        const slug = decodeURIComponent(reactionsMatch[1]);
        const postExists = await env.DB.prepare("SELECT slug FROM posts WHERE slug = ? AND draft = 0").bind(slug).first();
        if (!postExists) return error("Không tìm thấy bài viết.", 404, cors);

        const user = await getSessionUser(request, env);
        if (method === "GET") {
          return json(await getReactionsSummary(env, slug, user?.id || null), 200, cors);
        }
        if (method === "POST") {
          if (!user) return error("Vui lòng đăng nhập để thả cảm xúc.", 401, cors);
          const body = await readJson(request);
          const reaction = String(body?.reaction || "").trim().toLowerCase();
          if (!REACTION_TYPES.includes(reaction)) {
            return error("Loại cảm xúc không hợp lệ.", 400, cors);
          }

          const existing = await env.DB.prepare(
            "SELECT id FROM reactions WHERE post_slug = ? AND user_id = ? AND reaction = ?"
          ).bind(slug, user.id, reaction).first();

          if (existing) {
            await env.DB.prepare("DELETE FROM reactions WHERE id = ?").bind(existing.id).run();
          } else {
            await env.DB.prepare(
              "INSERT INTO reactions (post_slug, user_id, reaction) VALUES (?, ?, ?)"
            ).bind(slug, user.id, reaction).run();
          }
          return json(await getReactionsSummary(env, slug, user.id), 200, cors);
        }
      }

      const commentsMatch = path.match(/^\/api\/posts\/([^/]+)\/comments$/);
      if (commentsMatch) {
        const slug = decodeURIComponent(commentsMatch[1]);
        const postExists = await env.DB.prepare("SELECT slug FROM posts WHERE slug = ? AND draft = 0").bind(slug).first();
        if (!postExists) return error("Không tìm thấy bài viết.", 404, cors);

        if (method === "GET") {
          const rows = await env.DB.prepare(
            `SELECT c.id, c.post_slug, c.user_id, c.content, c.created_at,
                    u.username, u.display_name, u.role, u.avatar_url
             FROM comments c
             JOIN users u ON u.id = c.user_id
             WHERE c.post_slug = ?
             ORDER BY c.created_at DESC, c.id DESC`
          ).bind(slug).all();

          const list = (rows.results || []).map((r) => ({
            id: r.id,
            postSlug: r.post_slug,
            userId: r.user_id,
            content: r.content,
            createdAt: r.created_at,
            author: {
              id: r.user_id,
              username: r.username,
              displayName: r.display_name,
              role: r.role,
              avatarUrl: r.avatar_url || ""
            }
          }));
          return json(list, 200, cors);
        }

        if (method === "POST") {
          const user = await getSessionUser(request, env);
          if (!user) return error("Vui lòng đăng nhập để bình luận.", 401, cors);
          const body = await readJson(request);
          const content = String(body?.content || "").trim();
          if (content.length < 2) return error("Bình luận quá ngắn.", 400, cors);
          if (content.length > 2000) return error("Bình luận tối đa 2000 ký tự.", 400, cors);

          const inserted = await env.DB.prepare(
            "INSERT INTO comments (post_slug, user_id, content) VALUES (?, ?, ?)"
          ).bind(slug, user.id, content).run();

          return json({
            id: inserted.meta.last_row_id,
            postSlug: slug,
            userId: user.id,
            content,
            createdAt: new Date().toISOString(),
            author: {
              id: user.id,
              username: user.username,
              displayName: user.displayName,
              role: user.role,
              avatarUrl: user.avatarUrl || ""
            }
          }, 201, cors);
        }
      }

      const commentDeleteMatch = path.match(/^\/api\/comments\/(\d+)$/);
      if (commentDeleteMatch && method === "DELETE") {
        const user = await getSessionUser(request, env);
        if (!user) return error("Vui lòng đăng nhập.", 401, cors);
        const id = Number(commentDeleteMatch[1]);
        const comment = await env.DB.prepare("SELECT id, user_id FROM comments WHERE id = ?").bind(id).first();
        if (!comment) return error("Không tìm thấy bình luận.", 404, cors);
        if (comment.user_id !== user.id && user.role !== "admin") {
          return error("Bạn không có quyền xóa bình luận này.", 403, cors);
        }
        await env.DB.prepare("DELETE FROM comments WHERE id = ?").bind(id).run();
        return json({ ok: true }, 200, cors);
      }

      if (path === "/api/projects" && method === "GET") {
        const rows = await env.DB.prepare(
          "SELECT * FROM projects WHERE draft = 0 ORDER BY featured DESC, sort_order ASC, id DESC"
        ).all();
        return json((rows.results || []).map(mapProject), 200, cors);
      }

      if (path === "/api/pages" && method === "GET") {
        const rows = await env.DB.prepare(
          "SELECT * FROM pages WHERE draft = 0 ORDER BY nav_order IS NULL, nav_order ASC, title ASC"
        ).all();
        return json((rows.results || []).map(mapPage), 200, cors);
      }

      const pageMatch = path.match(/^\/api\/pages\/([^/]+)$/);
      if (pageMatch && method === "GET") {
        const slug = decodeURIComponent(pageMatch[1]);
        const row = await env.DB.prepare("SELECT * FROM pages WHERE slug = ? AND draft = 0").bind(slug).first();
        if (!row) return error("Không tìm thấy trang.", 404, cors);
        return json(mapPage(row), 200, cors);
      }

      if (path === "/api/contact" && method === "POST") {
        const body = await readJson(request);
        if (!body) return error("Dữ liệu không hợp lệ.", 400, cors);
        if (body.website) return json({ ok: true }, 200, cors); // honeypot

        const name = String(body.name || "").trim();
        const email = String(body.email || "").trim();
        const message = String(body.message || "").trim();
        if (!name || name.length > 100) return error("Tên không hợp lệ.", 400, cors);
        if (!EMAIL_RE.test(email) || email.length > 200) return error("Email không hợp lệ.", 400, cors);
        if (message.length < 5 || message.length > 5000) return error("Nội dung phải từ 5 đến 5000 ký tự.", 400, cors);

        await env.DB.prepare(
          "INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)"
        ).bind(name, email, message).run();

        log("info", "contact_submitted", { email });
        return json({ ok: true, message: "Đã gửi tin nhắn thành công." }, 201, cors);
      }

      /* ---------------- ADMIN API (/api/admin/*) ---------------- */
      if (path.startsWith("/api/admin")) {
        const user = await getSessionUser(request, env);
        if (!user) return error("Chưa đăng nhập.", 401, cors);
        if (user.role !== "admin") return error("Chỉ quản trị viên mới có quyền truy cập.", 403, cors);

        if (path === "/api/admin/stats" && method === "GET") {
          const [posts, projects, pages, comments, reactions, users, messages] = await Promise.all([
            env.DB.prepare("SELECT COUNT(*) AS count, SUM(CASE WHEN draft = 1 THEN 1 ELSE 0 END) AS drafts FROM posts").first(),
            env.DB.prepare("SELECT COUNT(*) AS count FROM projects").first(),
            env.DB.prepare("SELECT COUNT(*) AS count FROM pages").first(),
            env.DB.prepare("SELECT COUNT(*) AS count FROM comments").first(),
            env.DB.prepare("SELECT COUNT(*) AS count FROM reactions").first(),
            env.DB.prepare("SELECT COUNT(*) AS count FROM users").first(),
            env.DB.prepare("SELECT COUNT(*) AS count, SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) AS unread FROM contact_messages").first()
          ]);
          return json({
            posts: Number(posts?.count || 0),
            draftPosts: Number(posts?.drafts || 0),
            projects: Number(projects?.count || 0),
            pages: Number(pages?.count || 0),
            comments: Number(comments?.count || 0),
            reactions: Number(reactions?.count || 0),
            users: Number(users?.count || 0),
            messages: Number(messages?.count || 0),
            unreadMessages: Number(messages?.unread || 0)
          }, 200, cors);
        }

        // AutoMigrate: chuyển dữ liệu frontend (assets/context) -> D1
        if (path === "/api/admin/automigrate" && method === "GET") {
          const settings = await getSettingsMap(env);
          const state = safeParseJson(settings[MIGRATE_FLAG_KEY], null);
          const [posts, projects, pages] = await Promise.all([
            env.DB.prepare("SELECT COUNT(*) AS count FROM posts").first(),
            env.DB.prepare("SELECT COUNT(*) AS count FROM projects").first(),
            env.DB.prepare("SELECT COUNT(*) AS count FROM pages").first()
          ]);
          return json({
            done: Boolean(state),
            at: state?.at || null,
            by: state?.by || null,
            summary: state?.summary || null,
            counts: { posts: Number(posts?.count || 0), projects: Number(projects?.count || 0), pages: Number(pages?.count || 0) }
          }, 200, cors);
        }
        if (path === "/api/admin/automigrate" && method === "POST") {
          const b = await readJson(request);
          if (!b || typeof b !== "object") return error("Dữ liệu migrate không hợp lệ.", 400, cors);
          const result = await runAutoMigrate(env, b, user);
          log("info", "automigrate", { by: user.username, overwrite: result.overwrite, ...result.summary });
          return json({ ok: true, ...result }, 200, cors);
        }
        if (path === "/api/admin/automigrate" && method === "DELETE") {
          await env.DB.prepare("DELETE FROM settings WHERE key = ?").bind(MIGRATE_FLAG_KEY).run();
          return json({ ok: true }, 200, cors);
        }

        // Admin Posts CRUD
        if (path === "/api/admin/posts" && method === "GET") {
          const rows = await env.DB.prepare("SELECT * FROM posts ORDER BY pinned DESC, date DESC, id DESC").all();
          return json((rows.results || []).map(mapPost), 200, cors);
        }
        if (path === "/api/admin/posts" && method === "POST") {
          const b = await readJson(request);
          if (!b?.title) return error("Thiếu tiêu đề bài viết.", 400, cors);
          await ensurePostsContentType(env);
          const slug = SLUG_RE.test(String(b.slug || "").trim()) ? String(b.slug).trim() : slugify(b.title);
          if (!slug) return error("Slug không hợp lệ.", 400, cors);
          const date = String(b.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
          const res = await env.DB.prepare(
            `INSERT INTO posts (slug, title, excerpt, content, content_type, cover, tags, author, date, updated, read_time, pinned, draft)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            slug,
            String(b.title).trim(),
            String(b.excerpt || "").trim(),
            String(b.content || ""),
            b.contentType === "html" ? "html" : "markdown",
            String(b.cover || "").trim(),
            JSON.stringify(normalizeTags(b.tags)),
            String(b.author || user.displayName).trim(),
            date,
            String(b.updated || "").trim(),
            String(b.readTime || "").trim(),
            b.pinned ? 1 : 0,
            b.draft ? 1 : 0
          ).run();
          const row = await env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(res.meta.last_row_id).first();
          return json(mapPost(row), 201, cors);
        }
        const adminPostMatch = path.match(/^\/api\/admin\/posts\/(\d+)$/);
        if (adminPostMatch) {
          const id = Number(adminPostMatch[1]);
          if (method === "PUT") {
            const b = await readJson(request);
            if (!b?.title) return error("Thiếu tiêu đề bài viết.", 400, cors);
            await ensurePostsContentType(env);
            const slug = SLUG_RE.test(String(b.slug || "").trim()) ? String(b.slug).trim() : slugify(b.title);
            const updated = new Date().toISOString().slice(0, 10);
            await env.DB.prepare(
              `UPDATE posts SET slug=?, title=?, excerpt=?, content=?, content_type=?, cover=?, tags=?, author=?, date=?, updated=?, read_time=?, pinned=?, draft=?
               WHERE id=?`
            ).bind(
              slug,
              String(b.title).trim(),
              String(b.excerpt || "").trim(),
              String(b.content || ""),
              b.contentType === "html" ? "html" : "markdown",
              String(b.cover || "").trim(),
              JSON.stringify(normalizeTags(b.tags)),
              String(b.author || user.displayName).trim(),
              String(b.date || updated).slice(0, 10),
              updated,
              String(b.readTime || "").trim(),
              b.pinned ? 1 : 0,
              b.draft ? 1 : 0,
              id
            ).run();
            const row = await env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first();
            if (!row) return error("Không tìm thấy bài viết.", 404, cors);
            return json(mapPost(row), 200, cors);
          }
          if (method === "DELETE") {
            await env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(id).run();
            return json({ ok: true }, 200, cors);
          }
        }

        // Admin Projects CRUD
        if (path === "/api/admin/projects" && method === "GET") {
          const rows = await env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC, id DESC").all();
          return json((rows.results || []).map(mapProject), 200, cors);
        }
        if (path === "/api/admin/projects" && method === "POST") {
          const b = await readJson(request);
          if (!b?.title) return error("Thiếu tên dự án.", 400, cors);
          const res = await env.DB.prepare(
            `INSERT INTO projects (title, description, image, tags, demo_url, github_url, featured, draft, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            String(b.title).trim(),
            String(b.description || "").trim(),
            String(b.image || "").trim(),
            JSON.stringify(normalizeTags(b.tags)),
            String(b.demoUrl || "").trim(),
            String(b.githubUrl || "").trim(),
            b.featured === false ? 0 : 1,
            b.draft ? 1 : 0,
            Number(b.sortOrder || 0)
          ).run();
          const row = await env.DB.prepare("SELECT * FROM projects WHERE id = ?").bind(res.meta.last_row_id).first();
          return json(mapProject(row), 201, cors);
        }
        const adminProjectMatch = path.match(/^\/api\/admin\/projects\/(\d+)$/);
        if (adminProjectMatch) {
          const id = Number(adminProjectMatch[1]);
          if (method === "PUT") {
            const b = await readJson(request);
            if (!b?.title) return error("Thiếu tên dự án.", 400, cors);
            await env.DB.prepare(
              `UPDATE projects SET title=?, description=?, image=?, tags=?, demo_url=?, github_url=?, featured=?, draft=?, sort_order=?
               WHERE id=?`
            ).bind(
              String(b.title).trim(),
              String(b.description || "").trim(),
              String(b.image || "").trim(),
              JSON.stringify(normalizeTags(b.tags)),
              String(b.demoUrl || "").trim(),
              String(b.githubUrl || "").trim(),
              b.featured === false ? 0 : 1,
              b.draft ? 1 : 0,
              Number(b.sortOrder || 0),
              id
            ).run();
            const row = await env.DB.prepare("SELECT * FROM projects WHERE id = ?").bind(id).first();
            if (!row) return error("Không tìm thấy dự án.", 404, cors);
            return json(mapProject(row), 200, cors);
          }
          if (method === "DELETE") {
            await env.DB.prepare("DELETE FROM projects WHERE id = ?").bind(id).run();
            return json({ ok: true }, 200, cors);
          }
        }

        // Admin Custom Pages CRUD
        if (path === "/api/admin/pages" && method === "GET") {
          const rows = await env.DB.prepare("SELECT * FROM pages ORDER BY nav_order IS NULL, nav_order ASC, id DESC").all();
          return json((rows.results || []).map(mapPage), 200, cors);
        }
        if (path === "/api/admin/pages" && method === "POST") {
          const b = await readJson(request);
          if (!b?.title) return error("Thiếu tiêu đề trang.", 400, cors);
          const slug = SLUG_RE.test(String(b.slug || "").trim()) ? String(b.slug).trim() : slugify(b.title);
          if (!slug) return error("Slug không hợp lệ.", 400, cors);
          const type = b.type === "html" ? "html" : "markdown";
          const layout = ["article", "wide", "blank"].includes(b.layout) ? b.layout : "article";
          const updated = new Date().toISOString().slice(0, 10);
          const res = await env.DB.prepare(
            `INSERT INTO pages (slug, title, description, icon, type, layout, content, show_title, nav, nav_label, nav_order, footer, image, noindex, draft, updated)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            slug,
            String(b.title).trim(),
            String(b.description || "").trim(),
            String(b.icon || "").trim(),
            type,
            layout,
            String(b.content || ""),
            b.showTitle === false ? 0 : 1,
            b.nav ? 1 : 0,
            String(b.navLabel || "").trim(),
            b.navOrder === "" || b.navOrder === null || b.navOrder === undefined ? null : Number(b.navOrder),
            b.footer ? 1 : 0,
            String(b.image || "").trim(),
            b.noindex ? 1 : 0,
            b.draft ? 1 : 0,
            updated
          ).run();
          const row = await env.DB.prepare("SELECT * FROM pages WHERE id = ?").bind(res.meta.last_row_id).first();
          return json(mapPage(row), 201, cors);
        }
        const adminPageMatch = path.match(/^\/api\/admin\/pages\/(\d+)$/);
        if (adminPageMatch) {
          const id = Number(adminPageMatch[1]);
          if (method === "PUT") {
            const b = await readJson(request);
            if (!b?.title) return error("Thiếu tiêu đề trang.", 400, cors);
            const slug = SLUG_RE.test(String(b.slug || "").trim()) ? String(b.slug).trim() : slugify(b.title);
            const type = b.type === "html" ? "html" : "markdown";
            const layout = ["article", "wide", "blank"].includes(b.layout) ? b.layout : "article";
            const updated = new Date().toISOString().slice(0, 10);
            await env.DB.prepare(
              `UPDATE pages SET slug=?, title=?, description=?, icon=?, type=?, layout=?, content=?, show_title=?, nav=?, nav_label=?, nav_order=?, footer=?, image=?, noindex=?, draft=?, updated=?
               WHERE id=?`
            ).bind(
              slug,
              String(b.title).trim(),
              String(b.description || "").trim(),
              String(b.icon || "").trim(),
              type,
              layout,
              String(b.content || ""),
              b.showTitle === false ? 0 : 1,
              b.nav ? 1 : 0,
              String(b.navLabel || "").trim(),
              b.navOrder === "" || b.navOrder === null || b.navOrder === undefined ? null : Number(b.navOrder),
              b.footer ? 1 : 0,
              String(b.image || "").trim(),
              b.noindex ? 1 : 0,
              b.draft ? 1 : 0,
              updated,
              id
            ).run();
            const row = await env.DB.prepare("SELECT * FROM pages WHERE id = ?").bind(id).first();
            if (!row) return error("Không tìm thấy trang.", 404, cors);
            return json(mapPage(row), 200, cors);
          }
          if (method === "DELETE") {
            await env.DB.prepare("DELETE FROM pages WHERE id = ?").bind(id).run();
            return json({ ok: true }, 200, cors);
          }
        }

        // Admin Comments
        if (path === "/api/admin/comments" && method === "GET") {
          const rows = await env.DB.prepare(
            `SELECT c.id, c.post_slug, c.content, c.created_at, u.username, u.display_name, p.title AS post_title
             FROM comments c
             JOIN users u ON u.id = c.user_id
             LEFT JOIN posts p ON p.slug = c.post_slug
             ORDER BY c.created_at DESC, c.id DESC`
          ).all();
          return json((rows.results || []).map((r) => ({
            id: r.id,
            postSlug: r.post_slug,
            postTitle: r.post_title || r.post_slug,
            content: r.content,
            createdAt: r.created_at,
            username: r.username,
            displayName: r.display_name
          })), 200, cors);
        }
        const adminCommentMatch = path.match(/^\/api\/admin\/comments\/(\d+)$/);
        if (adminCommentMatch && method === "DELETE") {
          await env.DB.prepare("DELETE FROM comments WHERE id = ?").bind(Number(adminCommentMatch[1])).run();
          return json({ ok: true }, 200, cors);
        }

        // Admin Contact Messages
        if (path === "/api/admin/messages" && method === "GET") {
          const rows = await env.DB.prepare("SELECT * FROM contact_messages ORDER BY created_at DESC, id DESC").all();
          return json((rows.results || []).map((r) => ({
            id: r.id,
            name: r.name,
            email: r.email,
            message: r.message,
            isRead: Boolean(r.is_read),
            createdAt: r.created_at
          })), 200, cors);
        }
        const adminMsgMatch = path.match(/^\/api\/admin\/messages\/(\d+)$/);
        if (adminMsgMatch) {
          const id = Number(adminMsgMatch[1]);
          if (method === "PATCH") {
            const b = await readJson(request);
            await env.DB.prepare("UPDATE contact_messages SET is_read = ? WHERE id = ?").bind(b?.isRead ? 1 : 0, id).run();
            return json({ ok: true }, 200, cors);
          }
          if (method === "DELETE") {
            await env.DB.prepare("DELETE FROM contact_messages WHERE id = ?").bind(id).run();
            return json({ ok: true }, 200, cors);
          }
        }

        // Admin Users
        if (path === "/api/admin/users" && method === "GET") {
          const rows = await env.DB.prepare(
            "SELECT id, username, email, display_name, role, created_at FROM users ORDER BY created_at DESC"
          ).all();
          return json((rows.results || []).map((r) => ({
            id: r.id,
            username: r.username,
            email: r.email,
            displayName: r.display_name,
            role: r.role,
            createdAt: r.created_at
          })), 200, cors);
        }
        const adminUserMatch = path.match(/^\/api\/admin\/users\/(\d+)$/);
        if (adminUserMatch) {
          const id = Number(adminUserMatch[1]);
          if (method === "PATCH") {
            const b = await readJson(request);
            const role = b?.role === "admin" ? "admin" : "user";
            if (id === user.id && role !== "admin") {
              return error("Không thể tự gỡ quyền admin của chính mình.", 400, cors);
            }
            await env.DB.prepare("UPDATE users SET role = ? WHERE id = ?").bind(role, id).run();
            return json({ ok: true, role }, 200, cors);
          }
          if (method === "DELETE") {
            if (id === user.id) return error("Không thể tự xóa tài khoản đang đăng nhập.", 400, cors);
            await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id).run();
            return json({ ok: true }, 200, cors);
          }
        }

        // Admin Settings
        if (path === "/api/admin/settings" && method === "GET") {
          return json(await getSettingsMap(env), 200, cors);
        }
        if (path === "/api/admin/settings" && method === "PUT") {
          const b = await readJson(request);
          if (!b || typeof b !== "object") return error("Dữ liệu không hợp lệ.", 400, cors);
          const allowed = ["websiteName", "tagline", "description", "author", "email", "accent", "githubUsername", "twitterUsername"];
          const stmts = [];
          for (const key of allowed) {
            if (key in b) {
              stmts.push(
                env.DB.prepare(
                  "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
                ).bind(key, String(b[key] ?? "").trim())
              );
            }
          }
          if (stmts.length) await env.DB.batch(stmts);
          return json(await getSettingsMap(env), 200, cors);
        }
      }

      return error(`Không tìm thấy endpoint: ${method} ${path}`, 404, cors);
    } catch (err) {
      log("error", "unhandled_error", { path, method, message: err?.message });
      return error(err?.message || "Lỗi máy chủ nội bộ.", 500, cors);
    }
  }
};
