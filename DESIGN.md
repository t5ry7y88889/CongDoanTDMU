# DESIGN.md - Hệ Thống Thiết Kế Cổng Thông Tin & Tòa Soạn Công Đoàn TDMU (v4 Cool Academic)

## 1. Design Read & Dials

Reading this as: Modern Vietnamese University Trade Union Portal & Newsroom for Thu Dau Mot University faculty and staff, in a clean cool-academic editorial language (`ENERGY 2 / RHYTHM 3 / MOTION 1`).

- **Core Temperature:** 100% Cool Blue-Slate unified neutral scale (zero warm cream vs cool grey clashes, zero rusty amber/brown accents).
- **Surface Ladder (`Hallmark craft.md §3`):** Whitespace -> `1px` hairline divider (`#DCE3EE`) -> flat cool well (`#F4F6FA`, no border) -> clean flat surface (`#FFFFFF`). Zero card-in-card nesting, zero decorative 3px colored stripes.
- **Vertical Spine (`Hallmark layout.md §1`):** Locked `8fr : 4fr` editorial axis (`gap: 40px`) aligned from Band 1 down through Band 3; generous vertical breathing room (`56px` band padding).

## 2. Bảng Màu Cốt Lõi (Đo kiểm bằng `antislop-contrast` WCAG 2.2 AA/AAA)

| Vai trò | Token | Mã màu | Tương phản đo kiểm | Lý do sử dụng |
| :--- | :--- | :--- | :--- | :--- |
| **Core 1: Academic Navy** | `--tdmu-navy` / `--tdmu-navy-deep` | `#0B2545` / `#071A33` | `14.22:1` trên `#F4F6FA` (AAA) | Thanh điều hướng, tiêu đề chính, nút hành động chính, chân trang. |
| **Accent duy nhất: Academic Cobalt** | `--tdmu-accent` / `--tdmu-accent-soft` | `#1D4ED8` / `#EFF6FF` | `6.70:1` trên `#FFFFFF`; `6.16:1` trên `#EFF6FF` (AA) | Điểm nhấn có chủ đích (<5% khung nhìn): liên kết đang hover, tab đang chọn, nhãn chuyên mục, focus ring. |
| **Cool Paper & Ink** | `--bg-surface` / `--bg-canvas` / `--text-primary` / `--text-secondary` / `--text-muted` | `#FFFFFF` / `#F4F6FA` / `#0B172A` / `#334155` / `#52627A` | `#52627A` trên `#F4F6FA` = `5.73:1` (AA) | Đồng nhất sắc độ xanh lạnh giúp mắt đọc tài liệu và bản tin dài sạch, thoáng và hiện đại. |
| **On-Navy Highlight** | `--tdmu-on-navy-accent` | `#93C5FD` | `8.53:1` trên `#0B2545` (AAA) | Điểm nhấn phụ nhẹ trên thanh điều hướng tối và chân trang. |

## 3. Tỉ lệ Chữ (Typography Scale — 1440px)

- **Display / Lead H1 (`--font-editorial`: Merriweather):** `clamp(26px, 2.5vw, 36px)`, `line-height: 1.22`, `letter-spacing: -0.02em`, `text-wrap: balance`.
- **Section H2 (`--font-editorial`):** `clamp(20px, 1.65vw, 24px)`, `line-height: 1.3`.
- **Item Title H3:** `16px–17.5px`, `line-height: 1.4`.
- **Body (`--font-sans`: Plus Jakarta Sans):** `15.5px–16px`, `line-height: 1.65`, độ rộng dòng đọc `65–72ch`.
- **Meta & Table (`tabular-nums`):** `13px–13.5px`, viết thường tự nhiên (sentence case), không dùng tracked ALL CAPS.
