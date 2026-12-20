class SiteFooter extends HTMLElement {
  connectedCallback() {
    this.render(window.SITE_CONFIG || {});

    this._onConfigLoaded = (e) => this.render(e.detail || {});
    document.addEventListener("site-config-loaded", this._onConfigLoaded);
  }

  disconnectedCallback() {
    if (this._onConfigLoaded) {
      document.removeEventListener("site-config-loaded", this._onConfigLoaded);
    }
  }

  render(config) {
    const year = new Date().getFullYear();
    const siteName = (config.websiteName || this.getAttribute("site-name") || "").trim();
    const esc = window.SiteUtils?.escapeHtml || ((v) => String(v ?? ""));
    const links = [];

    if (config.githubUsername) {
      links.push(`<a href="https://github.com/${encodeURIComponent(config.githubUsername)}" target="_blank" rel="noopener">GitHub</a>`);
    }
    if (config.twitterUsername) {
      links.push(`<a href="https://x.com/${encodeURIComponent(config.twitterUsername)}" target="_blank" rel="noopener">X (Twitter)</a>`);
    }
    // Custom Page có "footer": true
    for (const p of Array.isArray(config.pages) ? config.pages : []) {
      if (p.footer) {
        links.push(`<a href="/page.html?slug=${encodeURIComponent(p.slug)}">${esc(p.navLabel || p.title || p.slug)}</a>`);
      }
    }
    links.push(`<a href="/contact.html">Liên hệ</a>`);
    links.push(`<a href="/noobie-admin/">Quản trị</a>`);
    if (config.rss !== false) links.push(`<a href="/feed.xml">RSS</a>`);

    this.innerHTML = `
      <footer class="footer">
        <div class="container footer-inner">
          <div>© ${year} ${siteName ? `<span>${esc(siteName)}</span>. ` : ""}Built with HTML, CSS &amp; JS. It's Open-source. Get one: <a href="https://github.com/abcsnoob/noobiecms">GitHub</a></div>
          <div class="footer-links">${links.join("")}</div>
        </div>
      </footer>
    `;
  }
}

if (!customElements.get("site-footer")) {
  customElements.define("site-footer", SiteFooter);
}
