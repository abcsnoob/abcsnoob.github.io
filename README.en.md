# NoobieCMS

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Vanilla JS](https://img.shields.io/badge/Vanilla-JavaScript-f7df1e?logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)
[![Material Design 3](https://img.shields.io/badge/UI-Material%20Design%203-6750a4)](https://m3.material.io)
[![Cloudflare Workers + D1](https://img.shields.io/badge/Backend-Cloudflare%20Workers%20%2B%20D1-f38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

English | [Tiếng Việt](./README.md)

A versatile personal website (Blog + Portfolio + Custom Pages + Auth + Reactions + Comments + `/noobie-admin` admin panel) styled with **Material Design 3 Expressive**. The frontend is built with pure HTML/CSS/JS. The **Cloudflare Workers + D1** backend is optional — the frontend runs fully without it (using local data).

> **Demo**: not yet available — replace this link with your demo URL after deploying.

## Features

- **Blog** — Markdown posts, tags, reading time, search, sharing, RSS/sitemap.
- **Portfolio** — project listing with tags, demo and GitHub links.
- **Custom Pages** — Markdown-based pages (`page.html` + `/p/<slug>`, sample `uses` page included), created/edited/deleted directly in the admin panel.
- **Auth** — full register/login flow with HttpOnly session cookies.
- **Reactions & Comments** — 5 reaction types (`like`, `love`, `fire`, `idea`, `clap`) plus per-post comments.
- **Admin panel `/noobie-admin`** — Material 3 dashboard: stats, posts, projects, custom pages, comments, contact messages, members and site settings. Creating/editing posts and pages happens on **dedicated editor pages** with autosave, Markdown/HTML preview and exit confirmation.
- **AutoMigrate** — on first admin login, local data in `assets/context/` is automatically pushed to D1 (additive, non-destructive, runs once).
- **SEO ready** — sitemap, RSS, Open Graph, canonical URLs, `robots.txt`, auto SEO generator script.
- **Progressive UX** — Material 3 Expressive loading indicator, pull-to-refresh, dynamic color from a single accent color.

## Project structure

```
├── index.html / blog.html / post.html / projects.html / about.html / contact.html / page.html
├── assets/
│   ├── components/     # Web components (navbar, footer)
│   ├── context/        # Local data: config.jsonc, posts.json, projects.json, pages/
│   ├── css/            # style.css + m3-components.css
│   ├── js/             # spa.js, api.js, m3-ui.js, utils.js...
│   └── image/          # logo
├── noobie-admin/       # Admin panel + dedicated editor pages (requires backend)
├── scripts/            # generate-seo.mjs
├── share/              # Static HTML snapshots for sharing posts
└── worker/             # Optional Cloudflare Workers + D1 backend
```

## Run the frontend locally

```bash
npm run dev        # or: npx serve .
```

The site runs immediately with no backend needed (uses local data in `assets/context/`).

## Optional backend (Cloudflare Workers + D1)

To enable auth, reactions, comments and the server-side admin panel:

```bash
cd worker
npm install

# 1) Create a D1 database on Cloudflare
npx wrangler d1 create noobiecms-db
# -> Paste the database_id into worker/wrangler.jsonc (replace YOUR_D1_DATABASE_ID)

# 2) Initialize schema & seed data (local)
npm run db:init:local
npm run db:seed:local

# 3) Run the backend locally (default http://127.0.0.1:8787)
npm run dev
```

Deploy to production:

```bash
npm run db:init:remote
npm run db:seed:remote
npm run deploy
```

Then update `backend.baseUrl` in `assets/context/config.jsonc` (or set it to `""` when serving frontend and backend on the same domain via Workers Static Assets / reverse proxy).

> Note: also update `ALLOWED_ORIGINS` in `worker/wrangler.jsonc` with your frontend domain (comma-separated origin list).

## AutoMigrate (frontend → backend)

On first admin login, NoobieCMS automatically migrates posts, projects, custom pages (including Markdown files) and settings from `assets/context/` to D1. It is additive (never overwrites) and runs only once (flagged in D1). You can run/override/reset it manually in **Settings → AutoMigrate**, or disable it with `"autoMigrate": false` in `config.jsonc`. API: `GET/POST/DELETE /api/admin/automigrate`.

## Deployment guide

See [DeployTutorial.md](./DeployTutorial.md) (in Vietnamese — covers Cloudflare Pages/Workers, Netlify, Vercel, GitHub Pages, custom domains, backups and troubleshooting).

## API contract (for building your own backend)

- `GET /api/health`, `GET /api/config`
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/posts`, `GET /api/posts/:slug`
- `GET / POST /api/posts/:slug/reactions` (types: `like`, `love`, `fire`, `idea`, `clap`)
- `GET / POST /api/posts/:slug/comments`, `DELETE /api/comments/:id`
- `GET /api/projects`
- `GET /api/pages`, `GET /api/pages/:slug`
- `POST /api/contact`
- `/api/admin/*` (`stats`, `posts`, `projects`, `pages`, `comments`, `messages`, `users`, `settings`, `automigrate`) — requires `role === "admin"`.

## Contributing

Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request. All contributions are welcome — bug reports, new features, documentation improvements and translations.

## License

Released under the [MIT License](./LICENSE).
