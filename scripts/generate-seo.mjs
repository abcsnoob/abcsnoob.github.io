#!/usr/bin/env node
/**
 * Tạo các file SEO tĩnh từ assets/context/*:
 *   sitemap.xml, feed.xml (RSS), robots.txt
 *   share/posts/<slug>.html, share/pages/<slug>.html  (trang có sẵn thẻ Open Graph để link preview
 *   trên Facebook/Zalo/Discord/X hiển thị đúng; người dùng thật được chuyển tới trang chính)
 *
 * Cách dùng:  node scripts/generate-seo.mjs
 * Cần đặt "siteUrl" trong assets/context/config.jsonc (ví dụ "https://ten-ban.pages.dev").
 */
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CTX = join(ROOT, "assets/context");

function stripJsonc(text) {
  const t = text.replace(/^\uFEFF/, "");
  const noComments = t.replace(/\\"|"(?:\\"|[^"])*"|(\/\/.*|\/\*[\s\S]*?\*\/)/g, (m, c) => (c ? "" : m));
  return noComments.replace(/\\"|"(?:\\"|[^"])*"|(,\s*(?=[}\]]))/g, (m, c) => (c ? "" : m));
}
const readJson = async (file, fallback) => {
  try { return JSON.parse(stripJsonc(await readFile(file, "utf8"))); } catch { return fallback; }
};
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const config = await readJson(join(CTX, "config.jsonc"), {});
const posts = (await readJson(join(CTX, "posts.json"), [])).filter((p) => p?.slug && !p.draft);
const pagesRaw = await readJson(join(CTX, config.pagesFile ? config.pagesFile.replace(/^\//, "") : "pages.json"), []);
const pages = (Array.isArray(pagesRaw) ? pagesRaw : pagesRaw.pages || [])
  .filter((p) => p?.slug && /^[a-z0-9][a-z0-9_-]*$/i.test(p.slug) && !p.draft);

const site = String(config.siteUrl || "").replace(/\/+$/, "");
if (!/^https?:\/\//.test(site)) {
  console.error('Thiếu "siteUrl" hợp lệ trong assets/context/config.jsonc (ví dụ "https://example.com").');
  process.exit(1);
}
const name = config.websiteName || "Website";
const desc = config.description || "";
const image = (() => {
  const i = config.ogImage || config.logoUrl || "";
  return i ? (/^https?:/.test(i) ? i : site + (i.startsWith("/") ? i : "/" + i)) : "";
})();

const postUrl = (p) => `${site}/post.html?slug=${encodeURIComponent(p.slug)}`;
const pageUrl = (p) => `${site}/page.html?slug=${encodeURIComponent(p.slug)}`;
const iso = (d) => { const x = new Date(d); return Number.isNaN(x.getTime()) ? "" : x.toISOString().slice(0, 10); };

/* ---- sitemap.xml ---- */
const urls = [
  ...["/", "/blog.html", "/projects.html", "/about.html", "/contact.html"].map((p) => ({ loc: site + p })),
  ...pages.filter((p) => !p.noindex).map((p) => ({ loc: pageUrl(p), lastmod: iso(p.updated) })),
  ...posts.map((p) => ({ loc: postUrl(p), lastmod: iso(p.updated || p.date) }))
];
await writeFile(join(ROOT, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map((u) => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}</url>`).join("\n") +
  `\n</urlset>\n`);

/* ---- feed.xml (RSS 2.0) ---- */
const sorted = [...posts].sort((a, b) => new Date(b.date) - new Date(a.date));
const rfc = (d) => { const x = new Date(d); return Number.isNaN(x.getTime()) ? "" : x.toUTCString(); };
await writeFile(join(ROOT, "feed.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n` +
  `  <title>${esc(name)}</title>\n  <link>${esc(site)}/</link>\n  <description>${esc(desc)}</description>\n  <language>vi</language>\n` +
  `  <atom:link href="${esc(site)}/feed.xml" rel="self" type="application/rss+xml"/>\n` +
  sorted.map((p) =>
    `  <item>\n    <title>${esc(p.title)}</title>\n    <link>${esc(postUrl(p))}</link>\n    <guid isPermaLink="true">${esc(postUrl(p))}</guid>\n` +
    `    ${rfc(p.date) ? `<pubDate>${rfc(p.date)}</pubDate>\n    ` : ""}<description>${esc(p.excerpt || "")}</description>\n` +
    (p.tags || []).map((t) => `    <category>${esc(t)}</category>\n`).join("") + `  </item>`
  ).join("\n") + `\n</channel>\n</rss>\n`);

/* ---- robots.txt ---- */
await writeFile(join(ROOT, "robots.txt"), `User-agent: *\nAllow: /\nDisallow: /share/\n\nSitemap: ${site}/sitemap.xml\n`);

/* ---- trang chia sẻ có Open Graph ---- */
function shareHtml({ title, description, target, img, type, published }) {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="noindex">
  <link rel="canonical" href="${esc(target)}">
  <meta property="og:site_name" content="${esc(name)}">
  <meta property="og:type" content="${type}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(target)}">
  ${img ? `<meta property="og:image" content="${esc(img)}">` : ""}
  ${published ? `<meta property="article:published_time" content="${esc(published)}">` : ""}
  <meta name="twitter:card" content="${img ? "summary_large_image" : "summary"}">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  ${img ? `<meta name="twitter:image" content="${esc(img)}">` : ""}
  <script>location.replace(${JSON.stringify(target)});</script>
</head>
<body>
  <p><a href="${esc(target)}">${esc(title)}</a></p>
</body>
</html>
`;
}
const abs = (u) => (!u ? image : /^https?:/.test(u) ? u : site + (u.startsWith("/") ? u : "/" + u));
await rm(join(ROOT, "share"), { recursive: true, force: true });
await mkdir(join(ROOT, "share/posts"), { recursive: true });
await mkdir(join(ROOT, "share/pages"), { recursive: true });
for (const p of posts) {
  await writeFile(join(ROOT, "share/posts", `${p.slug}.html`), shareHtml({
    title: `${name} - ${p.title}`, description: p.excerpt || desc, target: postUrl(p),
    img: abs(p.cover), type: "article", published: p.date
  }));
}
for (const p of pages) {
  await writeFile(join(ROOT, "share/pages", `${p.slug}.html`), shareHtml({
    title: `${name} - ${p.title || p.slug}`, description: p.description || desc, target: pageUrl(p),
    img: abs(p.image), type: "website"
  }));
}

console.log(`Đã tạo: sitemap.xml (${urls.length} URL), feed.xml (${sorted.length} bài), robots.txt, share/ (${posts.length + pages.length} trang)`);
