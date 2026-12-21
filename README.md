# NoobieCMS

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Vanilla JS](https://img.shields.io/badge/Vanilla-JavaScript-f7df1e?logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)
[![Material Design 3](https://img.shields.io/badge/UI-Material%20Design%203-6750a4)](https://m3.material.io)
[![Cloudflare Workers + D1](https://img.shields.io/badge/Backend-Cloudflare%20Workers%20%2B%20D1-f38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

[English](./README.en.md) | Tiếng Việt

Website cá nhân đa năng (Blog + Portfolio + Custom Page + Auth + Reactions + Comments + `/noobie-admin`) theo phong cách **Material Design 3 Expressive**, viết bằng HTML/CSS/JS thuần ở frontend. Backend **Cloudflare Workers + D1** là tùy chọn — frontend chạy hoàn toàn được mà không cần backend (dùng dữ liệu cục bộ).

> **Demo**: chưa có — sau khi deploy, thay liên kết này bằng URL demo của bạn.

## Tính năng

- **Blog** — bài viết Markdown, tags, thời gian đọc, tìm kiếm, chia sẻ, RSS/sitemap.
- **Portfolio** — trang dự án với tags, link demo và GitHub.
- **Custom Page** — trang tùy biến viết bằng Markdown (`page.html` + `/p/<slug>`, mẫu sẵn trang `uses`), tạo/xóa/sửa trực tiếp trong admin.
- **Đăng nhập / đăng ký** — auth đầy đủ với session cookie HttpOnly.
- **Reaction & Bình luận** — 5 loại reaction (`like`, `love`, `fire`, `idea`, `clap`) và comment theo bài viết.
- **Trang quản trị `/noobie-admin`** — bảng điều khiển Material 3: thống kê, bài viết, dự án, Custom Page, bình luận, tin nhắn liên hệ, thành viên, cài đặt. Tạo/sửa bài viết và trang có **trang soạn thảo riêng** với autosave, xem trước Markdown/HTML và xác nhận khi thoát.
- **AutoMigrate** — lần đầu admin đăng nhập, dữ liệu trong `assets/context/` tự chuyển lên D1 (thêm phần thiếu, không ghi đè, chỉ chạy một lần).
- **SEO sẵn** — sitemap, RSS, Open Graph, canonical, `robots.txt`, script sinh SEO tự động.
- **Progressive UX** — Material 3 Expressive loading indicator, pull-to-refresh, dynamic color từ một màu accent duy nhất.

## Cấu trúc dự án

```
├── index.html / blog.html / post.html / projects.html / about.html / contact.html / page.html
├── assets/
│   ├── components/     # Web components (navbar, footer)
│   ├── context/        # Dữ liệu cục bộ: config.jsonc, posts.json, projects.json, pages/
│   ├── css/            # style.css + m3-components.css
│   ├── js/             # spa.js, api.js, m3-ui.js, utils.js...
│   └── image/          # logo
├── noobie-admin/       # Trang quản trị + trang soạn thảo riêng (yêu cầu backend)
├── scripts/            # generate-seo.mjs
├── share/              # Bản HTML tĩnh để chia sẻ bài viết
└── worker/             # Backend Cloudflare Workers + D1 (tùy chọn)
```

## Chạy thử Frontend local

```bash
npm run dev        # hoặc: npx serve .
```

Website chạy ngay lập tức, không cần backend (dùng dữ liệu cục bộ trong `assets/context/`).

## Backend (Cloudflare Workers + D1 — tùy chọn)

Nếu muốn bật auth, reaction, comment và trang quản trị `/noobie-admin` trên server:

```bash
cd worker
npm install

# 1) Tạo database D1 trên Cloudflare
npx wrangler d1 create noobiecms-db
# -> Dán database_id vào worker/wrangler.jsonc (thay YOUR_D1_DATABASE_ID)

# 2) Khởi tạo bảng & dữ liệu mẫu (local)
npm run db:init:local
npm run db:seed:local

# 3) Chạy local backend (mặc định http://127.0.0.1:8787)
npm run dev
```

Deploy lên production:

```bash
npm run db:init:remote
npm run db:seed:remote
npm run deploy
```

Sau đó cập nhật `backend.baseUrl` trong `assets/context/config.jsonc` (hoặc để trống `""` nếu deploy chung domain bằng Workers Static Assets / reverse proxy). Có thể thay URL backend ngay trên trình duyệt qua nút cấu hình trong side sheet.

> Lưu ý: sửa cả `ALLOWED_ORIGINS` trong `worker/wrangler.jsonc` thành domain frontend của bạn (danh sách origin phân tách bằng dấu phẩy).

## AutoMigrate (frontend → backend)

Lần đầu admin đăng nhập vào `/noobie-admin`, NoobieCMS tự chuyển bài viết, dự án, Custom Page (kể cả file Markdown) và cài đặt từ `assets/context/` lên D1. Chỉ thêm phần còn thiếu, không ghi đè, và chỉ chạy tự động một lần (có cờ trong D1). Có thể chạy tay/ghi đè/đặt lại ở **Cài đặt → AutoMigrate**; tắt tự động bằng `"autoMigrate": false` trong `config.jsonc`. API: `GET/POST/DELETE /api/admin/automigrate`. Chi tiết xem [DeployTutorial.md](./DeployTutorial.md).

## Hướng dẫn deploy

Xem [DeployTutorial.md](./DeployTutorial.md) (Cloudflare Pages/Workers, Netlify, Vercel, GitHub Pages, tên miền, sao lưu, xử lý sự cố).

## API Contract (nếu tự viết backend trên nền tảng khác)

- `GET /api/health`, `GET /api/config`
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/posts`, `GET /api/posts/:slug`
- `GET / POST /api/posts/:slug/reactions` (các loại: `like`, `love`, `fire`, `idea`, `clap`)
- `GET / POST /api/posts/:slug/comments`, `DELETE /api/comments/:id`
- `GET /api/projects`
- `GET /api/pages`, `GET /api/pages/:slug`
- `POST /api/contact`
- `/api/admin/*` (`stats`, `posts`, `projects`, `pages`, `comments`, `messages`, `users`, `settings`, `automigrate`) — yêu cầu `role === "admin"`.

## Trang quản trị `/noobie-admin`

Truy cập `/noobie-admin/` (hoặc `/noobie-admin` nhờ `_redirects`):

- Khi chạy **không có backend**: `/noobie-admin` chỉ hiển thị thông báo chưa kết nối backend, có thể cấu hình URL backend trong side sheet.
- Khi có backend: **Người dùng đầu tiên** đăng ký trên backend mới sẽ tự động được cấp quyền `admin`.
- Quản lý: Tổng quan thống kê, Bài viết, Dự án, Custom Page, Bình luận, Tin nhắn liên hệ, Thành viên và Cài đặt website (lưu trong D1).

### Trang soạn thảo riêng + Autosave

Tạo/sửa bài viết và Custom Page có trang riêng, không còn hộp thoại nhỏ:

| Chức năng | URL |
|---|---|
| Tạo bài viết | `/noobie-admin/post-new.html` |
| Sửa bài viết | `/noobie-admin/post-edit.html?id=<id>` |
| Tạo Custom Page | `/noobie-admin/page-new.html` |
| Sửa Custom Page | `/noobie-admin/page-edit.html?id=<id>` |

- **Autosave**: mỗi lần gõ, nháp tự lưu vào `localStorage`; mở lại trang sẽ tự hỏi phục hồi bản nháp.
- **Xác nhận thoát**: đóng tab hoặc bấm "Danh sách" khi còn thay đổi chưa lưu sẽ có hộp thoại xác nhận.
- **Xem trước** Markdown/HTML trực tiếp, phím tắt `Ctrl/Cmd + S` để lưu.

### Nhúng HTML thẳng vào bài viết

Ở trang soạn bài viết, chọn "Loại nội dung" = **HTML** để chèn thẻ HTML nguyên vẹn (iframe, video, component riêng...). Nội dung chỉ admin soạn nên được tin tưởng; bình luận của người dùng vẫn luôn được escape. Bài viết thường nên để **Markdown** để dùng được mục lục tự động và các khối code.

## Đóng góp

Đọc [CONTRIBUTING.md](./CONTRIBUTING.md) trước khi gửi pull request. Mọi đóng góp đều được hoan nghênh — bug report, tính năng mới, cải tiến tài liệu hay dịch thuật.

## Giấy phép

Phát hành theo [MIT License](./LICENSE).
