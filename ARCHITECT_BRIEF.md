# ARCHITECT BRIEF — Cổng Thông Tin & Phòng Biên Tập Công Đoàn TDMU

Tài liệu này dành cho **Gemini Web (vai trò Architect / Kiến trúc sư)** để nắm nhanh toàn cảnh dự án, quy chuẩn kỹ thuật và định dạng xuất `PLAN.md` cho **Antigravity (vai trò Editor / Thực thi)**.

- **Repository GitHub:** https://github.com/t5ry7y88889/CongDoanTDMU
- **Nhánh chính:** `main`
- **Tài liệu hệ thống thiết kế:** [`DESIGN.md`](./DESIGN.md)

---

## 1. Tổng quan dự án & Stack kỹ thuật

- **Sản phẩm:** Cổng thông tin điện tử công khai + Phòng Biên tập & Quản trị đa kênh (Web / Facebook Fanpage / Zalo OA / Nhóm Zalo) của **Công đoàn Cơ sở Trường Đại học Thủ Dầu Một (TDMU)**.
- **Frontend:** React 19 + Vite 8 + React Router v7 + Bootstrap 5 (grid/tiện ích) + FontAwesome 6 + CKEditor 5 (`frontend/`). Build ra `frontend/dist/`, được Express phục vụ trực tiếp ở production.
- **Backend:** Node.js + Express (`server/server.js`), xác thực JWT + `bcryptjs`, bảo mật `helmet`, phân quyền RBAC (`admin`, `editor`, `contributor`, `member`).
- **Cơ sở dữ liệu:** Kiến trúc lai **SQL Server (MSSQL 2022)** kèm **JSON fallback** (`server/db.js`, `server/database.json`) tự động hoạt động khi dịch vụ SQL Server cục bộ đang tắt. Các migration SQL nằm ở `server/migrations/` (`001`–`009`).
- **Trợ lý AI biên tập:** Hỗ trợ Gemini / Groq qua API nội bộ (`/api/ai/agent-chat`, `/api/ai/autopilot-generate`, `/api/ai/inline-edit`, `/api/ai/vision-caption`). Không dùng mô hình AI cục bộ nặng.

---

## 2. Cấu trúc thư mục chính

```text
tdmu-congdoan-web/
├── DESIGN.md                        # Hệ thống thiết kế TDMU (ENERGY 1 / RHYTHM 2 / MOTION 1)
├── ARCHITECT_BRIEF.md               # Tài liệu này (ngữ cảnh cho Gemini Web)
├── .geminiignore                    # Chặn rác/nhị phân khỏi agent IDE
├── package.json                     # Script: lint, build, test, start
├── public/
│   ├── css/portal.css               # CSS thống nhất cho toàn bộ Cổng thông tin công khai
│   └── images/                      # Logo TDMU, banner, default-avatar.svg
├── frontend/src/
│   ├── App.jsx                      # Định tuyến SPA (11 tuyến công khai + /admin)
│   ├── context/                     # BookmarkContext.jsx, useBookmarks.js
│   ├── utils/                       # authFetch.js, dialog.js, sanitizeHtml.js
│   ├── components/                  # Navbar, Footer, HeroCarousel, PaginationBar, common/
│   ├── components/admin/            # 11 phân hệ quản trị + Modal thẩm định/đăng nhập/phát hành
│   ├── components/admin/studio/     # Module hóa Phòng Biên tập (studio.css, studioHelpers,
│   │                                # studioChannelText, useZaloBot, useStudioChannels, ...)
│   └── pages/                       # Home, GioiThieu, TinTuc, BaiViet, CoCauToChuc,
│                                    # PhucLoiDoanVien, VanBan, BieuMau, LienHe,
│                                    # DangNhap, HoSoCaNhan, PhongBienTapStudio
└── server/
    ├── server.js                    # Express entry point & static serving
    ├── db.js                        # Bootstrap seed & data access layer
    ├── routes/                      # API REST (/api/articles, /api/auth, /api/org-full-tree, ...)
    ├── services/                    # AI editorial agent, Zalo/FB publisher, SQL sync
    ├── migrations/                  # 001..009 SQL migrations
    └── tests/phase0_phase2.test.js  # Bộ kiểm thử tích hợp & bảo mật (node:test)
```

---

## 3. Ràng buộc bất biến (Invariants — KHÔNG được phá vỡ)

1. **Địa chỉ chính thức TDMU:** Mọi cài đặt/footer/seed bắt buộc giữ chuỗi `Phường Phú Lợi, TP Hồ Chí Minh` (được kiểm tra tự động trong `server/tests/phase0_phase2.test.js`).
2. **Hệ thống thiết kế (`DESIGN.md`):**
   - Bảng màu: Navy `#002855` + nền giấy `#FFFFFF` / `#F7F8FA` + 1 màu nhấn Vàng Huy Hiệu `#D97706` / `#FCD34D`.
   - Font: `Merriweather` (tiêu đề `<h1>`/`<h2>`) + `Plus Jakarta Sans` (`tabular-nums`).
   - Không glassmorphism blur, không gradient nền trang trí, không viền sọc trái trang trí, không ảnh Unsplash giả, không số liệu giả, không `div`/`span` có `onClick`, mỗi trang đúng 1 `<main>` và 1 `<h1>`.
3. **Bảo mật & Auth:** Không mở backdoor token, không hạ chuẩn bcrypt, luôn dùng `setAuthSession`/`clearAuthSession` từ `frontend/src/utils/authFetch.js`.
4. **Dữ liệu kế thừa đã bỏ:** Không đưa lại các khóa legacy (`welfare_fund`, `welfare_transactions`, `aid_requests`, `visitor_sessions`, `schedules`, `publish_logs`) vào `buildBootstrapData()`.

---

## 4. Trạng thái hiện tại (sau commit `f04579e`)

- `npm run lint` (`oxlint`): **0 warnings, 0 errors** trên toàn bộ 104 tệp.
- `npm run build` (`vite build`): **Exit 0** (~1.5s).
- `npm test` (`node --test server/tests/*.test.js`): **7/7 pass**, 1 bài MSSQL tự bỏ qua khi dịch vụ SQL Server đang tắt.
- Kiểm thử trình duyệt trực tiếp (headless Chrome CDP) trên 11 tuyến công khai + 13 phân hệ Admin ở Desktop (`1280×800`), Tablet (`768×1024`), Mobile (`375×812`): **0 lỗi console, 0 tràn ngang, 0 ảnh hỏng, 0 nút thiếu nhãn**.

---

## 5. Quy trình phối hợp Architect (Gemini Web) – Editor (Antigravity)

### Bước 1: Đóng gói ngữ cảnh gửi lên Gemini Web
Chạy tại thư mục gốc dự án để gom toàn bộ mã nguồn sạch (tự tôn trọng `.gitignore`):

```bash
npx repomix --output context-bundle.xml
```

Nếu chỉ cần gom một phân hệ cụ thể:

```bash
npx repomix --include "frontend/src/components/admin/**,server/routes/**" --output context-bundle.xml
```

### Bước 2: Định dạng bắt buộc cho `PLAN.md` do Gemini Web xuất ra
Mỗi kế hoạch chỉ nên gói gọn trong **1 tính năng nhỏ (1–4 tệp liên quan)** và bắt buộc có đủ 4 mục:

1. **Target Files:** Đường dẫn chính xác từng tệp cần tạo mới hoặc chỉnh sửa.
2. **Technical Spec:** Logic thay đổi, tên hàm/component/API, dữ liệu vào–ra, edge cases cần chặn.
3. **Out of Scope:** Các tệp/module tuyệt đối không được chạm tới.
4. **Verification:** Các lệnh kiểm tra bắt buộc sau khi sửa:
   - `npm run lint` (yêu cầu `0 warnings, 0 errors`)
   - `npm run build` (yêu cầu `Exit 0`)
   - `npm test` (yêu cầu `0 fail`)

### Bước 3: Lệnh giao việc cho Antigravity (mở phiên mới)
Lưu đặc tả vào `docs/PLAN.md` rồi gửi lệnh ngắn gọn:

> Đọc kỹ `docs/PLAN.md` và thực thi lần lượt từng hạng mục. Chỉ chỉnh sửa đúng danh sách file trong mục `Target Files`, tuân thủ nghiêm mục `Out of Scope`. Sau khi sửa xong, chạy toàn bộ lệnh trong mục `Verification`; nếu pass hết thì dừng lại và báo cáo ngắn gọn các thay đổi.

### Bước 4: Đẩy ngược diff khi cần review hoặc gặp lỗi khó (quá 2 lượt chưa xanh)
```bash
git diff --output=changes.diff
```
Gửi `changes.diff` + log lỗi về luồng Gemini Web để xuất `FIX_PLAN.md` mới.
