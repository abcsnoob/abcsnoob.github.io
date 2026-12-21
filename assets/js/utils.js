/**
 * SiteUtils — tiện ích dùng chung cho toàn bộ website.
 * - escapeHtml / safeUrl: chống XSS khi chèn dữ liệu vào innerHTML
 * - renderMarkdown: trình Markdown an toàn (mọi HTML thô đều bị escape)
 * - setSeo / resetSeo: cập nhật meta, Open Graph, canonical, JSON-LD
 * - postCardHtml / projectCardHtml: render thẻ dùng chung
 */
(() => {
  const root = typeof window !== "undefined" ? window : globalThis;
  if (root.SiteUtils) return;

  /* ---------- Cơ bản ---------- */
  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
  }

  function unescapeAmp(value) {
    return String(value).replace(/&amp;/g, "&");
  }

  /** Chỉ cho phép http(s), mailto, tel, đường dẫn tương đối, #anchor. Chặn javascript:, data:, ... */
  function safeUrl(value) {
    if (typeof value !== "string") return "";
    const raw = value.trim();
    if (!raw) return "";
    const probe = raw.replace(/[\u0000-\u0020\u007f-\u009f]/g, "");
    if (/^(https?:|mailto:|tel:)/i.test(probe)) return raw;
    if (/^[a-z][a-z0-9+.-]*:/i.test(probe)) return "";
    return raw;
  }

  function isExternal(url) {
    return /^(https?:)?\/\//i.test(url) && !url.startsWith(location.origin);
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

  function formatDate(value) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value ?? "");
    return d.toLocaleDateString("vi-VN", { year: "numeric", month: "2-digit", day: "2-digit" });
  }

  function readingTime(text) {
    const words = String(text ?? "").trim().split(/\s+/).filter(Boolean).length;
    return `${Math.max(1, Math.round(words / 200))} phút đọc`;
  }

  function debounce(fn, wait = 180) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), wait);
    };
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch { ok = false; }
      ta.remove();
      return ok;
    }
  }

  /* ---------- Markdown ---------- */
  function inlineMd(text) {
    const codes = [];
    let out = String(text).replace(/`([^`\n]+)`/g, (_, c) => {
      codes.push(`<code>${escapeHtml(c)}</code>`);
      return `\u0000${codes.length - 1}\u0000`;
    });
    out = escapeHtml(out);

    // Ảnh: ![alt](url "title")
    out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;(.*?)&quot;)?\)/g, (m, alt, url, title) => {
      const u = safeUrl(unescapeAmp(url));
      if (!u) return alt;
      return `<img src="${escapeHtml(u)}" alt="${alt}"${title ? ` title="${title}"` : ""} loading="lazy">`;
    });

    // Link: [text](url "title")
    out = out.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;(.*?)&quot;)?\)/g, (m, label, url, title) => {
      const u = safeUrl(unescapeAmp(url));
      if (!u) return label;
      const ext = root.document ? isExternal(u) : /^https?:/i.test(u);
      return `<a href="${escapeHtml(u)}"${title ? ` title="${title}"` : ""}${ext ? ' target="_blank" rel="noopener noreferrer"' : ""}>${label}</a>`;
    });

    // Autolink dạng <https://...>
    out = out.replace(/&lt;(https?:\/\/[^\s&]+(?:&amp;[^\s&]+)*)&gt;/g, (m, url) => {
      const u = unescapeAmp(url);
      return `<a href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer">${url}</a>`;
    });

    out = out
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/__(.+?)__/g, "<strong>$1</strong>")
      .replace(/~~(.+?)~~/g, "<del>$1</del>")
      .replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)(?<!\s)\*(?!\*)/g, "$1<em>$2</em>");

    return out.replace(/\u0000(\d+)\u0000/g, (_, i) => codes[Number(i)]);
  }

  const RE = {
    fence: /^\s*```\s*([\w+#.-]*)\s*$/,
    heading: /^(#{1,4})\s+(.+?)\s*#*\s*$/,
    hr: /^\s*([-*_])(\s*\1){2,}\s*$/,
    quote: /^\s*>\s?(.*)$/,
    list: /^(\s*)([-*+]|\d+[.)])\s+(.*)$/,
    tableSep: /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/
  };

  function splitRow(line) {
    return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
  }

  function parseList(lines, start, indent, ctx) {
    const first = lines[start].match(RE.list);
    const ordered = /\d/.test(first[2]);
    const tag = ordered ? "ol" : "ul";
    let i = start;
    let html = `<${tag}>`;
    while (i < lines.length) {
      const m = lines[i].match(RE.list);
      if (!m) break;
      const curIndent = m[1].replace(/\t/g, "    ").length;
      if (curIndent < indent) break;
      if (curIndent > indent) {
        // danh sách lồng nhau: gắn vào mục cuối
        const [nested, next] = parseList(lines, i, curIndent, ctx);
        html = html.replace(/<\/li>$/, `${nested}</li>`);
        i = next;
        continue;
      }
      if (/\d/.test(m[2]) !== ordered) break;
      let body = m[3];
      let task = "";
      const t = body.match(/^\[([ xX])\]\s+(.*)$/);
      if (t) {
        task = `<input type="checkbox" disabled${t[1] !== " " ? " checked" : ""}> `;
        body = t[2];
      }
      html += `<li${t ? ' class="task"' : ""}>${task}${inlineMd(body)}</li>`;
      i += 1;
    }
    return [`${html}</${tag}>`, i];
  }

  function renderMarkdown(src) {
    const lines = String(src ?? "").replace(/\r\n?/g, "\n").split("\n");
    const headings = [];
    const used = Object.create(null);
    const out = [];
    let i = 0;

    const isBlockStart = (line, next) =>
      RE.fence.test(line) || RE.heading.test(line) || RE.hr.test(line) || RE.quote.test(line) ||
      RE.list.test(line) || (line.includes("|") && next !== undefined && RE.tableSep.test(next));

    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i += 1; continue; }

      // Code block
      const fence = line.match(RE.fence);
      if (fence) {
        const buf = [];
        i += 1;
        while (i < lines.length && !RE.fence.test(lines[i])) { buf.push(lines[i]); i += 1; }
        i += 1;
        const lang = fence[1] ? ` class="language-${escapeHtml(fence[1])}"` : "";
        out.push(
          `<div class="code-block">${fence[1] ? `<span class="code-lang">${escapeHtml(fence[1])}</span>` : ""}` +
          `<button type="button" class="code-copy" data-copy-code aria-label="Sao chép mã">Sao chép</button>` +
          `<pre><code${lang}>${escapeHtml(buf.join("\n"))}</code></pre></div>`
        );
        continue;
      }

      // Heading
      const h = line.match(RE.heading);
      if (h) {
        const level = h[1].length;
        const plain = h[2].replace(/[`*_~]|\[([^\]]*)\]\([^)]*\)/g, "$1");
        let id = slugify(plain) || "muc";
        if (used[id]) { used[id] += 1; id = `${id}-${used[id]}`; } else { used[id] = 1; }
        headings.push({ level, text: plain, id });
        out.push(`<h${level} id="${id}">${inlineMd(h[2])}<a class="anchor" href="#${id}" aria-label="Liên kết tới mục này">#</a></h${level}>`);
        i += 1;
        continue;
      }

      // Đường kẻ ngang
      if (RE.hr.test(line)) { out.push("<hr>"); i += 1; continue; }

      // Blockquote
      if (RE.quote.test(line)) {
        const buf = [];
        while (i < lines.length && RE.quote.test(lines[i])) { buf.push(lines[i].match(RE.quote)[1]); i += 1; }
        out.push(`<blockquote>${renderMarkdown(buf.join("\n")).html}</blockquote>`);
        continue;
      }

      // Bảng
      if (line.includes("|") && i + 1 < lines.length && RE.tableSep.test(lines[i + 1])) {
        const head = splitRow(line);
        const aligns = splitRow(lines[i + 1]).map((c) =>
          /^:-+:$/.test(c) ? "center" : /-+:$/.test(c) ? "right" : /^:-+/.test(c) ? "left" : "");
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes("|")) { rows.push(splitRow(lines[i])); i += 1; }
        const cell = (tag, c, idx) => `<${tag}${aligns[idx] ? ` style="text-align:${aligns[idx]}"` : ""}>${inlineMd(c)}</${tag}>`;
        out.push(
          `<div class="table-wrap"><table><thead><tr>${head.map((c, k) => cell("th", c, k)).join("")}</tr></thead>` +
          `<tbody>${rows.map((r) => `<tr>${head.map((_, k) => cell("td", r[k] ?? "", k)).join("")}</tr>`).join("")}</tbody></table></div>`
        );
        continue;
      }

      // Danh sách
      if (RE.list.test(line)) {
        const indent = line.match(RE.list)[1].replace(/\t/g, "    ").length;
        const [html, next] = parseList(lines, i, indent, {});
        out.push(html);
        i = next;
        continue;
      }

      // Đoạn văn
      const buf = [line];
      i += 1;
      while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i], lines[i + 1])) { buf.push(lines[i]); i += 1; }
      out.push(`<p>${buf.map((l) => inlineMd(l.trim())).join("<br>")}</p>`);
    }

    return { html: out.join("\n"), headings };
  }

  /* ---------- Thực thi <script> trong nội dung HTML ---------- */
  /**
   * Trình duyệt KHÔNG BAO GIỜ chạy thẻ <script> được chèn bằng innerHTML
   * (quy tắc của chuẩn HTML: script do parser chèn qua innerHTML bị đánh dấu
   * "already started"). Hàm này tạo lại từng thẻ script để trình duyệt thực thi.
   * - Giữ nguyên mọi thuộc tính (kể cả type="module").
   * - Script có src: nạp lần lượt theo thứ tự xuất hiện (await onload).
   * - Script inline: chèn lại textContent (classic chạy đồng bộ, module chạy defer).
   * CHỈ dùng cho nội dung do admin soạn (contentType "html") — về bản chất đây là
   * việc cho phép chạy JS tùy ý từ nội dung bài viết.
   */
  async function execContentScripts(container) {
    if (!container || !root.document) return;
    const scripts = Array.from(container.querySelectorAll("script"));
    for (const old of scripts) {
      const fresh = document.createElement("script");
      for (const attr of old.attributes) fresh.setAttribute(attr.name, attr.value);
      if (old.src) {
        const loaded = new Promise((resolve, reject) => {
          fresh.onload = resolve;
          fresh.onerror = () => reject(new Error("Không tải được script: " + fresh.src));
        });
        old.replaceWith(fresh);
        try { await loaded; } catch (err) { console.error(err); }
      } else {
        fresh.textContent = old.textContent;
        old.replaceWith(fresh);
      }
    }
  }

  /* ---------- SEO ---------- */
  function getConfig() { return root.SITE_CONFIG || {}; }

  function siteOrigin() {
    const cfg = String(getConfig().siteUrl || "").trim().replace(/\/+$/, "");
    return /^https?:\/\//i.test(cfg) ? cfg : location.origin;
  }

  function absUrl(path) {
    if (!path) return "";
    if (/^https?:\/\//i.test(path)) return path;
    return siteOrigin() + (path.startsWith("/") ? path : `/${path}`);
  }

  function upsertMeta(attr, key, content) {
    if (content == null || content === "") return;
    let el = document.head.querySelector(`meta[${attr}="${key}"]`);
    if (!el) {
      el = document.createElement("meta");
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute("content", content);
  }

  function upsertLink(rel, href) {
    if (!href) return;
    let el = document.head.querySelector(`link[rel="${rel}"]`);
    if (!el) {
      el = document.createElement("link");
      el.rel = rel;
      document.head.appendChild(el);
    }
    el.href = href;
  }

  function setJsonLd(data) {
    let el = document.getElementById("seo-jsonld");
    if (!data) { el?.remove(); return; }
    if (!el) {
      el = document.createElement("script");
      el.id = "seo-jsonld";
      el.type = "application/ld+json";
      document.head.appendChild(el);
    }
    el.textContent = JSON.stringify(data);
  }

  /**
   * setSeo({ title, description, image, url, type, published, modified, tags, noindex })
   * `title` là tiêu đề đầy đủ hiển thị trên tab.
   */
  function setSeo(opts = {}) {
    const cfg = getConfig();
    const title = opts.title || document.title;
    const description = opts.description ||
      document.querySelector('meta[name="description"]')?.content || cfg.description || "";
    const image = absUrl(opts.image || cfg.ogImage || cfg.logoUrl || "");
    const url = absUrl(opts.url || (location.pathname + location.search));
    const type = opts.type || "website";

    if (opts.title) document.title = title;
    upsertMeta("name", "description", description);
    upsertMeta("property", "og:site_name", cfg.websiteName);
    upsertMeta("property", "og:title", title);
    upsertMeta("property", "og:description", description);
    upsertMeta("property", "og:type", type);
    upsertMeta("property", "og:url", url);
    upsertMeta("property", "og:image", image);
    upsertMeta("property", "og:locale", "vi_VN");
    upsertMeta("name", "twitter:card", image ? "summary_large_image" : "summary");
    upsertMeta("name", "twitter:title", title);
    upsertMeta("name", "twitter:description", description);
    upsertMeta("name", "twitter:image", image);
    if (cfg.twitterUsername) upsertMeta("name", "twitter:site", `@${cfg.twitterUsername}`);
    if (cfg.theme?.accent) upsertMeta("name", "theme-color", cfg.theme.accent);
    upsertMeta("name", "robots", opts.noindex ? "noindex" : "index, follow");
    upsertLink("canonical", url);

    if (type === "article") {
      setJsonLd({
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: title,
        description,
        image: image ? [image] : undefined,
        datePublished: opts.published,
        dateModified: opts.modified || opts.published,
        keywords: Array.isArray(opts.tags) ? opts.tags.join(", ") : undefined,
        author: { "@type": "Person", name: cfg.author || cfg.websiteName },
        mainEntityOfPage: url
      });
    } else {
      setJsonLd(null);
    }
  }

  const resetSeo = () => setSeo({});

  if (root.document) {
    document.addEventListener("spa-navigated", resetSeo);
    document.addEventListener("site-config-loaded", resetSeo);

    // Nút "Sao chép" trong khối code
    document.addEventListener("click", async (e) => {
      const btn = e.target instanceof Element ? e.target.closest("[data-copy-code]") : null;
      if (!btn) return;
      const code = btn.parentElement?.querySelector("pre code")?.textContent || "";
      const ok = await copyText(code);
      btn.textContent = ok ? "Đã chép" : "Lỗi";
      setTimeout(() => { btn.textContent = "Sao chép"; }, 1600);
    });
  }

  /* ---------- Dữ liệu bài viết / dự án ---------- */
  function visiblePosts(posts) {
    return (Array.isArray(posts) ? posts : [])
      .filter((p) => p && p.slug && !p.draft)
      .sort((a, b) =>
        (Number(!!b.pinned) - Number(!!a.pinned)) ||
        (new Date(b.date).getTime() || 0) - (new Date(a.date).getTime() || 0));
  }

  function tagLink(tag) {
    return `<a class="tag" href="/blog.html?tag=${encodeURIComponent(tag)}">${escapeHtml(tag)}</a>`;
  }

  function postCardHtml(p) {
    const cover = safeUrl(p.cover || "");
    const read = p.readTime || (p.content ? readingTime(p.content) : "");
    const meta = [formatDate(p.date), read].filter(Boolean).map(escapeHtml).join(" · ");
    return `
      <article class="card">
        ${cover ? `<img class="card-cover" src="${escapeHtml(cover)}" alt="${escapeHtml(p.title || '')}" loading="lazy">` : ""}
        <div class="meta">${meta}</div>
        <h3><a href="/post.html?slug=${encodeURIComponent(p.slug)}">${escapeHtml(p.title)}</a></h3>
        <p>${escapeHtml(p.excerpt || "")}</p>
        <div class="tags">${(p.tags || []).map(tagLink).join("")}</div>
      </article>`;
  }

  function projectCardHtml(pr) {
    const image = safeUrl(pr.image || "");
    const demo = safeUrl(pr.demoUrl || "");
    const gh = safeUrl(pr.githubUrl || "");
    const hasDemo = demo && demo !== "#";
    const buttons = [
      hasDemo ? `<a href="${escapeHtml(demo)}"${isExternal(demo) ? ' target="_blank" rel="noopener noreferrer"' : ""} class="btn btn-outline">Demo</a>` : "",
      gh ? `<a href="${escapeHtml(gh)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline">GitHub</a>` : ""
    ].join("");
    return `
      <article class="card">
        ${image ? `<img class="card-cover" src="${escapeHtml(image)}" alt="${escapeHtml(pr.title || '')}" loading="lazy">` : ""}
        <h3>${escapeHtml(pr.title)}</h3>
        <p>${escapeHtml(pr.description || "")}</p>
        <div class="tags">${(pr.tags || []).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}</div>
        ${buttons ? `<div class="btn-group" style="margin-top:8px">${buttons}</div>` : ""}
      </article>`;
  }

  /* ---------- Dữ liệu cục bộ (fallback khi không có backend) ---------- */
  async function fetchLocalJson(path) {
    const res = await fetch(path, { cache: "no-store" });
    if (!res.ok) throw new Error(`Không tải được ${path}: HTTP ${res.status}`);
    return res.json();
  }

  async function loadPostsFromLocal() {
    const data = await fetchLocalJson("/assets/context/posts.json");
    return visiblePosts(data);
  }

  async function loadProjectsFromLocal() {
    const data = await fetchLocalJson("/assets/context/projects.json");
    return (Array.isArray(data) ? data : []).filter((p) => p && p.title && !p.draft);
  }

  /** Đợi api.js (được nạp động) rồi mới lấy dữ liệu, để chế độ Backend hoạt động cả ở lần tải đầu tiên. */
  function whenApi() {
    if (root.SiteAPI) return Promise.resolve(root.SiteAPI);
    return new Promise((resolve) => {
      let tries = 0;
      const timer = setInterval(() => {
        if (root.SiteAPI || ++tries > 60) {
          clearInterval(timer);
          resolve(root.SiteAPI || null);
        }
      }, 25);
    });
  }

  async function loadFromBackend(kind) {
    const apiObj = await whenApi();
    if (!apiObj) throw new Error("Backend API chưa sẵn sàng.");
    if (kind === "posts") return apiObj.getPosts();
    if (kind === "projects") return apiObj.getProjects();
    throw new Error(`Không rõ loại dữ liệu: ${kind}`);
  }

  const loadPosts = async () => {
    try { return visiblePosts(await loadFromBackend("posts")); } catch { return loadPostsFromLocal(); }
  };
  const loadProjects = async () => {
    try {
      const list = await loadFromBackend("projects");
      return (Array.isArray(list) ? list : []).filter((p) => p && p.title && !p.draft);
    } catch { return loadProjectsFromLocal(); }
  };
  const fold = (v) =>
    String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

  function backendErrorHtml(err) {
    const msg = err?.message || "Không tải được dữ liệu.";
    return `<div class="state-box error m3-backend-error">
      <span class="material-symbols-outlined" aria-hidden="true">error</span>
      <h3>Lỗi tải dữ liệu</h3>
      <p>${escapeHtml(msg)}</p>
      <div class="m3-row" style="justify-content:center;margin-top:6px">
        <button type="button" class="btn btn-primary" data-open-side-sheet="m3-settings-sheet">
          <span class="material-symbols-outlined icon-sm">settings</span>Cấu hình Backend
        </button>
        <button type="button" class="btn btn-outline" onclick="location.reload()">
          <span class="material-symbols-outlined icon-sm">refresh</span>Thử lại
        </button>
      </div>
    </div>`;
  }

  function stateHtml(kind, message, actionHtml = "") {
    const icon = kind === "error" ? "error" : "search_off";
    return `<div class="state-box ${kind}"><span class="material-symbols-outlined" aria-hidden="true">${icon}</span><p>${escapeHtml(message)}</p>${actionHtml}</div>`;
  }

  function skeletonCards(n = 3) {
    return Array.from({ length: n }, () => '<div class="card skeleton" aria-hidden="true"><i></i><i></i><i></i></div>').join("");
  }

  const api = {
    escapeHtml, safeUrl, isExternal, slugify, formatDate, readingTime, debounce, copyText,
    renderMarkdown, execContentScripts, setSeo, resetSeo, absUrl, visiblePosts, postCardHtml, projectCardHtml,
    stateHtml, backendErrorHtml, skeletonCards, whenApi, loadPosts, loadProjects, fold
  };
  root.SiteUtils = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();