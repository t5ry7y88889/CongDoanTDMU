# DESIGN.md — Cổng Thông Tin Công Đoàn TDMU (V6 Calm TDMU Modern — 60-30-10)

> Thiết kế giữ nguyên ADN nhận diện **Trường Đại học Thủ Dầu Một (`tdmu.edu.vn`)** (logo kép Công đoàn VN + Cánh hoa Dầu TDMU, sans-serif hiện đại Việt hóa, điểm nhấn Xanh dương TDMU + Cam năng lượng có tiết chế) trên nền kiến trúc 5 dải sạch sắc nét, nhưng **giảm triệt để độ chói mắt** theo chuẩn thị giác 60–30–10.

## 1. Quy tắc chống mỏi mắt (60–30–10)
- **60% Nền trung tính dịu:** Canvas `--bg-body: #F4F6F9` (không dùng nền trắng chói cả màn hình), card/bảng `--bg-card: #FFFFFF`, nền phụ `--bg-band-tint: #EEF1F6`.
- **30% Chữ xám than dễ đọc:** Toàn bộ tiêu đề (`h1–h3`), tên cán bộ, nội dung chính và tên văn bản dùng `--text-primary: #182230` (tương phản `14.8:1` AAA trên `#F4F6F9`), chữ phụ `#475569`, chú thích `#5F6D7E`, đường kẻ mảnh `#E2E7EE`.
- **10% Xanh thương hiệu TDMU (`#0B4F9C`):** Chỉ dùng cho nút hành động chính, gạch chân menu active, liên kết tương tác, và mã số văn bản (`#EEF4FB` / `#0B4F9C`). Không tô xanh rực cho hàng loạt tiêu đề hay đoạn văn dài.
- **Nhấn Cam TDMU tiết chế (`#9A4A12`):** Chỉ dùng cho nhãn chuyên mục nhỏ và số lượng việc cần xử lý — không lạm dụng nền vàng/đỏ/xanh lá sặc sỡ.

## 2. Phông chữ & trọng lượng
- **Giao diện & Tiêu đề:** `Be Vietnam Pro` — giới hạn ở `400 / 500 / 600 / 700` (loại bỏ `800 / 900` gây nặng mắt trên dấu tiếng Việt).
- **Cỡ chữ đọc tối thiểu:** `12px` cho nhãn/bảng biểu (bỏ chữ `10px / 10.5px` khó đọc).
- **Mã số & Dữ liệu bảng:** `JetBrains Mono` (`tabular-nums`) cho số hiệu văn bản, mã biểu mẫu `BM-01..BM-05`, mã cán bộ và ngày ban hành.
