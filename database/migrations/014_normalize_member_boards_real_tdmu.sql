-- ============================================================================
-- Migration 014: Normalize dbo.MEMBER_BOARDS N:N linkage with real TDMU 2023-2028 roster
-- Exact official counts from congdoan.tdmu.edu.vn:
--   - Ban Thường vụ (MaToChuc = 1): 3 members (#1, #2, #3)
--   - Ban Chấp hành (MaToChuc = 2): 13 members (#1..#7, #10..#15)
--   - Ủy ban Kiểm tra (MaToChuc = 3): 3 members (#2, #16, #17)
-- Removes stale/misassigned links (inactive student #19 & misassigned UBKT on #4).
-- ============================================================================

IF OBJECT_ID('dbo.MEMBER_BOARDS', 'U') IS NOT NULL
   AND OBJECT_ID('dbo.MEMBERS', 'U') IS NOT NULL
BEGIN
  -- 1. Remove stale inactive member links & misassigned UBKT link on Lê Nguyễn Xuân Lan (#4)
  DELETE mb
  FROM dbo.MEMBER_BOARDS mb
  JOIN dbo.MEMBERS m ON mb.MaNhanSu = m.MaNhanSu
  WHERE COALESCE(m.TrangThai, 1) = 0;

  DELETE mb
  FROM dbo.MEMBER_BOARDS mb
  JOIN dbo.MEMBERS m ON mb.MaNhanSu = m.MaNhanSu
  WHERE m.HoVaTen LIKE N'%Lê Nguyễn Xuân Lan%' AND mb.MaToChuc = 3;

  -- 2. Ensure exact 3 Ban Thường vụ (MaToChuc = 1)
  INSERT INTO dbo.MEMBER_BOARDS (MaNhanSu, MaToChuc, ChucVuTrongBan, NhiemKy, ThuTu, IsPrimary)
  SELECT m.MaNhanSu, 1, m.ChucVuCongDoan, N'2023 - 2028',
         CASE
           WHEN m.HoVaTen LIKE N'%Lê Thị Kim Út%' THEN 1
           WHEN m.HoVaTen LIKE N'%Nguyễn Minh Danh%' THEN 2
           ELSE 3
         END,
         1
  FROM dbo.MEMBERS m
  WHERE COALESCE(m.TrangThai, 1) = 1
    AND (m.HoVaTen LIKE N'%Lê Thị Kim Út%' OR m.HoVaTen LIKE N'%Nguyễn Minh Danh%' OR m.HoVaTen LIKE N'%Phan Nguyễn Quỳnh Anh%')
    AND NOT EXISTS (
      SELECT 1 FROM dbo.MEMBER_BOARDS mb
      WHERE mb.MaNhanSu = m.MaNhanSu AND mb.MaToChuc = 1 AND mb.NhiemKy = N'2023 - 2028'
    );

  -- 3. Ensure all 13 Ban Chấp hành members have MaToChuc = 2 link
  INSERT INTO dbo.MEMBER_BOARDS (MaNhanSu, MaToChuc, ChucVuTrongBan, NhiemKy, ThuTu, IsPrimary)
  SELECT m.MaNhanSu, 2, COALESCE(m.ChucVuCongDoan, N'Ủy viên Ban Chấp hành'), N'2023 - 2028', m.MaNhanSu,
         CASE WHEN m.MaToChuc = 2 THEN 1 ELSE 0 END
  FROM dbo.MEMBERS m
  WHERE COALESCE(m.TrangThai, 1) = 1
    AND m.MaToChuc IN (1, 2)
    AND NOT EXISTS (
      SELECT 1 FROM dbo.MEMBER_BOARDS mb
      WHERE mb.MaNhanSu = m.MaNhanSu AND mb.MaToChuc = 2 AND mb.NhiemKy = N'2023 - 2028'
    );

  -- 4. Ensure exact 3 Ủy ban Kiểm tra (MaToChuc = 3): Nguyễn Minh Danh, Nguyễn Ngọc Hiền, Nguyễn Văn Trường
  INSERT INTO dbo.MEMBER_BOARDS (MaNhanSu, MaToChuc, ChucVuTrongBan, NhiemKy, ThuTu, IsPrimary)
  SELECT m.MaNhanSu, 3,
         CASE WHEN m.HoVaTen LIKE N'%Nguyễn Minh Danh%' THEN N'Chủ nhiệm Ủy ban Kiểm tra' ELSE N'Ủy viên Ủy ban Kiểm tra' END,
         N'2023 - 2028',
         CASE WHEN m.HoVaTen LIKE N'%Nguyễn Minh Danh%' THEN 1 ELSE m.MaNhanSu END,
         CASE WHEN m.MaToChuc = 3 THEN 1 ELSE 0 END
  FROM dbo.MEMBERS m
  WHERE COALESCE(m.TrangThai, 1) = 1
    AND (m.HoVaTen LIKE N'%Nguyễn Minh Danh%' OR m.HoVaTen LIKE N'%Nguyễn Ngọc Hiền%' OR m.HoVaTen LIKE N'%Nguyễn Văn Trường%')
    AND NOT EXISTS (
      SELECT 1 FROM dbo.MEMBER_BOARDS mb
      WHERE mb.MaNhanSu = m.MaNhanSu AND mb.MaToChuc = 3 AND mb.NhiemKy = N'2023 - 2028'
    );
END;
GO
