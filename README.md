# Cổng Thông Tin Điện Tử & Phòng Biên Tập AI Đa Kênh — Công Đoàn TDMU

Hệ thống gồm **2 phân hệ cốt lõi**:
1. **Cổng thông tin điện tử Công đoàn Trường Đại học Thủ Dầu Một** (`/`): Tin tức - hoạt động, giới thiệu, cơ cấu tổ chức, chăm lo - phúc lợi, kho văn bản, kho biểu mẫu và hòm thư góp ý đoàn viên (chuẩn responsive Mobile-first & WCAG AA).
2. **Phòng Biên Tập AI Đa Kênh** (`/admin`): Tổng hợp hồ sơ sự kiện (`.docx`, `.pdf`, `.xlsx`, ảnh chụp), biên tập cùng Trợ lý AI đám mây (**Groq Cloud** + **Google Gemini**), thẩm định theo phân quyền (`Admin` / `Editor` / `Contributor`), đặt lịch phát hành đồng bộ lên **Website + Facebook Fanpage + Zalo** và giám sát chỉ số AI thời gian thực (`dbo.AI_RUNS`, `dbo.AUDIT_LOGS`).

---

## Nhóm Thực Hiện (Nhóm 2)
- **Giảng viên hướng dẫn:** ThS. Võ Quốc Lương
- **Sinh viên thực hiện:**
  1. **Nguyễn Bình Dương** (Nhóm trưởng) – MSSV: `2424802010319`
  2. **Trần Hồng Thanh** – MSSV: `2424802010439`
  3. **Phạm Anh Tuấn** – MSSV: `2324802010393`

---

## Công Nghệ Sử Dụng
- **Frontend:** React 19, Vite 8, React Router 7, CKEditor 5, Bootstrap 5, DOMPurify.
- **Backend:** Node.js (`>= 20`), Express 4, JWT + `bcryptjs` RBAC, `helmet`, `express-rate-limit`.
- **Cơ sở dữ liệu:** Microsoft SQL Server 2022 (`TDMU_TradeUnion_DB`, quản lý phiên bản bằng `npm run migrate`) kèm cơ chế tự động dự phòng sang JSON (`server/db.js`) khi phát triển trên máy chưa bật SQL Server.
- **Trợ lý AI & Đa kênh:** Groq Cloud API, Google Gemini API, Facebook Graph API, Zalo OA / Bot (`zca-js`), xuất bản thảo Word (`.docx`) & PDF.

---

## Hướng Dẫn Cài Đặt & Triển Khai Nhanh

### 1. Cài đặt toàn bộ thư viện & build giao diện (1 lệnh duy nhất)
```bash
npm run setup
```

### 2. Cấu hình biến môi trường
Sao chép `.env.example` thành `.env` và điền thông tin kết nối thực tế:
```bash
cp .env.example .env
```
Các biến quan trọng trong `.env`:
- `PORT=3000`
- `JWT_SECRET`: Chuỗi ngẫu nhiên tối thiểu 32 ký tự (bắt buộc ở môi trường `NODE_ENV=production`).
- `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USER`, `DB_PASSWORD`: Kết nối Microsoft SQL Server (nếu chưa bật SQL Server, máy chủ tự khởi tạo CSDL JSON mẫu tại `server/database.json`).
- `GROQ_API_KEY`, `GEMINI_API_KEY`: Khóa API cho Phòng biên tập AI.

### 3. Chạy Migration CSDL SQL Server (khi kết nối MSSQL)
```bash
npm run migrate
```
*(Gợi ý trên Windows: Để dịch vụ SQL Server tự khởi động cùng máy, chạy lệnh PowerShell quyền Administrator: `Set-Service 'MSSQL$MSSQLVESE' -StartupType Automatic; Start-Service 'MSSQL$MSSQLVESE'`).*

### 4. Khởi chạy hệ thống
```bash
npm start
```
- **Cổng thông tin công khai:** `http://localhost:3000`
- **Phòng biên tập & Quản trị:** `http://localhost:3000/admin`
- **Health / Readiness Probes:** `GET /api/healthz` và `GET /api/readyz`

---

## Các Lệnh Phát Triển Thường Dùng

| Lệnh | Chức năng |
| :--- | :--- |
| `npm run setup` | Cài đặt dependencies cả `root` + `frontend` và build bản production |
| `npm run build` | Biên dịch giao diện React (`frontend/dist`) |
| `npm start` | Chạy máy chủ Express phục vụ cả API và SPA tại `PORT` |
| `npm run dev:client` | Chạy Vite HMR dev server (`http://localhost:5173`, proxy `/api` về `:3000`) |
| `npm run lint` | Kiểm tra tĩnh mã nguồn toàn bộ `server/` và `frontend/src/` bằng `oxlint` |
| `npm run migrate` | Chạy các bản cập nhật schema SQL Server theo thứ tự trong `database/migrations/` |
| `npm test` | Chạy bộ kiểm thử tự động bảo mật, RBAC và toàn vẹn CSDL |

---

## Tài Khoản Mặc Định Khi Khởi Tạo (Dev / Demo)

Mật khẩu mặc định cho 4 tài khoản mẫu khi khởi tạo mới: **`Tdmu@2026`** *(đã băm `bcrypt`; bắt buộc đổi mật khẩu ngay khi đưa lên môi trường thật)*:
- **Quản trị viên (`Admin`):** `admin@tdmu.edu.vn`
- **Biên tập viên (`Editor`):** `editor@tdmu.edu.vn`
- **Cộng tác viên (`Contributor`):** `contributor@tdmu.edu.vn`
- **Đoàn viên (`Member`):** `doanvien@tdmu.edu.vn`

---

## Cấu Trúc Thư Mục

```text
├── database/
│   ├── migrations/             # Các bản SQL migration đánh số (001 -> 008, idempotent)
│   └── schema_15_tables_mssql.sql
├── frontend/                   # Ứng dụng React 19 + Vite SPA
│   ├── src/
│   │   ├── components/         # Navbar, Footer, AppDialogs (Toast/Confirm), Admin & Studio modules
│   │   ├── context/            # React Context (Bookmarks...)
│   │   ├── pages/              # Các trang Cổng thông tin & PhongBienTapStudio
│   │   └── utils/              # authFetch, sanitizeHtml (DOMPurify), dialog
│   └── vite.config.js
├── public/                     # Tài nguyên tĩnh (CSS chuẩn Cổng thông tin, ảnh, uploads)
├── server/                     # Backend Node.js / Express
│   ├── controllers/            # Điều phối nghiệp vụ bài viết, AI Agent, đa kênh, phúc lợi
│   ├── db/                     # Công cụ chạy SQL migration (migrator.js)
│   ├── middleware/             # Xác thực JWT & phân quyền RBAC (auth.middleware.js)
│   ├── routes/                 # 12 nhóm REST API phân hệ
│   ├── services/               # Dịch vụ AI, Telemetry (AI_RUNS), Audit Logs, Publish Queue, Zalo/FB
│   ├── tests/                  # Kiểm thử tự động (node:test)
│   ├── db.js                   # CSDL JSON dự phòng & tự khởi tạo dữ liệu mẫu cho máy mới
│   ├── mssql_db.js             # Tầng truy vấn Microsoft SQL Server
│   └── server.js               # Điểm khởi chạy Express HTTP Server
├── .env.example                # Mẫu cấu hình môi trường (không chứa bí mật)
└── package.json                # Kịch bản cài đặt, build, lint, migrate, test
```
