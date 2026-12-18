# DESIGN.md - Hệ Thống Thiết Kế Cổng Thông Tin & Tòa Soạn Công Đoàn TDMU

## 1. Design Read & Dials

Reading this as: Institutional Trade Union Newsroom & Member Portal for Thu Dau Mot University faculty and staff, in a Vietnamese civic-editorial gazette and newsroom workspace language, dial `ENERGY 1 / RHYTHM 2 / MOTION 1`.

- `Dial: ENERGY 1 / RHYTHM 2 / MOTION 1`
- **ENERGY 1 (Calm Civic Authority):** Tin cậy, chững chạc, ưu tiên độ tương phản chữ và trật tự thông tin của một cơ quan đoàn thể đại học công lập, không dùng màu neon hay hiệu ứng quảng cáo SaaS.
- **RHYTHM 2 (Editorial Variation):** Trang tin tức và trang chủ phân tầng rõ giữa tin tiêu điểm (bố cục bất đối xứng 7/5), lưới bản tin 2 cột và danh mục văn bản hành chính; khu vực Tòa soạn (Admin) dùng dải sổ cái (ledger strip) gọn thay vì lặp lại các hàng thẻ KPI phồng to giống nhau ở mọi trang.
- **MOTION 1 (Restrained Interaction):** Chỉ phản hồi tức thời trên `:hover`, `:active`, `:focus-visible`. Mọi chuyển động tự động trên 5 giây (như slider trang chủ) bắt buộc tôn trọng `prefers-reduced-motion` và có nút Tạm dừng / Tiếp tục tường minh.

---

## 2. Bảng Màu Cốt Lõi (2 Màu Chủ Đạo + 1 Điểm Nhấn Có Chủ Đích)

| Vai trò | Token | Mã màu | Tương phản đo kiểm (WCAG 2.2) | Lý do sử dụng (R-31) |
| :--- | :--- | :--- | :--- | :--- |
| **Core 1: TDMU Navy** | `--tdmu-navy` | `#002855` | `14.75:1` với `#FFFFFF` (AAA) | Màu nhận diện chính thức của Trường Đại học Thủ Dầu Một cho thanh điều hướng, nút hành động chính và tiêu đề mục lớn. |
| **Core 2: Editorial Ink & Paper** | `--bg-paper` / `--bg-canvas` / `--ink-primary` / `--ink-secondary` / `--ink-muted` | `#FFFFFF` / `#F7F8FA` / `#0F172A` / `#334155` / `#475569` | `#475569` trên `#FFFFFF` = `7.00:1` (AAA) | Nền giấy sáng dịu và 3 cấp mực xám xanh đảm bảo đọc văn bản dài và bảng dữ liệu dày không mỏi mắt. |
| **Accent duy nhất: Emblem Gold** | `--tdmu-gold-ink` (nền sáng) / `--tdmu-gold-on-navy` (nền navy) | `#B45309` / `#FCD34D` | `#B45309` trên `#FFFFFF` = `5.02:1` (AA); `#FCD34D` trên `#002855` = `11.4:1` (AAA) | Gợi sắc vàng huy hiệu Công đoàn Việt Nam; chỉ đặt tại vạch mở đầu đường kẻ mục lớn (Identity Motif) và vạch đánh dấu mục đang mở trên thanh điều hướng tối. |

### Màu trạng thái nghiệp vụ (chỉ gắn khi biểu đạt trạng thái thật)
- **Đã xuất bản / Đã phản hồi / Hoạt động:** Chữ `#15803D` (`5.13:1` trên trắng), nền `#F0FDF4`, viền `#BBF7D0`.
- **Chờ thẩm định / Đang thụ lý:** Chữ `#B45309` (`5.02:1` trên trắng), nền `#FFFBEB`, viền `#FDE68A`.
- **Cảnh báo / Đã khóa / Xóa:** Chữ `#B91C1C` (`6.47:1` trên trắng), nền `#FEF2F2`, viền `#FECACA`.

---

## 3. Hệ Chữ (Typography) & Lý Do Chọn (R-06, R-31)

- **Tiêu đề báo chí & bài viết (`--font-editorial`: `'Merriweather', Georgia, serif`):** Font serif hỗ trợ đầy đủ dấu tiếng Việt, tạo giọng điệu báo chí chính thống cho tiêu đề bài báo (`.article-headline`, tiêu điểm trang Tin tức, tiêu đề trang Giới thiệu) và tách biệt rõ nội dung biên tập khỏi các nút điều khiển.
- **Giao diện, biểu mẫu & bảng nghiệp vụ (`--font-sans`: `'Plus Jakarta Sans', system-ui, -apple-system, sans-serif`):** Tối ưu độ rõ nét ở cỡ chữ nhỏ (`12.5px` - `15px`) cho bảng văn bản, danh bạ 16 Tổ công đoàn và Phòng Biên Tập.
- **Số liệu, ngày tháng, số hiệu văn bản:** Áp dụng `font-variant-numeric: tabular-nums` để các cột số liệu, lượt tải và mã văn bản (`08/HD-CĐCS`) thẳng hàng tuyệt đối.

---

## 4. Identity Motif & Quy Tắc Cấu Trúc (R-11, R-12, R-20)

1. **Vạch Kẻ Tòa Soạn TDMU (The Gazette Rule):** Mọi tiêu đề chuyên mục công khai (`.tieudelon`) và tiêu đề phân hệ quản trị đều đặt trên đường kẻ mảnh `2px` gồm đoạn dẫn màu vàng huy hiệu (`36px`, `#D97706`) nối tiếp màu xanh học thuật (`#002855`). Chi tiết nhỏ nhưng nhất quán này tạo dấu ấn riêng của Cổng thông tin Công đoàn TDMU mà không cần dùng thẻ màu loè loẹt.
2. **Phân cấp bo góc có chủ đích (R-11 - không bo tròn kiểu viên thuốc tràn lan):**
   - Khung nội dung & bảng: `8px` (`--radius-card`)
   - Nút bấm, ô nhập liệu, ô chọn: `6px` (`--radius-control`)
   - Nhãn phân loại, mã số hiệu văn bản: `4px` (`--radius-tag`)
   - Hộp thoại nổi (Modal): `10px` (`--radius-modal`)
3. **Độ nổi mặt phẳng (R-12 - mặt nền phẳng, chỉ đổ bóng lớp nổi thật sự):**
   - Mọi khung bài viết, bảng biểu, thẻ cán bộ nằm phẳng trên nền giấy với viền `1px solid #E2E8F0` (`box-shadow: none`).
   - Đổ bóng chỉ dành cho 3 lớp thực sự nổi phía trên trang: thanh điều hướng ghim khi cuộn, menu thả xuống (`RowActionMenu`, dropdown), và hộp thoại Modal / Drawer.
4. **Không lặp khuôn thẻ KPI vô nghĩa ở trang CRUD:** Chỉ Bảng Điều Hành mới có hàng đợi quyết định; các phân hệ danh sách (Banners, Phúc lợi, Cán bộ, Hòm thư, Cơ cấu) tích hợp số đếm trực tiếp vào dải tóm tắt gọn hoặc thanh lọc để đẩy bảng dữ liệu chính lên ngay tầm mắt đầu tiên.
