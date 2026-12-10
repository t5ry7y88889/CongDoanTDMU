-- ============================================================================
-- Migration 007: Làm sạch ảnh chân dung Unsplash lệch giới tính / trùng lặp,
-- chuẩn hóa tên Tổ trưởng mẫu và email công vụ trong TDMU_TradeUnion_DB
-- ============================================================================

-- 1. Xóa toàn bộ URL ảnh Unsplash giả trên dbo.USERS -> dùng avatar thể chế sạch
UPDATE dbo.USERS
SET AvatarUrl = '/images/default-avatar.svg'
WHERE AvatarUrl LIKE '%unsplash.com%' OR AvatarUrl IS NULL OR AvatarUrl = '';
GO

-- 2. Sửa email mẫu 'email@gmail.com' và chuẩn hóa học vị Chủ tịch Công đoàn theo congdoan.tdmu.edu.vn
UPDATE dbo.MEMBERS
SET Email = LOWER(REPLACE(MaCanBo, '_', '')) + '@tdmu.edu.vn'
WHERE Email = 'email@gmail.com' OR Email LIKE '%@gmail.com';

UPDATE dbo.MEMBERS
SET HocHamHocVi = N'ThS.',
    ChucVuChuyenMon = N'Trưởng phòng Đào tạo Đại học'
WHERE Email = 'utltk@tdmu.edu.vn';
GO

-- 3. Chuẩn hóa tên Tổ trưởng còn để chữ giả 'Nguyễn Văn A / Trần Thị B / Lê Văn C'
UPDATE dbo.UNION_BRANCHES SET ToTruong = N'ThS. Lê Thị Kim Út' WHERE MaDinhDanh = 'TCD_01' AND ToTruong LIKE N'%Nguyễn Văn A%';
UPDATE dbo.UNION_BRANCHES SET ToTruong = N'ThS. Phú Thị Tuyết Nga' WHERE MaDinhDanh = 'TCD_02' AND ToTruong LIKE N'%Trần Thị B%';
UPDATE dbo.UNION_BRANCHES SET ToTruong = N'TS. Trần Trọng Danh' WHERE MaDinhDanh = 'TCD_03' AND ToTruong LIKE N'%Lê Văn C%';
GO
