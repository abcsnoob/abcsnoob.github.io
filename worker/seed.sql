-- Dữ liệu mẫu ban đầu cho NoobieCMS

INSERT OR IGNORE INTO settings (key, value) VALUES
  ('websiteName', 'John Doe'),
  ('tagline', 'Blog, Portfolio & Chia sẻ kiến thức'),
  ('description', 'Góc nhỏ chia sẻ về lập trình, dự án cá nhân và những điều thú vị.'),
  ('author', 'John Doe'),
  ('email', 'hello@example.com'),
  ('accent', '#cd7a7b'),
  ('githubUsername', 'johndoe'),
  ('twitterUsername', 'johndoe');

INSERT OR IGNORE INTO posts (slug, title, date, read_time, tags, excerpt, content, author, pinned, draft) VALUES
  (
    'bat-dau-voi-website-ca-nhan',
    'Bắt đầu xây dựng website cá nhân đa năng',
    '2026-12-20',
    '3 phút đọc',
    '["Web","Hướng dẫn"]',
    'Cách tổ chức một website gọn nhẹ kết hợp giữa blog cá nhân, trang dự án và backend serverless.',
    '## Tại sao nên có website cá nhân?

Một website cá nhân là nơi bạn toàn quyền kiểm soát nội dung, giao diện và cách thể hiện bản thân trên Internet.

### Cấu trúc đơn giản nhưng hiệu quả

- **Trang chủ**: Giới thiệu ngắn gọn và nổi bật nhất.
- **Blog**: Nơi ghi lại quá trình học tập, chia sẻ kinh nghiệm — có đăng nhập, reaction và bình luận.
- **Dự án**: Trưng bày những sản phẩm bạn đã xây dựng.
- **Trang quản trị**: `/noobie-admin` theo phong cách Material Design 3.

### Kết luận

Không cần framework phức tạp, chỉ với HTML/CSS/JS thuần cùng Cloudflare Workers + D1 bạn đã có một nền tảng cá nhân nhanh, đẹp và đầy đủ tính năng.',
    'John Doe',
    1,
    0
  ),
  (
    'toi-uu-hieu-nang-web-tinh',
    'Mẹo tối ưu hiệu năng cho website cá nhân',
    '2026-12-18',
    '4 phút đọc',
    '["Hiệu năng","Frontend"]',
    'Những kỹ thuật đơn giản giúp trang web tải nhanh hơn và thân thiện với SEO.',
    '## Tốc độ tải trang rất quan trọng

Người dùng thường rời đi nếu trang web mất quá 3 giây để hiển thị.

### Một số mẹo nhanh

1. Giảm thiểu số lượng request không cần thiết.
2. Tối ưu kích thước hình ảnh (dùng WebP hoặc SVG).
3. Tận dụng cache ở edge của Cloudflare Workers và cấu trúc HTML chuẩn ngữ nghĩa.

Hãy luôn kiểm tra bằng Lighthouse để phát hiện các điểm nghẽn.',
    'Jane Doe',
    0,
    0
  ),
  (
    'ghi-chu-hoc-javascript',
    'Ghi chú nhanh về JavaScript hiện đại',
    '2026-12-15',
    '5 phút đọc',
    '["JavaScript","Ghi chú"]',
    'Tổng hợp các cú pháp ES6+ hay dùng nhất khi làm việc với DOM và Fetch API.',
    '## Fetch API & Async/Await

Sử dụng `async/await` giúp code bất đồng bộ dễ đọc và dễ xử lý lỗi hơn rất nhiều.

```js
async function loadData(url) {
  const res = await fetch(url);
  return res.json();
}
```

### Destructuring & Optional Chaining

Giúp truy cập thuộc tính object an toàn và ngắn gọn hơn.',
    'John Doe',
    0,
    0
  );

INSERT OR IGNORE INTO projects (title, description, tags, demo_url, github_url, featured, draft, sort_order) VALUES
  ('NoobieCMS', 'Website cá nhân đa năng kết hợp Blog, Portfolio, Custom Page, Auth, Reactions, Comments và /noobie-admin.', '["HTML","CSS","JavaScript","Cloudflare Workers"]', '/', 'https://github.com/johndoe', 1, 0, 1),
  ('Markdown Note App', 'Ứng dụng ghi chú nhanh hỗ trợ xem trước Markdown và lưu trữ cục bộ.', '["JavaScript","Markdown"]', '#', 'https://github.com/johndoe', 1, 0, 2),
  ('Mini URL Shortener', 'Công cụ rút gọn liên kết gọn nhẹ chạy trên serverless edge.', '["Web","API"]', '#', 'https://github.com/johndoe', 1, 0, 3);

INSERT OR IGNORE INTO pages (slug, title, description, icon, type, layout, content, show_title, nav, nav_label, nav_order, footer, updated, noindex, draft) VALUES
  (
    'uses',
    'Mình dùng gì',
    'Danh sách công cụ, phần mềm và thiết bị mình đang sử dụng.',
    'devices',
    'markdown',
    'article',
    'Trang này là ví dụ về **Custom Page** viết bằng Markdown và được lưu trên backend. Bạn có thể sửa hoặc thêm trang mới trong `/noobie-admin`.

## Phần mềm

- **Trình soạn thảo**: VS Code
- **Terminal**: Windows Terminal + PowerShell
- **Trình duyệt**: Chrome, Firefox

## Công nghệ

| Mảng | Công cụ |
|:--|:--|
| Frontend | HTML, CSS, JavaScript (Material Design 3) |
| Backend | Cloudflare Workers + D1 |
| Quản lý mã nguồn | Git & GitHub |

> Mẹo: dùng đúng công cụ bạn thật sự thích, đừng chạy theo xu hướng.',
    1,
    1,
    'Mình dùng gì',
    4,
    0,
    '2026-12-20',
    0,
    0
  );
