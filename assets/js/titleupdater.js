const MD3_LIB_URL = "https://cdn.jsdelivr.net/npm/@material/material-color-utilities/+esm";

// Ensure M3 Expressive CSS & scripts are injected immediately
if (!document.querySelector('link[href="/assets/css/m3-components.css"]')) {
  const m3Css = document.createElement("link");
  m3Css.rel = "stylesheet";
  m3Css.href = "/assets/css/m3-components.css";
  document.head.appendChild(m3Css);
}

for (const src of [
  "/assets/js/m3-loading.js",
  "/assets/js/api.js",
  "/assets/js/m3-ui.js",
  "/assets/js/spa.js",
  "/assets/js/pull-to-refresh.js"
]) {
  if (!document.querySelector(`script[src="${src}"]`)) {
    const script = document.createElement("script");
    script.src = src;
    script.defer = true;
    document.head.appendChild(script);
  }
}

function stripJsonc(text) {
  const cleanText = text.replace(/^\uFEFF/, "");
  const withoutComments = cleanText.replace(
    /\\"|"(?:\\"|[^"])*"|(\/\/.*|\/\*[\s\S]*?\*\/)/g,
    (match, comment) => (comment ? "" : match)
  );
  return withoutComments.replace(
    /\\"|"(?:\\"|[^"])*"|(,\s*(?=[}\]]))/g,
    (match, trailingComma) => (trailingComma ? "" : match)
  );
}

async function waitForGlobal(name, maxWaitMs = 2000) {
  if (window[name]) return window[name];
  const started = performance.now();
  return new Promise((resolve) => {
    const timer = setInterval(() => {
      if (window[name] || performance.now() - started >= maxWaitMs) {
        clearInterval(timer);
        resolve(window[name] || null);
      }
    }, 20);
  });
}

async function loadSiteConfig(url = "/assets/context/config.jsonc") {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Không tải được config: HTTP ${response.status}`);
  }
  const config = JSON.parse(stripJsonc(await response.text()));
  config.pages = [];
  window.SITE_CONFIG = config;

  // Fetch remote config & custom pages from backend (nếu có)
  const api = await waitForGlobal("SiteAPI");
  if (api) {
    try {
      const [remoteCfg, pages] = await Promise.all([
        api.getRemoteConfig().catch(() => null),
        api.getPages().catch(() => null)
      ]);
      if (remoteCfg && typeof remoteCfg === "object") {
        for (const k of ["websiteName", "tagline", "description", "author", "email", "githubUsername", "twitterUsername"]) {
          if (remoteCfg[k]) config[k] = remoteCfg[k];
        }
        if (remoteCfg.theme?.accent) {
          config.theme = { ...(config.theme || {}), accent: remoteCfg.theme.accent };
        }
        config.hasUsers = remoteCfg.hasUsers;
      }
      if (Array.isArray(pages)) {
        config.pages = pages.filter(
          (p) => p && typeof p.slug === "string" && /^[a-z0-9][a-z0-9_-]*$/i.test(p.slug) && !p.draft
        );
      }
      config.backendConnected = Boolean(remoteCfg || Array.isArray(pages));
    } catch {
      config.backendConnected = false;
    }
    // Restore auth session in background
    api.whenAuthReady?.().catch(() => {});
  }

  return config;
}

function buildMd3CssBlock(selector, scheme, hexFromArgb) {
  const primary = hexFromArgb(scheme.primary);
  const onPrimary = hexFromArgb(scheme.onPrimary);
  const primaryContainer = hexFromArgb(scheme.primaryContainer);
  const onPrimaryContainer = hexFromArgb(scheme.onPrimaryContainer);
  const secondary = hexFromArgb(scheme.secondary);
  const onSecondary = hexFromArgb(scheme.onSecondary);
  const secondaryContainer = hexFromArgb(scheme.secondaryContainer);
  const onSecondaryContainer = hexFromArgb(scheme.onSecondaryContainer);
  const tertiary = hexFromArgb(scheme.tertiary);
  const onTertiary = hexFromArgb(scheme.onTertiary);
  const tertiaryContainer = hexFromArgb(scheme.tertiaryContainer);
  const onTertiaryContainer = hexFromArgb(scheme.onTertiaryContainer);
  const background = hexFromArgb(scheme.background);
  const onBackground = hexFromArgb(scheme.onBackground);
  const surface = hexFromArgb(scheme.surface);
  const onSurface = hexFromArgb(scheme.onSurface);
  const surfaceVariant = hexFromArgb(scheme.surfaceVariant);
  const onSurfaceVariant = hexFromArgb(scheme.onSurfaceVariant);
  const outline = hexFromArgb(scheme.outline);
  const outlineVariant = hexFromArgb(scheme.outlineVariant);
  const inverseSurface = hexFromArgb(scheme.inverseSurface);
  const inverseOnSurface = hexFromArgb(scheme.inverseOnSurface);
  const inversePrimary = hexFromArgb(scheme.inversePrimary);

  return `${selector} {
  --primary: ${primary};
  --on-primary: ${onPrimary};
  --primary-container: ${primaryContainer};
  --on-primary-container: ${onPrimaryContainer};
  --secondary: ${secondary};
  --on-secondary: ${onSecondary};
  --secondary-container: ${secondaryContainer};
  --on-secondary-container: ${onSecondaryContainer};
  --tertiary: ${tertiary};
  --on-tertiary: ${onTertiary};
  --tertiary-container: ${tertiaryContainer};
  --on-tertiary-container: ${onTertiaryContainer};
  --background: ${background};
  --on-background: ${onBackground};
  --surface: ${surface};
  --on-surface: ${onSurface};
  --surface-variant: ${surfaceVariant};
  --on-surface-variant: ${onSurfaceVariant};
  --outline: ${outline};
  --outline-variant: ${outlineVariant};
  --inverse-surface: ${inverseSurface};
  --inverse-on-surface: ${inverseOnSurface};
  --inverse-primary: ${inversePrimary};
  --primary-hover: ${primaryContainer};
  --bg: ${background};
  --bg-soft: ${surfaceVariant};
  --card-bg: ${surface};
  --text: ${onBackground};
  --text-muted: ${onSurfaceVariant};
  --border: ${outlineVariant};
}`;
}

function normalizeHexColor(value) {
  if (typeof value !== "string") return "";
  const raw = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw;
  const shortMatch = raw.match(/^#([0-9a-fA-F]{3})$/);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return "";
}

async function applyMaterial3Theme(themeConfig) {
  const rawAccent = typeof themeConfig?.accent === "string" ? themeConfig.accent.trim() : "";
  if (!rawAccent) return;

  const accent = normalizeHexColor(rawAccent);
  if (!accent) return;

  try {
    const { argbFromHex, hexFromArgb, themeFromSourceColor, applyTheme } = await import(MD3_LIB_URL);
    const md3Theme = themeFromSourceColor(argbFromHex(accent));
    window.MD3_THEME = md3Theme;

    const applyMode = () => {
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      applyTheme(md3Theme, { target: document.documentElement, dark: isDark });
    };

    const css = [
      buildMd3CssBlock(":root", md3Theme.schemes.light, hexFromArgb),
      buildMd3CssBlock('[data-theme="dark"]', md3Theme.schemes.dark, hexFromArgb)
    ].join("\n\n");

    let styleEl = document.getElementById("md3-theme-vars");
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "md3-theme-vars";
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = css;

    applyMode();

    if (!window._md3ThemeObserver) {
      window._md3ThemeObserver = new MutationObserver(applyMode);
      window._md3ThemeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"]
      });
    }
  } catch (err) {
    console.warn("Không tải được @material/material-color-utilities, dùng màu mặc định:", err);
  }
}

function applyFavicon(logoUrl) {
  const href = typeof logoUrl === "string" ? logoUrl.trim() : "";
  if (!href) return;
  let linkEl = document.querySelector('link[rel="icon"]');
  if (!linkEl) {
    linkEl = document.createElement("link");
    linkEl.rel = "icon";
    document.head.appendChild(linkEl);
  }
  linkEl.href = href;
}

async function applySiteConfig(url, pageLabel = "Trang chủ", separator = " - ") {
  const config = await loadSiteConfig(url);
  const siteName = typeof config.websiteName === "string" ? config.websiteName.trim() : "";
  if (siteName) {
    document.title = pageLabel ? `${siteName}${separator}${pageLabel}` : siteName;
  }
  applyFavicon(config.logoUrl);
  window.SITE_CONFIG = config;
  document.dispatchEvent(new CustomEvent("site-config-loaded", { detail: config }));
  await applyMaterial3Theme(config.theme);
  return config;
}

window.reloadSiteConfig = () => {
  const currentLabel = document.body?.dataset?.page || "Trang chủ";
  window.siteConfigReady = applySiteConfig("/assets/context/config.jsonc", currentLabel).catch((err) => {
    console.error(err);
    return {};
  });
  return window.siteConfigReady;
};

// Show M3 Expressive loading overlay immediately until initial config + theme settle
(async () => {
  const loaderReady = waitForGlobal("showPageLoader", 1000);
  const cfgPromise = window.reloadSiteConfig();
  const showFn = await loaderReady;
  if (showFn && !document.body?.dataset?.noAutoLoader) {
    showFn("Đang tải nội dung...");
  }
  try {
    await cfgPromise;
  } finally {
    // Allow page-level scripts a tiny beat to kick off data fetches
    setTimeout(() => {
      window.hidePageLoader?.();
    }, 180);
  }
})();
