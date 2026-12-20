class SiteNavbar extends HTMLElement {
  connectedCallback() {
    const savedTheme = localStorage.getItem("theme");
    if (savedTheme === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    }

    this.render(window.SITE_CONFIG || {});

    this._onUpdate = () => this.render(window.SITE_CONFIG || {});
    document.addEventListener("site-config-loaded", this._onUpdate);
    document.addEventListener("spa-navigated", this._onUpdate);
    document.addEventListener("site-auth-changed", this._onUpdate);
  }

  disconnectedCallback() {
    if (this._onUpdate) {
      document.removeEventListener("site-config-loaded", this._onUpdate);
      document.removeEventListener("spa-navigated", this._onUpdate);
      document.removeEventListener("site-auth-changed", this._onUpdate);
    }
  }

  render(config) {
    const siteName = (config.websiteName || this.getAttribute("site-name") || "Abc's Noob").trim();
    const initial = siteName ? siteName.charAt(0).toUpperCase() : "A";
    const logoUrl = typeof config.logoUrl === "string" ? config.logoUrl.trim() : "";
    const esc = window.SiteUtils?.escapeHtml || ((v) => String(v ?? ""));
    const navItems = Array.isArray(config.navLinks) ? [...config.navLinks] : [];

    // Custom Page từ backend có "nav": true sẽ tự động xuất hiện trong menu
    const navPages = (Array.isArray(config.pages) ? config.pages : [])
      .filter((p) => p.nav)
      .sort((a, b) => (typeof a.navOrder === "number" ? a.navOrder : 1e9) - (typeof b.navOrder === "number" ? b.navOrder : 1e9));
    for (const p of navPages) {
      const item = { href: `/page.html?slug=${encodeURIComponent(p.slug)}`, label: p.navLabel || p.title || p.slug };
      if (typeof p.navOrder === "number") navItems.splice(Math.min(p.navOrder, navItems.length), 0, item);
      else navItems.push(item);
    }

    const currentPath = window.location.pathname;
    const currentFull = currentPath + window.location.search;
    const isDarkMode = document.documentElement.getAttribute("data-theme") === "dark";
    const user = window.SiteAPI?.getCurrentUser?.();

    const brandIconHtml = logoUrl
      ? `<img class="brand-logo" src="${esc(logoUrl)}" alt="${esc(siteName)}">`
      : `<span class="brand-badge">${esc(initial)}</span>`;

    const linksHtml = navItems
      .map((item) => {
        const href = String(item.href || "");
        const isActive = href.includes("?")
          ? currentFull === href
          : currentPath === href ||
            (href === "/" && (currentPath === "/" || currentPath.endsWith("/index.html")));
        const safeHref = window.SiteUtils?.safeUrl(href) || "#";
        return `<li><a href="${esc(safeHref)}" class="${isActive ? "active" : ""}"${isActive ? ' aria-current="page"' : ""}>${esc(item.label)}</a></li>`;
      })
      .join("");

    const authHtml = user
      ? `<button class="m3-user-chip" type="button" data-open-side-sheet="m3-settings-sheet" title="Tài khoản ${esc(user.displayName)}">
           <span class="m3-avatar m3-avatar--sm">${esc((user.displayName || user.username || "?").charAt(0).toUpperCase())}</span>
           <span class="m3-user-name">${esc(user.displayName || user.username)}</span>
         </button>`
      : `<button class="btn btn-tonal" type="button" data-open-auth="login" style="min-height:36px;padding:0 14px;font-size:0.84rem">
           <span class="material-symbols-outlined icon-sm" aria-hidden="true">login</span>Đăng nhập
         </button>`;

    this.innerHTML = `
      <a class="skip-link" href="#main">Bỏ qua tới nội dung</a>
      <header class="navbar">
        <div class="container navbar-inner">
          <a href="/" class="brand">
            ${brandIconHtml}
            <span>${esc(siteName)}</span>
          </a>
          <ul class="nav-links" id="nav-links">${linksHtml}</ul>
          <div class="nav-actions">
            ${authHtml}
            <button class="icon-btn" type="button" data-action="theme-toggle" aria-label="Đổi giao diện">
              <span class="material-symbols-outlined" aria-hidden="true">${isDarkMode ? "light_mode" : "dark_mode"}</span>
            </button>
            <button class="icon-btn menu-toggle" type="button" data-action="menu-toggle" aria-label="Mở menu" aria-controls="nav-links" aria-expanded="false">
              <span class="material-symbols-outlined" aria-hidden="true">menu</span>
            </button>
          </div>
        </div>
      </header>
    `;

    this.querySelector(".brand-logo")?.addEventListener("error", (e) => {
      const badge = document.createElement("span");
      badge.className = "brand-badge";
      badge.textContent = initial;
      e.target.replaceWith(badge);
    }, { once: true });

    const themeBtnIcon = this.querySelector('[data-action="theme-toggle"] .material-symbols-outlined');
    this.querySelector('[data-action="theme-toggle"]')?.addEventListener("click", () => {
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      if (isDark) {
        document.documentElement.removeAttribute("data-theme");
        localStorage.setItem("theme", "light");
        if (themeBtnIcon) themeBtnIcon.textContent = "dark_mode";
      } else {
        document.documentElement.setAttribute("data-theme", "dark");
        localStorage.setItem("theme", "dark");
        if (themeBtnIcon) themeBtnIcon.textContent = "light_mode";
      }
    });

    const menuBtn = this.querySelector('[data-action="menu-toggle"]');
    const menuBtnIcon = menuBtn?.querySelector('.material-symbols-outlined');
    menuBtn?.addEventListener("click", () => {
      const navLinks = this.querySelector("#nav-links");
      const isOpen = navLinks?.classList.toggle("open");
      if (menuBtn) menuBtn.setAttribute("aria-expanded", String(isOpen));
      if (menuBtnIcon) menuBtnIcon.textContent = isOpen ? "close" : "menu";
    });
  }
}

if (!customElements.get("site-navbar")) {
  customElements.define("site-navbar", SiteNavbar);
}
