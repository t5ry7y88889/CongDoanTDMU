# DESIGN.md — Cổng Thông Tin Công Đoàn TDMU (V5.1 TDMU Modern Identity)

> Hệ thống thiết kế hợp nhất giữa **cấu trúc Editorial–Swiss 5 dải sạch sắc nét (từ Google Stitch)** và **bộ nhận diện thương hiệu chính thức của Trường Đại học Thủ Dầu Một (`tdmu.edu.vn`)**: nền trắng tinh hiện đại, Xanh dương Học thuật TDMU, điểm nhấn Cam năng lượng, phông chữ không chân Việt hóa toàn diện và cụm logo kép Công đoàn VN + Cánh hoa Dầu TDMU.

## 1. Nhận diện thương hiệu TDMU
- **Logo kép đầu trang:** Logo Công đoàn Việt Nam (`logo_cong_doan.png`) đặt song song biểu trưng Cánh hoa Dầu TDMU (`tdmu_mark.png`), ngăn cách bằng đường mảnh `1px` — giữ đúng truyền thống của `congdoan.tdmu.edu.vn` theo phong cách hiện đại.
- **Không dùng nền giấy ngà vàng hay phông serif cổ điển** — đồng bộ hoàn toàn tinh thần Đại học số năng động của `tdmu.edu.vn`.

## 2. Hệ màu (đã kiểm định WCAG AA/AAA)
- **Nền & bề mặt:**
  - `--bg-paper` / `--bg-card`: `#FFFFFF` (Trắng tinh hiện đại)
  - `--bg-subtle`: `#F5F7FA` (Xám xanh lạnh dịu mắt cho dải tra cứu, nền Admin & chân trang)
  - `--bg-well`: `#EDF2F7`
  - `--border-subtle`: `#DCE3EC`
- **Màu thương hiệu TDMU:**
  - `--tdmu-navy`: `#004A99` (Xanh dương Học thuật TDMU — `8.61:1` AAA trên `#FFFFFF`, `8.02:1` AAA trên `#F5F7FA`)
  - `--tdmu-navy-hover` / `--tdmu-accent`: `#0D63B8`
  - `--tdmu-accent-soft`: `#EBF3FC`
  - `--tdmu-navy-deep`: `#0B2447` (Dải Phúc lợi đoàn viên & Sidebar Admin)
  - `--tdmu-on-navy-accent`: `#93C5FD` (`8.58:1` AAA trên `#0B2447`)
  - `--tdmu-editorial-accent`: `#C2410C` (Cam TDMU chuẩn tương phản — `5.18:1` AA trên `#FFFFFF`, `4.83:1` AA trên `#F5F7FA`, chỉ dùng cho nhãn chuyên mục & chỉ mục nghiệp vụ)
- **Chữ:** `--text-primary: #0F172A`, `--text-secondary: #334155`, `--text-muted: #526075`.

## 3. Hệ chữ (100% Sans-serif hiện đại + Mono số liệu)
- **Tiêu đề & Giao diện:** `Be Vietnam Pro` (`400 / 500 / 600 / 700 / 800`), tiêu đề lớn viết thường (`font-weight: 700`, `letter-spacing: -0.025em`) — sắc nét, trẻ trung, tối ưu dấu tiếng Việt.
- **Mã số & Dữ liệu bảng:** `JetBrains Mono` (`tabular-nums`) cho số hiệu văn bản (`99/TB-CĐ`, `18/CV-CĐCS`), biểu mẫu (`BM-01`–`BM-05`), ngày tháng và số liệu điều hành.
