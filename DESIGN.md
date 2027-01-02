# DESIGN.md — Cổng Thông Tin Công Đoàn TDMU (V7 — Chuẩn Cổng Đại Học Việt Nam)

> Kiến trúc V7 đúc kết từ khảo sát 9 cổng Công đoàn Đại học Việt Nam (`UEH`, `HUCE`, `HUST`, `HCMUTE`, `UIT`, `ĐHQG TP.HCM`, `ĐH Đồng Tháp`, `TDMU`, `Công đoàn TDMU gốc`). Dial: **ENERGY 2 / RHYTHM 2 / MOTION 1**.

## 1. Hệ màu Xanh TDMU – Trắng dịu mắt (0% vàng / cam / nâu / chói)
- **Đóng khung Đầu & Chân:** `--tdmu-navy: #0F3D6E` (Topbar `34px`, Footer). Chữ trắng tương phản `11.0:1` (AAA).
- **Xanh Học thuật chính:** `--tdmu-blue: #154E8A` (Thanh Nav 8 mục `46px`, nút chính, liên kết, nhãn chuyên mục, mã số văn bản). Hover: `--tdmu-blue-hover: #103F70`.
- **Nền xen kẽ & Nhãn nhẹ:** `--tdmu-tint: #F4F7FB` (khối Phúc lợi, hộp Thông báo, thanh tổng quan Khóa X), `--tdmu-subpage-bg: #EEF4FA` (dải tiêu đề trang con), `--tdmu-badge-bg: #EAF2FB` (nền mã văn bản/biểu mẫu/CĐBP).
- **Nền chính (Canvas):** `--bg-white: #FFFFFF`.
- **Chữ đọc (Slate dịu mắt):** `--ink-primary: #1E293B` (`14.6:1`), `--ink-secondary: #475569` (`7.6:1`), `--ink-muted: #526277` (`5.5:1–6.2:1` đạt AA trên cả nền trắng lẫn nền xanh nhạt `#F4F7FB`/`#EEF4FA`/`#EAF2FB`).
- **Đường kẻ:** `--line-subtle: #E2E8F0`, `--line-control: #CBD5E1`, `--line-header: #DCE6F2`.
- **Ngoại lệ trạng thái ngữ nghĩa (nhẹ nhàng, không chói):** Thành công/Còn hiệu lực (`#15803D` / `#F0FDF4` / `#BBF7D0`), Lỗi/Bắt buộc (`#B91C1C` / `#FEF2F2` / `#FECACA`). Tuyệt đối **không dùng vàng `#FFFBEB`/`#FDE68A`/`#B45309`, cam, nâu `#9A4A12`, hay em dash (`—`)**.

## 2. Khung lưới & Kiểu chữ
- **Độ rộng container chuẩn:** `1200px` (`max-width: 1200px` trên toàn bộ cổng công khai, tạo lề thở cân đối trên `1440px`).
- **Font chữ duy nhất:** `Be Vietnam Pro` (`400 / 500 / 600 / 700`), không dùng `800 / 900`, không dùng font `'Plus Jakarta Sans'`. Cỡ chữ tối thiểu `12px`.
- **Số liệu / Mã số:** `JetBrains Mono` (`tabular-nums`) cho số hiệu văn bản, mã `BM-01..05`, số điện thoại, ngày ban hành.
- **Bo góc thống nhất:** `4px` (badge/mã), `6px` (button/input), `8px` (card/panel/modal).

## 3. Đầu trang 3 lớp (`154px`, giữ nguyên 8 mục điều hướng)
1. **Topbar (`34px`, `#0F3D6E`):** Trái = 1 dòng thông báo mới nhất từ DB; Phải = Hotline + link `tdmu.edu.vn` + `Đăng nhập` (hoặc `Phòng Biên Tập` + `Đọc sau` + menu tài khoản).
2. **Masthead (`74px`, `#FFFFFF`):** Trái = Logo kép Công đoàn VN + Cánh hoa Dầu TDMU + tên `"Công đoàn Trường Đại học Thủ Dầu Một"` (`Nhiệm kỳ 2023 - 2028`); Phải = ô `PortalSmartSearch` toàn trang dạng dropdown nổi.
3. **Navbar (`46px`, `#154E8A`, sticky):** Đúng 8 mục gốc: `Trang chủ`, `Giới thiệu`, `Cơ cấu tổ chức`, `Tin tức`, `Phúc lợi đoàn viên`, `Văn bản`, `Biểu mẫu`, `Liên hệ & Góp ý`.

## 4. Nhịp 5 khối Trang chủ
1. **Hero & Thông báo (`8:4` trên `1200px`):** Trái = ảnh sự kiện `16:10` + kicker xanh + H1 + sapo tối đa 2 dòng + bộ chuyển slide `01/04`; Phải = hộp `Thông báo Văn phòng` nền `#F4F7FB` + danh sách `Tin mới nhất` (chỉ tiêu đề + ngày).
2. **Chuyên đề Chiến dịch (dưới Hero, `5:7`, 0 CLS) + 4 tin Hoạt động nổi bật:** Chỉ hiện banner khi Admin bật (`showHomeBanner !== 'false'`).
3. **Chăm lo & Phúc lợi đoàn viên (nền `#F4F7FB` sáng):** 3 thẻ trắng có vạch xanh trên đầu `3px`.
4. **Văn bản chỉ đạo (7/12, có tab lọc trực tiếp) & Biểu mẫu tải nhanh `BM-01..BM-05` (5/12).**
5. **Thanh tổng quan Khóa X (`24/06/2009` · `700+` đoàn viên · `13 Ủy viên BCH · 3 UBKT` · `3 CĐBP · 13 Tổ CĐ`)** + **Footer `#0F3D6E`**.

## 5. Hai khuôn trang con đồng nhất (`SubpageHeader` chung)
- **Dải tiêu đề chung `SubpageHeader`:** Nền `#EEF4FA`, viền dưới `#DCE6F2`, `container` `1200px`, breadcrumb + `<h1>` `26px` + mô tả 1 dòng + slot bên phải (`rightSlot`).
- **Khuôn A (`8:4` + `.portal-sidebar-card`):** `GioiThieu`, `PhucLoiDoanVien`, `LienHe`, `BaiViet`.
- **Khuôn B (Kho dữ liệu `1200px`):** `CoCauToChuc` (thẻ Chủ tịch 2 cột có nhiệm vụ phân công thật), `TinTuc`, `VanBan`, `BieuMau` (lưới 2 cột thẻ nghiệp vụ).

## 6. Không gian Quản trị & Phòng Biên Tập (`ADMIN_WORKSPACE`)
- **Dial thiết kế:** **ENERGY 1 / RHYTHM 2 / MOTION 1** (ưu tiên sự tĩnh tại, độ tin cậy dữ liệu và hiệu năng thao tác của cán bộ Công đoàn).
- **Hệ màu TDMU khóa chuẩn (đồng bộ 100% với Cổng công khai, 0% vàng / cam / nâu / tím / hồng):**
  - Thương hiệu & Tương tác chính: `--tdmu-navy: #0F3D6E` (Thanh điều hướng, tiêu đề nhấn, trạng thái chọn), `--tdmu-blue: #154E8A` (Nút hành động chính, tab đang chọn, vòng focus `:focus-visible`, tương phản `8.4:1` trên trắng), `--tdmu-blue-hover: #103F70`.
  - Nền & Nhãn nhẹ: `--tdmu-tint: #F4F7FB` (nền canvas quản trị và footer modal), `--tdmu-badge-bg: #EAF2FB` (nền nhãn thông tin và vùng chọn nhẹ), `--bg-paper: #FFFFFF` (thẻ dữ liệu, bảng, khung soạn thảo).
  - Chữ đọc (Slate dịu mắt): `--ink-primary: #1E293B` (`14.6:1`), `--ink-secondary: #475569` (`7.6:1`), `--ink-muted: #526277` (`5.5:1` đến `6.2:1`, đạt WCAG AA trên trắng và `#F4F7FB`/`#EAF2FB`).
  - Đường kẻ & Viền điều khiển: `--line-subtle: #DCE6F2` (khung thẻ, ranh giới bảng), `--line-control: #94A3B8` (viền input, select, textarea và nút phụ rõ nét trên nền trắng, đạt chuẩn độ tương phản điều khiển).
- **Trạng thái ngữ nghĩa (mọi cặp màu chữ/nền đều đạt WCAG AA >= 4.5:1):**
  - Thành công (`success`): Chữ `#15803D` / Nền `#F0FDF4` / Viền `#BBF7D0`.
  - Cảnh báo nghiêm trọng / Xóa (`danger`): Chữ `#B91C1C` / Nền `#FEF2F2` / Viền `#FECACA`.
  - Thông tin / Chờ xử lý (`info`): Chữ `#154E8A` / Nền `#EAF2FB` / Viền `#BFDBFE`.
  - Trung tính / Bản nháp (`neutral`): Chữ `#334155` / Nền `#F1F5F9` / Viền `#CBD5E1`.
- **Kiểu chữ & Văn bản:**
  - Font chính duy nhất: `Be Vietnam Pro` (`400 / 500 / 600 / 700`), không dùng `800 / 900`, không dùng `Plus Jakarta Sans`. Cỡ chữ tối thiểu `12px` trên toàn bộ giao diện quản trị.
  - Font số liệu: `JetBrains Mono` (`tabular-nums`) chỉ dùng cho mã định danh, số hiệu văn bản, ngày giờ và bộ đếm thống kê.
  - Quy chuẩn viết: Sentence Case cho tiêu đề trang, tiêu đề bảng và nút bấm; không dùng kicker chữ in hoa cỡ nhỏ dưới `12px`; tuyệt đối không dùng ký tự gạch ngang dài (em dash) trong bất kỳ văn bản giao diện nào.
- **Bo góc & Độ nổi (Elevation):**
  - Bo góc cố định theo cấp bậc: `4px` (`--radius-badge`) cho badge trạng thái và mã số; `6px` (`--radius-control`) cho nút bấm, ô nhập và tab; `8px` (`--radius-card`, `--radius-modal`) cho thẻ dữ liệu, bảng và hộp thoại. Không dùng nút/badge dạng viên thuốc (`999px`).
  - Thẻ dữ liệu phẳng (`border: 1px solid #DCE6F2`, `box-shadow: none`); đổ bóng chỉ dành riêng cho lớp phủ nổi (modal, popover, menu thả xuống).
- **Bộ thành phần dùng chung (`frontend/src/components/admin/common/`):**
  - `AdminPageHeader`, `AdminModal`, `AdminDataState` (`AdminLoadingState`, `AdminErrorState`, `AdminEmptyState`), `AdminStatusBadge`, `AdminImageField`.
  - Khả năng tiếp cận & di động: vòng focus `:focus-visible` (`2px solid #154E8A; outline-offset: 2px`) trên mọi thành phần tương tác kể cả vùng soạn thảo CKEditor; `cursor: pointer` khi khả dụng và `cursor: not-allowed` khi vô hiệu; vùng chạm tối thiểu `44px x 44px` trên màn hình `<= 768px`; tắt toàn bộ chuyển động và icon xoay dưới `prefers-reduced-motion: reduce`.
