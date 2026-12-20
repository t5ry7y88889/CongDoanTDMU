-- Migration 012: Fix live scheduled-publish column, repair 4 broken template file paths,
-- clear stale Unsplash URLs on welfare programs, fix BM-05 typo, and remove stray test comment row.

-- 1. Add missing NgayHenGio column to dbo.ARTICLES (fixes every-30s SQL error in server.js)
IF OBJECT_ID('dbo.ARTICLES', 'U') IS NOT NULL
   AND COL_LENGTH('dbo.ARTICLES', 'NgayHenGio') IS NULL
BEGIN
  ALTER TABLE dbo.ARTICLES ADD NgayHenGio DATETIME2 NULL;
END;

-- 2. Repair dbo.TEMPLATES paths so all 5 official union templates resolve to real .docx files on disk
IF OBJECT_ID('dbo.TEMPLATES', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.TEMPLATES
  SET DuongDanFile = N'uploads/templates/BM_01_Don_Gia_Nhap_Cong_Doan.docx',
      DungLuong = N'4.0 KB'
  WHERE MaHieu = N'BM-01/CĐ';

  UPDATE dbo.TEMPLATES
  SET DuongDanFile = N'uploads/templates/BM_02_Mau_Bao_Cao_Thang_To_Cong_Doan.docx',
      DungLuong = N'3.8 KB'
  WHERE MaHieu = N'BM-02/CĐ';

  UPDATE dbo.TEMPLATES
  SET DuongDanFile = N'uploads/templates/BM_03_Don_Ho_Tro_Kho_Khan.docx',
      DungLuong = N'3.7 KB'
  WHERE MaHieu = N'BM-03/CĐ';

  UPDATE dbo.TEMPLATES
  SET DuongDanFile = N'uploads/templates/BM_04_Danh_Gia_Xep_Loai.docx',
      DungLuong = N'3.6 KB'
  WHERE MaHieu = N'BM-04/CĐ';

  UPDATE dbo.TEMPLATES
  SET DuongDanFile = N'uploads/templates/BM_05_Don_Xin_Vay_Von_Quy_Tro_Von.docx',
      DungLuong = N'3.5 KB',
      TenBieuMau = N'Giấy Đề Nghị Hỗ Trợ Vay Vốn Quỹ Trợ Vốn CEP Đoàn Viên'
  WHERE MaHieu = N'BM-05/CĐ';
END;

-- 3. Clear dead Unsplash placeholder URLs from dbo.WELFARE_PROGRAMS
IF OBJECT_ID('dbo.WELFARE_PROGRAMS', 'U') IS NOT NULL
   AND COL_LENGTH('dbo.WELFARE_PROGRAMS', 'HinhAnh') IS NOT NULL
BEGIN
  UPDATE dbo.WELFARE_PROGRAMS
  SET HinhAnh = NULL
  WHERE HinhAnh LIKE N'%unsplash.com%';
END;

-- 4. Remove stray junk comment row ("s") from retired comments table
IF OBJECT_ID('dbo.COMMENTS', 'U') IS NOT NULL
BEGIN
  DELETE FROM dbo.COMMENTS
  WHERE LTRIM(RTRIM(ISNULL(NoiDung, N''))) IN (N's', N'test', N'1', N'123');
END;
