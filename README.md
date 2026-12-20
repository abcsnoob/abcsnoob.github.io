# NoobieCMS

Website cá nhân đa năng (Blog + Portfolio + Custom Page + Auth + Reactions + Comments + `/__noobie-admin`) theo phong cách **Material Design 3 Expressive**, viết bằng HTML/CSS/JS thuần ở frontend. Backend **Cloudflare Workers + D1** là tùy chọn — frontend chạy hoàn toàn được mà không cần backend (dùng dữ liệu cục bộ).

## Những gì đã tinh gọn

- Đã xóa các trang dư thừa cho website cá nhân: `components.html`, `links`, `privacy`.
- Vẫn giữ nguyên tính năng **Custom Page** (`page.html` + `/p/<slug>`, mặc định có trang mẫu `uses`) và cho phép tạo/sửa/xóa trực tiếp trong `/__noobie-admin`.

## Backend (Cloudflare Workers + D1 — tùy chọn)

Frontend chạy hoàn toàn được mà không cần backend (dùng dữ liệu cục bộ trong `assets/context/`). Nếu muốn bật auth, reaction, comment và trang quản trị `/__noobie-admin` trên server, hãy khởi chạy backend:

```bash
cd worker
npm install

# 1) Tạo database D1 trên Cloudflare
npx wrangler d1 create noobiecms-db
# -> Dán database_id vào worker/wrangler.jsonc

# 2) Khởi tạo bảng & dữ liệu mẫu (local)
npm run db:init:local
npm run db:seed:local

# 3) Chạy local backend (mặc định http://127.0.0.1:8787)
npm run dev
```

Khi deploy lên production:

```bash
npm run db:init:remote
npm run db:seed:remote
npm run deploy
```

Sau đó cập nhật `backend.baseUrl` trong `assets/context/config.jsonc` (hoặc để trống `""` nếu deploy chung domain bằng Workers Static Assets / reverse proxy). Có thể thay URL backend ngay trên trình duyệt qua nút cấu hình trong side sheet.

## AutoMigrate (frontend → backend)

Lần đầu admin đăng nhập vào `/__noobie-admin`, NoobieCMS tự chuyển bài viết, dự án, Custom Page (kể cả file Markdown) và cài đặt từ `assets/context/` lên D1. Chỉ thêm phần còn thiếu, không ghi đè, và chỉ chạy tự động một lần (có cờ trong D1). Có thể chạy tay/ghi đè/đặt lại ở **Cài đặt → AutoMigrate**; tắt tự động bằng `"autoMigrate": false` trong `config.jsonc`. API: `GET/POST/DELETE /api/admin/automigrate`. Chi tiết xem [DeployTutorial.md](./DeployTutorial.md).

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

## Trang quản trị `/__noobie-admin`

Truy cập `/__noobie-admin/` (hoặc `/__noobie-admin` nhờ `_redirects`):

- Khi chạy **không có backend**: `/__noobie-admin` chỉ hiển thị thông báo chưa kết nối backend, có thể cấu hình URL backend trong side sheet.
- Khi có backend: **Người dùng đầu tiên** đăng ký trên backend mới sẽ tự động được cấp quyền `admin`.
- Quản lý: Tổng quan thống kê, Bài viết (kèm xem trước Markdown), Dự án, Custom Page, Bình luận, Tin nhắn liên hệ, Thành viên và Cài đặt website (lưu trong D1).

## Loading Indicator & Material Design 3

- Hiển thị **Material 3 Expressive Loading Indicator** (biểu tượng 7 hình biến hình liên tục `<m3-loading-indicator>`) toàn màn hình và trong các vùng dữ liệu cho đến khi tải xong nội dung.
- Tận dụng hệ thống Material Design 3: Dynamic Color (`@material/material-color-utilities`), Dialog, Side Sheet, Tabs, Chips, Switch, Floating-label Text Fields, Snackbar, FAB Menu, Pull-to-refresh và Navigation Drawer/Bar.

## Chạy thử Frontend local

```bash
npx serve .
```

Website sẽ chạy ngay lập tức, không cần backend.

## Giấy phép

[MIT License](./LICENSE)
