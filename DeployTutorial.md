# NoobieCMS — Hướng dẫn triển khai (Deploy Tutorial)

Tài liệu này hướng dẫn từ **chạy thử trên máy** đến **đưa NoobieCMS lên internet**, kèm cách dùng **AutoMigrate** để chuyển dữ liệu từ frontend sang backend.

## Mục lục

1. [Tổng quan kiến trúc](#1-tổng-quan-kiến-trúc)
2. [Chuẩn bị](#2-chuẩn-bị)
3. [Chạy thử trên máy (local)](#3-chạy-thử-trên-máy-local)
4. [Deploy backend (Cloudflare Workers + D1)](#4-deploy-backend-cloudflare-workers--d1)
5. [Cấu hình frontend](#5-cấu-hình-frontend)
6. [Deploy frontend](#6-deploy-frontend)
7. [Đăng nhập admin lần đầu & AutoMigrate](#7-đăng-nhập-admin-lần-đầu--automigrate)
8. [SEO: sitemap, RSS, link preview](#8-seo-sitemap-rss-link-preview)
9. [Tên miền riêng](#9-tên-miền-riêng)
10. [Cập nhật, sao lưu & khôi phục](#10-cập-nhật-sao-lưu--khôi-phục)
11. [Xử lý sự cố](#11-xử-lý-sự-cố)
12. [Checklist trước khi public](#12-checklist-trước-khi-public)

---

## 1. Tổng quan kiến trúc

NoobieCMS gồm hai phần độc lập:

| Phần | Thư mục | Công nghệ | Deploy ở đâu |
|:--|:--|:--|:--|
| **Frontend** | `code/` (thư mục gốc chứa `index.html`) | HTML / CSS / JS thuần, **không cần build** | Cloudflare Pages, Netlify, Vercel, GitHub Pages... |
| **Backend** | `worker/` | Cloudflare Workers + D1 (SQLite) | Cloudflare Workers |

```
Trình duyệt ──► Frontend (file tĩnh)
      │
      └──────► Backend /api/*  ──► D1 (users, posts, projects, pages, comments, ...)
```

Quan trọng:

- Frontend **không có bước build**. Thư mục chứa `index.html` chính là thư mục publish.
- Khi `backend.baseUrl` được cấu hình, frontend đọc dữ liệu từ backend. Dữ liệu mẫu trong `assets/context/` chỉ là **nguồn ban đầu**, và **AutoMigrate** sẽ chuyển chúng lên D1 (xem [mục 7](#7-đăng-nhập-admin-lần-đầu--automigrate)).
- Trang quản trị nằm ở `/__noobie-admin` và chỉ dùng được khi có backend.

## 2. Chuẩn bị

- **Node.js 18+** (khuyến nghị bản LTS) và `npm`.
- **Tài khoản Cloudflare** (gói Free là đủ: Workers + D1 + Pages).
- **Git** (nếu deploy qua GitHub/GitLab).
- Kiểm tra nhanh:

```bash
node -v
npm -v
```

## 3. Chạy thử trên máy (local)

### 3.1. Backend

```bash
cd worker
npm install

# Tạo bảng + nạp dữ liệu mẫu vào D1 local (lưu trong .wrangler/)
npm run db:init:local
npm run db:seed:local

# Chạy backend tại http://127.0.0.1:8787
npm run dev
```

Kiểm tra:

```bash
curl http://127.0.0.1:8787/api/health
# {"ok":true,"status":"healthy","posts":3,...}
```

> D1 local và D1 remote là **hai database khác nhau**. Dữ liệu bạn tạo khi chạy local sẽ không tự lên production.

### 3.2. Frontend

Mở terminal khác, ở thư mục `code/`:

```bash
npx serve .
```

Truy cập địa chỉ `serve` in ra (thường là `http://localhost:3000`). `assets/context/config.jsonc` mặc định đã trỏ `backend.baseUrl` tới `http://127.0.0.1:8787`.

> Lưu ý: không mở trực tiếp file `index.html` bằng `file://`, vì trình duyệt sẽ chặn `fetch()` các file JSON.

### 3.3. Thử trang quản trị

1. Vào `http://localhost:3000/__noobie-admin/`
2. Tạo tài khoản admin đầu tiên (xem [mục 7](#7-đăng-nhập-admin-lần-đầu--automigrate)).

## 4. Deploy backend (Cloudflare Workers + D1)

Thực hiện trong thư mục `worker/`.

### Bước 1 — Đăng nhập Cloudflare

```bash
npm install
npx wrangler login
```

### Bước 2 — Tạo database D1

```bash
npx wrangler d1 create noobiecms-db
```

Lệnh in ra một đoạn có `database_id`. Dán giá trị đó vào `worker/wrangler.jsonc`:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "noobiecms-db",
    "database_id": "DÁN_DATABASE_ID_VÀO_ĐÂY"
  }
]
```

> `binding` **phải giữ nguyên là `DB`** vì code backend dùng `env.DB`.

### Bước 3 — Khởi tạo bảng (và dữ liệu mẫu nếu muốn)

```bash
npm run db:init:remote     # bắt buộc: tạo các bảng
npm run db:seed:remote     # tùy chọn: nạp bài viết/dự án/trang mẫu
```

Nếu bạn định dùng **AutoMigrate** để đưa nội dung từ frontend lên, có thể **bỏ qua** bước seed. AutoMigrate sẽ làm việc đó (và không tạo trùng, vì khóa theo `slug`/`title`).

### Bước 4 — Cấu hình biến môi trường

Trong `worker/wrangler.jsonc`, mục `vars`:

```jsonc
"vars": {
  "ALLOWED_ORIGINS": "https://ten-ban.pages.dev",
  "SESSION_TTL_DAYS": "14"
}
```

| Biến | Ý nghĩa |
|:--|:--|
| `ALLOWED_ORIGINS` | Các origin được phép gọi API (CORS), cách nhau bằng dấu phẩy. Giá trị `*` chỉ nên dùng khi thử nghiệm. **Khi public hãy điền đúng domain frontend**, ví dụ `https://example.com,https://www.example.com`. |
| `SESSION_TTL_DAYS` | Số ngày phiên đăng nhập còn hiệu lực. |

### Bước 5 — Deploy

```bash
npm run deploy
```

Wrangler in ra URL dạng `https://noobiecms-backend.<tài-khoản>.workers.dev`. Kiểm tra:

```bash
curl https://noobiecms-backend.<tài-khoản>.workers.dev/api/health
```

Thấy `"status":"healthy"` là backend đã sẵn sàng. Ghi lại URL này cho bước sau.

## 5. Cấu hình frontend

Mở `code/assets/context/config.jsonc` và sửa:

```jsonc
{
  "websiteName": "Tên website của bạn",
  "siteUrl": "https://ten-ban.pages.dev",     // URL gốc, không có dấu / cuối. Dùng cho sitemap, RSS, Open Graph
  "backend": {
    "baseUrl": "https://noobiecms-backend.<tài-khoản>.workers.dev"
  },
  "autoMigrate": true                          // tự chuyển dữ liệu frontend -> backend (xem mục 7)
}
```

Ghi chú:

- `backend.baseUrl`: để chuỗi rỗng `""` nếu frontend và backend **cùng domain** (xem [mục 6.5](#65-tùy-chọn-chạy-chung-một-domain-với-workers-static-assets)).
- Người dùng cuối có thể đổi URL backend ngay trên trình duyệt (nút cấu hình trong side sheet); giá trị này lưu ở `localStorage` và **ưu tiên hơn** `config.jsonc`. Nếu bạn đổi backend mà trình duyệt vẫn gọi URL cũ, hãy xóa khóa `site_backend_url` trong `localStorage`.
- `accent` (màu chủ đạo), `navLinks`, `twitterUsername`, `githubUsername`, `email`... cũng chỉnh tại file này. Sau khi AutoMigrate, các giá trị trong mục Cài đặt của admin (lưu trên D1) sẽ được dùng làm cấu hình từ backend.

## 6. Deploy frontend

Frontend là file tĩnh nên **không có lệnh build**. Với mọi nền tảng:

- **Build command**: để trống (hoặc không đặt)
- **Publish / Output directory**: thư mục chứa `index.html` (`code/` hoặc `.` nếu repo chỉ chứa frontend)

### 6.1. Cloudflare Pages (khuyến nghị)

**Cách A — Qua Dashboard + Git**

1. Đẩy mã nguồn frontend lên GitHub/GitLab.
2. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Chọn repo. Cấu hình:
   - Framework preset: **None**
   - Build command: *(để trống)*
   - Build output directory: `/` (hoặc `code` nếu repo chứa cả `worker/`)
4. **Save and Deploy**.

**Cách B — Upload bằng lệnh**

```bash
cd code
npx wrangler pages deploy . --project-name noobiecms
```

Cloudflare Pages đọc file `_redirects` trong dự án, nên các URL đẹp hoạt động sẵn:

```
/p/:slug            /page.html?slug=:slug        200
/__noobie-admin     /__noobie-admin/index.html   200
/__noobie-admin/    /__noobie-admin/index.html   200
```

### 6.2. Netlify

1. **Add new site** → **Import an existing project** → chọn repo (hoặc kéo-thả thư mục `code/` vào Netlify Drop).
2. Build command: *(để trống)* · Publish directory: `code` (hoặc `.`).
3. Netlify cũng hỗ trợ `_redirects`, không cần cấu hình thêm.

### 6.3. Vercel

Vercel không đọc `_redirects`. Tạo file `vercel.json` ở thư mục frontend:

```json
{
  "rewrites": [
    { "source": "/p/:slug", "destination": "/page.html?slug=:slug" },
    { "source": "/__noobie-admin", "destination": "/__noobie-admin/index.html" }
  ]
}
```

Framework preset: **Other**, Build command để trống, Output directory: `.` (hoặc `code`).

### 6.4. GitHub Pages

GitHub Pages **không hỗ trợ rewrite** và không đọc `_redirects`, nên cần lưu ý:

1. Repo → **Settings** → **Pages** → Source: nhánh `main`, thư mục `/ (root)` (hoặc `/docs` nếu bạn đặt frontend ở đó).
2. Trang admin: truy cập trực tiếp `https://<user>.github.io/<repo>/__noobie-admin/` (có dấu `/` cuối).
3. Custom Page: dùng dạng `https://.../page.html?slug=<slug>` thay cho `/p/<slug>`. Nếu muốn link `/p/<slug>` hoạt động, hãy dùng Cloudflare Pages/Netlify/Vercel thay thế.
4. Nếu site nằm ở đường dẫn con (`/<repo>/`), các đường dẫn tuyệt đối như `/assets/...` sẽ sai. Giải pháp: dùng **domain riêng** (mục 9) hoặc chọn nền tảng khác.
5. Không cần `npm run deploy`, `gh-pages` hay bước build: GitHub Pages phục vụ trực tiếp file trong repo.

### 6.5. (Tùy chọn) Chạy chung một domain với Workers Static Assets

Có thể để chính Worker phục vụ cả frontend và API trên một domain, khi đó `backend.baseUrl` để `""` và không còn vấn đề CORS. Thêm vào `worker/wrangler.jsonc`:

```jsonc
"assets": {
  "directory": "../code",
  "run_worker_first": ["/api/*"]
}
```

- Chỉ các request `/api/*` chạy vào Worker; còn lại do Static Assets phục vụ.
- `_redirects` cũng được Static Assets hỗ trợ cho các rule `200` ở trên.
- Sau đó chỉ cần `npm run deploy` trong `worker/`.

## 7. Đăng nhập admin lần đầu & AutoMigrate

### 7.1. Tạo admin đầu tiên

1. Mở `https://<frontend>/__noobie-admin/`.
2. Khi backend **chưa có người dùng nào**, trang hiển thị form **"Tạo Admin đầu tiên"**. Điền tên hiển thị, username, email, mật khẩu (tối thiểu 6 ký tự).
3. **Người đăng ký đầu tiên tự động có quyền `admin`.** Hãy tự làm bước này ngay sau khi deploy, đừng để người lạ đăng ký trước bạn.
4. Những người đăng ký sau chỉ là `user` thường. Bạn có thể cấp quyền ở tab **Thành viên**.

### 7.2. AutoMigrate là gì?

**AutoMigrate** chuyển nội dung đang nằm ở **frontend** (thư mục `assets/context/`) sang **backend** (D1), để từ đó bạn quản lý hoàn toàn trong `/__noobie-admin`.

| Nguồn ở frontend | Chuyển thành | Khóa chống trùng |
|:--|:--|:--|
| `assets/context/posts.json` | Bài viết | `slug` |
| `assets/context/projects.json` | Dự án | `title` |
| `assets/context/pages.json` + các file Markdown (`pages/*.md`) | Custom Page (nội dung Markdown được nhúng vào D1) | `slug` |
| `config.jsonc` (`websiteName`, `tagline`, `description`, `author`, `email`, `theme.accent`, `githubUsername`, `twitterUsername`) | Cài đặt website | tên khóa |

### 7.3. AutoMigrate chạy khi nào?

**Tự động (mặc định):** ngay lần đầu một admin đăng nhập vào `/__noobie-admin` mà backend chưa từng migrate. Sẽ có thông báo kiểu *"AutoMigrate: đã chuyển N mục từ frontend lên backend"*. Sau khi xong, backend ghi một cờ vào D1 nên **các lần đăng nhập sau không chạy lại**. Nhờ vậy bài viết bạn xóa trong admin sẽ không bị "sống lại".

**Thủ công:** vào **Cài đặt** → thẻ **"AutoMigrate: frontend → backend"**:

| Nút | Hành vi |
|:--|:--|
| **Chạy AutoMigrate** | Chỉ **thêm phần còn thiếu**; mục đã tồn tại (cùng `slug`/`title`) thì bỏ qua, không ghi đè. An toàn để chạy nhiều lần. |
| **Ghi đè theo frontend** | Cập nhật mục trùng khóa bằng dữ liệu ở frontend. **Các chỉnh sửa trong admin của những mục đó sẽ mất**, nên có hộp thoại xác nhận. |
| **Đặt lại cờ** | Xóa cờ "đã migrate" để lần đăng nhập admin tiếp theo tự chạy lại. |

**Tắt tự động:** đặt `"autoMigrate": false` trong `config.jsonc`. Khi đó vẫn chạy được bằng tay ở trang Cài đặt.

### 7.4. Quy tắc và giới hạn

- Chỉ **admin** gọi được AutoMigrate (`/api/admin/automigrate`).
- Mặc định **không ghi đè** và **không xóa** dữ liệu nào trên backend.
- Mục thiếu tiêu đề hoặc trùng `slug`/`title` trong cùng một lần chạy được tính là *lỗi* và bỏ qua; số lượng được hiển thị trong báo cáo.
- Tối đa 500 bài viết, 200 dự án, 200 trang mỗi lần chạy.
- **Không** chuyển: tài khoản người dùng, reaction, bình luận, tin nhắn liên hệ. Những thứ này chỉ tồn tại khi có backend (dữ liệu "local" lưu trong `localStorage` của từng trình duyệt không thể gộp lại).
- Nếu lần chạy bị lỗi giữa chừng, cờ "đã migrate" **chưa được ghi**; bạn cứ chạy lại, các mục đã chuyển sẽ được bỏ qua.
- Dữ liệu ở frontend **không bị xóa**. Sau khi chắc chắn mọi thứ đã lên backend, bạn có thể giữ hoặc dọn các file trong `assets/context/`.
- Nếu đã chạy `db:seed:remote`, các mục seed trùng `slug`/`title` với frontend sẽ được bỏ qua.

### 7.5. Kiểm tra sau khi migrate

```bash
curl https://<backend>/api/posts | head -c 400
curl https://<backend>/api/pages
```

hoặc xem tab **Tổng quan** trong admin: số bài viết/dự án/trang phải khớp.

## 8. SEO: sitemap, RSS, link preview

Script `scripts/generate-seo.mjs` tạo `sitemap.xml`, `feed.xml`, `robots.txt` và các trang `share/*` (có thẻ Open Graph để Facebook/Zalo/Discord/X hiển thị preview đúng) **từ dữ liệu trong `assets/context/`**.

```bash
# Ở thư mục code/, sau khi đặt "siteUrl" trong config.jsonc
npm run seo
```

Lưu ý: script đọc file ở frontend, **không đọc D1**. Nếu bạn quản lý nội dung hoàn toàn trong admin, SEO tĩnh sẽ không tự cập nhật; hãy export nội dung về `assets/context/` (hoặc chấp nhận sitemap/RSS chỉ phản ánh dữ liệu frontend) rồi chạy lại script và deploy lại frontend.

## 9. Tên miền riêng

- **Frontend (Pages):** *Workers & Pages* → project → **Custom domains** → **Set up a custom domain**.
- **Backend (Workers):** *Workers & Pages* → worker → **Settings** → **Domains & Routes** → **Add** → Custom domain (ví dụ `api.example.com`).
- Sau khi đổi domain, nhớ cập nhật:
  1. `ALLOWED_ORIGINS` trong `wrangler.jsonc` (rồi `npm run deploy`),
  2. `backend.baseUrl` và `siteUrl` trong `config.jsonc` (rồi deploy lại frontend),
  3. chạy lại `npm run seo` nếu `siteUrl` thay đổi.

## 10. Cập nhật, sao lưu & khôi phục

**Cập nhật code**

```bash
# Backend
cd worker && npm run deploy

# Frontend: push lên Git (Pages/Netlify/Vercel tự deploy)
# hoặc: npx wrangler pages deploy . --project-name noobiecms
```

**Thay đổi schema:** `schema.sql` dùng `CREATE TABLE IF NOT EXISTS` nên chạy lại `npm run db:init:remote` **không xóa dữ liệu**, nhưng cũng **không tự thêm cột mới** vào bảng đã có. Muốn thêm cột, dùng `ALTER TABLE` qua:

```bash
npx wrangler d1 execute noobiecms-db --remote --command "ALTER TABLE posts ADD COLUMN ten_cot TEXT DEFAULT ''"
```

**Sao lưu D1**

```bash
npx wrangler d1 export noobiecms-db --remote --output=backup.sql
```

**Khôi phục**

```bash
npx wrangler d1 execute noobiecms-db --remote --file=backup.sql
```

> Nếu bảng đã có sẵn, hãy khôi phục vào một database mới (`wrangler d1 create`) để tránh xung đột.

**Xem log backend:** `npx wrangler tail`

## 11. Xử lý sự cố

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
|:--|:--|:--|
| Admin báo *"Backend chưa kết nối"* / *"Không thể kết nối backend"* | `backend.baseUrl` sai, vẫn là `127.0.0.1`, hoặc `localStorage` giữ URL cũ | Sửa `config.jsonc`; hoặc nhập URL đúng ở màn hình lỗi; xóa `site_backend_url` trong `localStorage` |
| Console báo lỗi **CORS** | `ALLOWED_ORIGINS` chưa chứa domain frontend (đúng cả `https://`, không có dấu `/` cuối) | Sửa `ALLOWED_ORIGINS`, `npm run deploy` lại |
| `/api/health` trả lỗi 500 *"no such table: posts"* | Chưa chạy `db:init:remote`, hoặc init nhầm database | Chạy `npm run db:init:remote` |
| `Error: D1_ERROR` / không tìm thấy database | `database_id` trong `wrangler.jsonc` sai | Dán lại `database_id` từ `wrangler d1 create` hoặc `wrangler d1 list` |
| Local chạy được nhưng production trống | D1 local ≠ D1 remote | Chạy `db:init:remote` (+ AutoMigrate hoặc `db:seed:remote`) |
| `/__noobie-admin` hoặc `/p/slug` bị 404 | Nền tảng không đọc `_redirects` (GitHub Pages, Vercel) | Xem mục 6.3, 6.4 |
| Admin hiện form "Đăng nhập" thay vì "Tạo Admin đầu tiên" | Đã có người dùng trong D1 | Dùng tài khoản đã tạo, hoặc xóa user trong D1 nếu đang thử nghiệm |
| AutoMigrate không tự chạy | `autoMigrate: false`, hoặc cờ đã được ghi từ trước | Vào Cài đặt → **Đặt lại cờ**, hoặc bấm **Chạy AutoMigrate** |
| AutoMigrate báo "bỏ qua" hết | Dữ liệu đã tồn tại trên backend | Bình thường. Muốn cập nhật từ frontend thì dùng **Ghi đè theo frontend** |
| AutoMigrate lỗi 401/403 | Chưa đăng nhập bằng tài khoản admin | Đăng nhập lại bằng admin |
| Sửa `config.jsonc` mà không thấy đổi | Trình duyệt/CDN cache | Hard refresh (Ctrl+Shift+R); với Pages thì kiểm tra deployment mới nhất |
| `wrangler` hỏi đăng nhập trong CI | Chưa có token | Đặt `CLOUDFLARE_API_TOKEN` và `CLOUDFLARE_ACCOUNT_ID` |

## 12. Checklist trước khi public

- [ ] `database_id` trong `wrangler.jsonc` đã đúng; `db:init:remote` đã chạy
- [ ] `ALLOWED_ORIGINS` là domain thật, **không** để `*`
- [ ] `backend.baseUrl` và `siteUrl` trong `config.jsonc` đã trỏ đúng production
- [ ] Đã tạo tài khoản admin đầu tiên của chính bạn
- [ ] AutoMigrate đã chạy; số liệu ở tab Tổng quan khớp với kỳ vọng
- [ ] Đã đổi thông tin mặc định (tên website, email, GitHub/X, bài viết và dự án mẫu)
- [ ] Đã chạy `npm run seo` và deploy lại frontend
- [ ] Thử đăng ký, bình luận, thả reaction và gửi form liên hệ bằng tài khoản thường
- [ ] Đã sao lưu D1 lần đầu (`wrangler d1 export`)
