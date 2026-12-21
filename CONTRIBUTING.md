# Hướng dẫn đóng góp | Contributing Guide

Cảm ơn bạn đã quan tâm đến NoobieCMS! Mọi đóng góp — bug report, tính năng mới, cải tiến tài liệu hay bản dịch — đều được hoan nghênh.

Thanks for your interest in contributing to NoobieCMS! Bug reports, new features, documentation improvements and translations are all welcome. (English notes at the bottom.)

## Quy tắc cơ bản

1. **Một pull request = một chủ đề.** Đừng trộn nhiều tính năng/bug không liên quan vào cùng một PR.
2. **Nhất quán phong cách code** với phần hiện có: JS thuần (vanilla), ES Modules, không thêm framework hay thư viện build mới mà chưa thảo luận trước qua issue.
3. **Không thêm dữ liệu cá nhân** (email thật, domain thật, API key) vào mã nguồn — hãy dùng placeholder như `https://example.com` hoặc `your-worker.workers.dev`.
4. **Giữ frontend chạy được mà không cần backend.** Mọi tính năng mới nên hoạt động với dữ liệu cục bộ trong `assets/context/` trước, sau đó mới cân nhắc phần backend.

## Báo lỗi (Bug report)

Mở [issue mới](../../issues/new/choose) dùng template **Bug report** và cung cấp:

- Bước tái hiện lỗi (tối giản nhất có thể)
- Hành vi mong đợi và hành vi thực tế
- Môi trường: trình duyệt + phiên bản, hệ điều hành, có bật backend hay không
- Screenshot/console log nếu có

## Đề xuất tính năng (Feature request)

Dùng template **Feature request** và mô tả:

- Vấn đề bạn đang gặp ("tôi muốn... nhưng...")
- Giải pháp đề xuất và các phương án đã cân nhắc
- Tính năng này có cần backend hay hoạt động được trên frontend thuần?

## Quy trình gửi Pull Request

1. Fork repository và tạo nhánh từ `main`:
   ```bash
   git checkout -b feat/ten-tinh-nang
   # hoặc: git checkout -b fix/ten-loi
   ```
2. Chạy thử frontend local: `npm run dev` (hoặc `npx serve .`).
3. Nếu sửa backend: `cd worker && npm install && npm run db:init:local && npm run db:seed:local && npm run dev`.
4. Commit với thông điệp rõ ràng, kiểu Conventional Commits:
   - `feat: thêm ...`, `fix: sửa ...`, `docs: cập nhật ...`, `refactor: ...`, `style: ...`
5. Push nhánh và mở Pull Request, mô tả rõ **thay đổi gì**, **tại sao** và **cách kiểm thử**.
6. Chờ review — chỉnh sửa theo phản hồi (push thêm commit vào cùng nhánh, đừng mở PR mới).

## Kiểm tra trước khi gửi PR

- [ ] Trang chạy được không lỗi console ở chế độ không backend
- [ ] Giao diện nhất quán với Material Design 3 (sáng + tối)
- [ ] Không còn `console.log` thừa, mã bị chú thích hay dữ liệu cá nhân
- [ ] Đã cập nhật `CHANGELOG.md` nếu thay đổi đáng chú ý
- [ ] README hướng dẫn tương ứng (nếu thêm tính năng/cấu hình mới)

---

## English summary

- One PR = one topic. Discuss big changes in an issue first.
- Keep it vanilla JS (ES Modules); do not introduce frameworks or build tools without discussion.
- The frontend must keep working without the backend (local data in `assets/context/`).
- Never commit real personal data — use placeholders like `https://example.com`.
- Follow Conventional Commits (`feat:`, `fix:`, `docs:`, ...).
- Before submitting: no console errors, consistent MD3 look in light/dark, CHANGELOG updated when relevant.
