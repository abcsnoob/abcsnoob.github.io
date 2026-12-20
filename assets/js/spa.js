(() => {
  if (window.__spaInitialized) return;
  window.__spaInitialized = true;

  const IGNORED_SCRIPT_PATTERNS = [
    "/assets/components/navbar.js",
    "/assets/components/footer.js",
    "/assets/js/titleupdater.js",
    "/assets/js/utils.js",
    "/assets/js/pull-to-refresh.js",
    "/assets/js/spa.js"
  ];

  let activeController = null;

  function isInternalNavigableLink(anchor) {
    if (!anchor || !anchor.href) return false;
    if (anchor.hasAttribute("download")) return false;
    if (anchor.target && anchor.target !== "_self") return false;
    const rawHref = anchor.getAttribute("href") || "";
    if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) {
      return false;
    }

    let url;
    try {
      url = new URL(anchor.href, window.location.href);
    } catch {
      return false;
    }
    if (url.origin !== window.location.origin) return false;
    if (url.pathname.startsWith("/__noobie-admin")) return false;
    if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) {
      return false;
    }
    return true;
  }

  function runPageScripts(parsedDoc) {
    const scripts = parsedDoc.querySelectorAll("body script");
    for (const oldScript of scripts) {
      const src = oldScript.getAttribute("src");
      if (src) {
        if (IGNORED_SCRIPT_PATTERNS.some((p) => src.includes(p))) continue;
        const script = document.createElement("script");
        script.src = src;
        document.body.appendChild(script);
        script.remove();
        continue;
      }

      const code = oldScript.textContent?.trim();
      if (!code) continue;

      const script = document.createElement("script");
      // Wrap in IIFE so top-level let/const declarations don't collide across SPA navigations
      script.textContent = `(() => {\n${code}\n})();`;
      document.body.appendChild(script);
      script.remove();
    }
  }

  function updateDocumentMeta(parsedDoc) {
    const nextPage = parsedDoc.body?.dataset?.page || "Trang chủ";
    document.body.dataset.page = nextPage;

    const siteName =
      typeof window.SITE_CONFIG?.websiteName === "string"
        ? window.SITE_CONFIG.websiteName.trim()
        : "";
    if (siteName) {
      document.title = nextPage ? `${siteName} - ${nextPage}` : siteName;
    } else if (parsedDoc.title) {
      document.title = parsedDoc.title;
    }

    const nextDesc = parsedDoc.querySelector('meta[name="description"]')?.getAttribute("content");
    if (nextDesc) {
      let descEl = document.querySelector('meta[name="description"]');
      if (!descEl) {
        descEl = document.createElement("meta");
        descEl.name = "description";
        document.head.appendChild(descEl);
      }
      descEl.content = nextDesc;
    }
  }

  async function renderUrl(url, { pushState = false, scrollToTop = true, reloadConfig = false } = {}) {
    if (activeController) {
      activeController.abort();
    }
    activeController = new AbortController();
    const { signal } = activeController;

    const mainEl = document.querySelector("main");
    if (!mainEl) {
      window.location.href = url;
      return;
    }

    window.startTopProgress?.();
    try {
      const configPromise =
        reloadConfig && typeof window.reloadSiteConfig === "function"
          ? window.reloadSiteConfig()
          : Promise.resolve(window.SITE_CONFIG || {});

      const response = await fetch(url, {
        cache: "no-store",
        signal,
        headers: { "X-Requested-With": "SPA" }
      });

      if (!response.ok && response.status !== 404) {
        throw new Error(`Không tải được trang: HTTP ${response.status}`);
      }

      const html = await response.text();
      const parsedDoc = new DOMParser().parseFromString(html, "text/html");
      const nextMain = parsedDoc.querySelector("main");
      if (!nextMain) {
        throw new Error("Không tìm thấy thẻ <main> trong trang đích.");
      }

      await configPromise;

      if (pushState) {
        window.history.pushState({ spa: true }, "", url);
      }

      mainEl.replaceWith(nextMain);
      updateDocumentMeta(parsedDoc);
      document.dispatchEvent(new CustomEvent("spa-navigated", { detail: { url } }));
      runPageScripts(parsedDoc);

      if (scrollToTop) {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    } finally {
      window.finishTopProgress?.();
    }
  }

  window.spaNavigate = async (url, options = {}) => {
    try {
      await renderUrl(url, { pushState: true, scrollToTop: true, ...options });
    } catch (err) {
      if (err?.name === "AbortError") return;
      console.error("SPA navigation failed, fallback to reload:", err);
      window.location.href = url;
    }
  };

  window.spaRefresh = async () => {
    const start = performance.now();
    try {
      await renderUrl(window.location.href, {
        pushState: false,
        scrollToTop: false,
        reloadConfig: true
      });
    } catch (err) {
      if (err?.name !== "AbortError") {
        console.error("SPA refresh failed:", err);
      }
    }
    const elapsed = performance.now() - start;
    const minDuration = 520;
    if (elapsed < minDuration) {
      await new Promise((resolve) => setTimeout(resolve, minDuration - elapsed));
    }
  };

  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    const anchor = e.target instanceof Element ? e.target.closest("a") : null;
    if (!isInternalNavigableLink(anchor)) return;

    e.preventDefault();
    window.spaNavigate(anchor.href);
  });

  window.addEventListener("popstate", () => {
    renderUrl(window.location.href, { pushState: false, scrollToTop: true }).catch((err) => {
      if (err?.name !== "AbortError") {
        console.error("SPA popstate failed:", err);
      }
    });
  });
})();
