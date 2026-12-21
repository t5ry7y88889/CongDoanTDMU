# DESIGN.md — Cổng Thông Tin Công Đoàn Trường Đại học Thủ Dầu Một (V5 Final Hybrid: Editorial Swiss Portal)

> Hệ thống thiết kế thống nhất cho cả **Cổng thông tin công khai** và **Không gian quản trị nghiệp vụ (`/admin`)**, tổng hợp từ bản thiết kế đã chốt trên Google Stitch (`Final Hybrid: Editorial Swiss Portal`, kết hợp tinh hoa *Editorial Academic Gazette* + *Modern Swiss Institutional Portal*).

## 1. Triết lý thị giác
- **Cổng công khai (Public Portal):** Uy tín học thuật, rõ ràng chuẩn lưới Thụy Sĩ, dễ quét thông tin cho giảng viên/đoàn viên. Dùng đường kẻ mảnh `1px` (`#CFD4DC`) thay cho vỏ hộp thẻ Bootstrap lặp lại; giữ 1 dải nền mực tối (`#0D1B2A`) cho khối Phúc lợi đoàn viên để tạo nhịp sáng–tối có chủ đích.
- **Không gian quản trị (`/admin`):** Tối ưu công năng theo **từng nghiệp vụ** trên nền giấy dịu mắt `#FAF9F6` (giảm mỏi mắt khi cán bộ tác nghiệp dài), thanh điều hướng bên trái mực sâu `#0D1B2A` với điểm nhấn xanh sáng `#A6C8F5`, mã số/số liệu dùng `JetBrains Mono` (`tabular-nums`).

## 2. Hệ màu (đã kiểm định WCAG AA/AAA)
- **Canvas & Surfaces:**
  - `--bg-canvas`: `#FAF9F6` (Alabaster Parchment — nền trang dịu mắt)
  - `--bg-surface`: `#FFFFFF` (Bề mặt chính: Masthead, bảng biểu, ô tra cứu, panel tác nghiệp)
  - `--bg-subtle`: `#F3F2EE` (Stone Low — dải tra cứu nhanh, khung phụ, chân trang)
  - `--bg-well`: `#EAE9E4` (Tonal well nhẹ)
- **Brand & Ink:**
  - `--tdmu-navy`: `#002B52` (Oxford Institutional Navy — tương phản `13.59:1` AAA trên `#FAF9F6`)
  - `--tdmu-cobalt`: `#0F4C81` (Hover / Primary Container)
  - `--tdmu-ink-band`: `#0D1B2A` (Dải nền mực sâu cho Phúc lợi & Sidebar Admin)
  - `--tdmu-ink-accent`: `#A6C8F5` (Nhấn tương tác trên nền tối — `10.11:1` AAA trên `#0D1B2A`)
  - `--tdmu-editorial-accent`: `#7A4608` (Hổ phách đồng — chỉ dùng cho nhãn chuyên mục & chỉ mục nhỏ, `7.37:1` AAA trên `#FAF9F6`)
- **Text & Borders:**
  - `--text-primary`: `#16191D`
  - `--text-secondary`: `#424750` (`8.34:1` AAA trên `#F3F2EE`)
  - `--text-muted`: `#5C6370`
  - `--border-hairline`: `#CFD4DC`
  - `--border-strong`: `#6E747E`

## 3. Hệ chữ (hỗ trợ đầy đủ dấu tiếng Việt)
- **Display & Editorial Headings:** `Newsreader` (600, viết thường chuẩn báo chí — không in hoa toàn bộ).
  - Hero Display: `clamp(28px, 2.8vw, 44px)`, line-height `1.14`, tracking `-0.02em`.
  - Section H2: `clamp(22px, 1.9vw, 30px)`, line-height `1.22`.
  - Article H3: `18px–20px`, line-height `1.34`.
- **UI & Body:** `Be Vietnam Pro` (400 / 500 / 600 / 700), body `15.5px–16px`, line-height `1.6`.
- **Codes, Dates & Telemetry:** `JetBrains Mono` (`12px–13px`, `tabular-nums`) cho số hiệu văn bản (`82/QĐ-LĐLĐ`, `14/KH-CĐCS`), mã biểu mẫu (`BM-01` – `BM-05`), mã hồ sơ góp ý (`#FB-XX`), ngày tháng và số liệu điều hành.

## 4. Hình khối & Đường nét
- Bo góc kiến trúc sắc gọn: `2px` cho ảnh và nhãn số hiệu, `4px` cho nút bấm/ô nhập liệu/thẻ tiện ích, `0` bóng đổ nặng.
- Phân tách bằng đường kẻ mảnh `1px solid #CFD4DC` và bước chuyển sắc độ nền (`#FAF9F6` / `#FFFFFF` / `#F3F2EE` / `#0D1B2A`).
- Container chính `max-width: 1340px`, giữ nguyên thanh điều hướng công khai 8 mục cố định.

## 5. Tư duy thiết kế Admin theo từng nghiệp vụ
1. **Bảng điều hành (`QuanLyBangDieuHanh`):** Hàng đợi quyết định ưu tiên (bài chờ thẩm định, thư góp ý chưa trả lời) + thanh chỉ số ngang dạng sổ cái (`JetBrains Mono`) + 2 luồng giám sát (Xuất bản & Nhật ký AI/Tác nghiệp).
2. **Tin tức & Lịch xuất bản (`QuanLyTinTuc`):** Dải lọc theo vòng đời bài viết (`Nháp → Chờ duyệt → Cần sửa → Đã duyệt → Đã xuất bản`) kèm số đếm trực tiếp và trạng thái phân phối đa kênh (Web/FB/Zalo).
3. **Soạn thảo & Biên tập (`PhongBienTapStudio`):** Khung soạn thảo không xao nhãng trên nền giấy `#FAF9F6`, trợ lý AI RAG + Vision ở thanh bên có kiểm soát.
4. **Hòm thư góp ý (`QuanLyHomThuGopY`):** Giao diện phân loại theo mức độ ưu tiên phản hồi (SLA), mã hồ sơ `#FB-XX` đơn rộng, mẫu trả lời nhanh và gửi email trực tiếp.
5. **Văn bản, Biểu mẫu, Phúc lợi & Tổ chức:** Bảng tra cứu chuẩn Thụy Sĩ (số hiệu `JetBrains Mono`, cột căn thẳng, thao tác gọn trong `RowActionMenu`).
