# Changelog

Tất cả các thay đổi đáng chú ý của dự án được ghi lại trong file này.
Định dạng dựa trên [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
phiên bản tuân theo [Semantic Versioning](https://semver.org/lang/vi/).

## [1.2.0] - 2026-12-21

### Thêm mới
- **Trang soạn thảo riêng** cho từng chức năng: `post-new.html`, `post-edit.html?id=`, `page-new.html`, `page-edit.html?id=` — thay cho hộp thoại nhỏ trong bảng điều khiển.
- **Autosave**: nháp tự lưu vào `localStorage` theo từng bản ghi, tự phục hồi khi mở lại trang soạn thảo.
- **Xác nhận thoát**: hộp thoại cảnh báo khi đóng tab hoặc bấm điều hướng trong lúc còn thay đổi chưa lưu.
- **Nhúng HTML thẳng vào bài viết**: chọn loại nội dung `HTML` ở trang soạn bài; Worker lưu cột mới `posts.content_type` (tự thêm cột cho database cũ khi chạy CRUD/AutoMigrate), `post.html` hiển thị nguyên vẹn thẻ HTML.
- Xem trước Markdown/HTML trực tiếp trong trang soạn thảo và phím tắt `Ctrl/Cmd + S` để lưu.

### Thay đổi
- Nút "Bài viết mới"/"Tạo Custom Page"/"Sửa" trong bảng điều khiển chuyển sang các trang soạn thảo riêng; mở đúng tab qua `#posts`/`#pages` trong URL.
- Tách phần khởi động dùng chung của `/noobie-admin` ra `admin-boot.js` (màn hình đăng nhập, lỗi backend, AutoMigrate).

### Dọn dẹp
- Xóa thư mục `__noobie-admin/` (bản trùng lặp chứa code autosave hỏng), file rác `admin_fix.py` và refs checkpoint của Cline trong git.
- Xóa dead code `loadPages`/`loadPagesFromLocal` trong `assets/js/utils.js` (không còn nơi nào dùng).

## [1.1.0] - 2026-12-20

### Thêm mới
- Tính năng **AutoMigrate**: tự động chuyển bài viết, dự án, Custom Page (kèm Markdown) và cài đặt từ `assets/context/` lên D1 khi admin đăng nhập lần đầu (thêm phần thiếu, không ghi đè, chỉ chạy một lần).
- API quản lý AutoMigrate: `GET/POST/DELETE /api/admin/automigrate`.

### Tinh gọn
- Xóa các trang dư thừa cho website cá nhân: `components.html`, `links`, `privacy`.
- Giữ nguyên tính năng **Custom Page** (`page.html` + `/p/<slug>`, mặc định có trang mẫu `uses`) và cho phép tạo/sửa/xóa trực tiếp trong `/noobie-admin`.

## [1.0.0] - 2026-10-18

### Phát hành đầu tiên
- Frontend HTML/CSS/JS thuần theo phong cách **Material Design 3 Expressive**: Blog, Portfolio, Custom Page, đăng nhập/đăng ký, reaction (5 loại), bình luận, pull-to-refresh, loading indicator, dynamic color.
- Backend tùy chọn **Cloudflare Workers + D1**: auth, posts, projects, pages, reactions, comments, contact, admin.
- Trang quản trị `/noobie-admin`: thống kê, quản lý bài viết (xem trước Markdown), dự án, Custom Page, bình luận, tin nhắn liên hệ, thành viên, cài đặt website.
- SEO: sitemap, RSS (`node scripts/generate-seo.mjs`), Open Graph, canonical, `robots.txt`.
- Hướng dẫn deploy đa nền tảng (Cloudflare Pages/Workers, Netlify, Vercel, GitHub Pages).
