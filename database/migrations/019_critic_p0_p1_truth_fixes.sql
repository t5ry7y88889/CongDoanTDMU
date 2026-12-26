-- ============================================================================
-- Migration 019: P0/P1 Ground-Truth Fixes Verified Against Stamped Official
-- PDFs (QUYETDINH_02 / 08/QĐ-CĐĐHTDM, QUYETDINH_04 / 206..211/QĐ-LĐLĐ,
-- and template PDF binary metadata).
-- Idempotent & safe to re-run on TDMU_TradeUnion_DB.
-- ============================================================================

-- 1. FIX EXECUTIVE COMMITTEE MEMBER NAME: Nguyễn Võ Thành Long -> Nguyễn Vương Thành Long
--    Verified against stamped QUYETDINH_04 (206/QĐ-LĐLĐ) & QUYETDINH_02 (08/QĐ-CĐĐHTDM).
IF OBJECT_ID('dbo.MEMBERS', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.MEMBERS
  SET HoVaTen = N'ThS. Nguyễn Vương Thành Long'
  WHERE HoVaTen LIKE N'%Nguyễn Võ Thành Long%';
END;

IF OBJECT_ID('dbo.USERS', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.USERS
  SET HoTen = N'ThS. Nguyễn Vương Thành Long'
  WHERE HoTen LIKE N'%Nguyễn Võ Thành Long%';
END;
GO

-- 2. SYNC ALL 13 BCH MEMBERS' NhiemVuPhanCong & ChucVuCongDoan TO STAMPED QĐ 08/QĐ-CĐĐHTDM
--    First clause (before ';') is concise & accurate for direct card summary rendering.
IF OBJECT_ID('dbo.MEMBERS', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.MEMBERS
  SET NhiemVuPhanCong = N'Phụ trách chung công tác Công đoàn; Thường vụ phụ trách Ban Nữ công - Đời sống và Ban Hành chính - Hậu cần (QĐ 08/QĐ-CĐĐHTDM).'
  WHERE HoVaTen LIKE N'%Lê Thị Kim Út%';

  UPDATE dbo.MEMBERS
  SET NhiemVuPhanCong = N'Chủ nhiệm Ủy ban Kiểm tra, Thường vụ phụ trách Ban Tư tưởng - Thi đua; chỉ đạo công tác kiểm tra, giám sát và thi đua (QĐ 08/QĐ-CĐĐHTDM).'
  WHERE HoVaTen LIKE N'%Nguyễn Minh Danh%';

  UPDATE dbo.MEMBERS
  SET NhiemVuPhanCong = N'Thường vụ phụ trách Ban Phong trào và Ban Truyền thông; chỉ đạo các hoạt động văn hóa, thể thao và truyền thông Công đoàn (QĐ 08/QĐ-CĐĐHTDM).'
  WHERE HoVaTen LIKE N'%Phan Nguyễn Quỳnh Anh%';

  UPDATE dbo.MEMBERS
  SET NhiemVuPhanCong = N'Trưởng ban Hành chính - Hậu cần; Thành viên Ban Nữ công - Đời sống (QĐ 08/QĐ-CĐĐHTDM).'
  WHERE HoVaTen LIKE N'%Lê Nguyễn Xuân Lan%';

  UPDATE dbo.MEMBERS
  SET NhiemVuPhanCong = N'Trưởng ban Nữ công - Đời sống; điều phối công tác nữ công và chăm lo đời sống đoàn viên (QĐ 08/QĐ-CĐĐHTDM).'
  WHERE HoVaTen LIKE N'%Phan Nguyễn Hồng Diễm%';

  UPDATE dbo.MEMBERS
  SET NhiemVuPhanCong = N'Trưởng ban Tư tưởng - Thi đua; điều phối công tác tuyên truyền tư tưởng và thi đua khen thưởng (QĐ 08/QĐ-CĐĐHTDM).'
  WHERE HoVaTen LIKE N'%Võ Nguyễn Đoan Trinh%';

  UPDATE dbo.MEMBERS
  SET NhiemVuPhanCong = N'Thành viên Ban Tư tưởng - Thi đua; phối hợp triển khai công tác tuyên truyền và phong trào thi đua (QĐ 08/QĐ-CĐĐHTDM).'
  WHERE HoVaTen LIKE N'%Nguyễn Vương Thành Long%';

  UPDATE dbo.MEMBERS
  SET NhiemVuPhanCong = N'Trưởng ban Phong trào; điều phối các hoạt động phong trào, văn hóa và thể thao toàn trường (QĐ 08/QĐ-CĐĐHTDM).'
  WHERE HoVaTen LIKE N'%Trần Đức Hoàn%';

  UPDATE dbo.MEMBERS
  SET NhiemVuPhanCong = N'Trưởng ban Truyền thông; phụ trách công tác truyền thông và cổng thông tin Công đoàn Trường (QĐ 08/QĐ-CĐĐHTDM).'
  WHERE HoVaTen LIKE N'%Võ Quốc Lương%';

  UPDATE dbo.MEMBERS
  SET NhiemVuPhanCong = N'Thành viên Ban Nữ công - Đời sống; kiêm Tổ trưởng Tổ Công đoàn 2 (QĐ 08/QĐ-CĐĐHTDM).'
  WHERE HoVaTen LIKE N'%Huỳnh Thanh Thúy%';

  UPDATE dbo.MEMBERS
  SET NhiemVuPhanCong = N'Thành viên Ban Truyền thông; kiêm Tổ trưởng Tổ CĐ Viện Đào tạo Kiến trúc (QĐ 08/QĐ-CĐĐHTDM).'
  WHERE HoVaTen LIKE N'%Phú Thị Tuyết Nga%';

  UPDATE dbo.MEMBERS
  SET NhiemVuPhanCong = N'Thành viên Ban Phong trào; kiêm Tổ trưởng Tổ CĐ Viện Đào tạo Ngoại ngữ (QĐ 08/QĐ-CĐĐHTDM).'
  WHERE HoVaTen LIKE N'%Âu Minh Triết%';

  -- QĐ 08/QĐ-CĐĐHTDM lists Lý Thị Minh Nga as Kế toán Công đoàn;
  -- Nguyễn Thị Thanh Thảo is Ủy viên BCH (Thành viên Ban Tư tưởng - Thi đua & Ban Phong trào).
  UPDATE dbo.MEMBERS
  SET ChucVuCongDoan = N'Ủy viên Ban Chấp hành',
      NhiemVuPhanCong = N'Thành viên Ban Tư tưởng - Thi đua và Ban Phong trào; phối hợp triển khai công tác thi đua và phong trào cơ sở (QĐ 08/QĐ-CĐĐHTDM).'
  WHERE HoVaTen LIKE N'%Nguyễn Thị Thanh Thảo%';
END;

IF OBJECT_ID('dbo.MEMBER_BOARDS', 'U') IS NOT NULL AND OBJECT_ID('dbo.MEMBERS', 'U') IS NOT NULL
BEGIN
  UPDATE mb
  SET mb.ChucVuTrongBan = N'Ủy viên Ban Chấp hành'
  FROM dbo.MEMBER_BOARDS mb
  JOIN dbo.MEMBERS m ON mb.MaNhanSu = m.MaNhanSu
  WHERE m.HoVaTen LIKE N'%Nguyễn Thị Thanh Thảo%'
    AND mb.ChucVuTrongBan LIKE N'%Kế toán%';
END;
GO

-- 3. FIX EXTERNAL LINK #4 URL (LĐLĐ TP. Hồ Chí Minh)
IF OBJECT_ID('dbo.EXTERNAL_LINKS', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.EXTERNAL_LINKS
  SET TenLienKet = N'Liên đoàn Lao động TP. Hồ Chí Minh',
      DuongDanUrl = N'https://congdoantphochiminh.org.vn/'
  WHERE TenLienKet LIKE N'%TP. Hồ Chí Minh%'
     OR DuongDanUrl LIKE N'%binhduong.congdoan.vn%'
     OR DuongDanUrl LIKE N'%congdoanbinhduong.org.vn%'
     OR LinkId = 4;
END;
GO

-- 4. PIN FLAGSHIP INSTITUTIONAL ARTICLE #5 (IsPinned = 1; others = 0)
IF OBJECT_ID('dbo.ARTICLES', 'U') IS NOT NULL
   AND COL_LENGTH('dbo.ARTICLES', 'IsPinned') IS NOT NULL
BEGIN
  UPDATE dbo.ARTICLES
  SET IsPinned = CASE WHEN ArticleId = 5 THEN 1 ELSE 0 END;
END;
GO

-- 5. FIX DOCUMENT #21 ALL-CAPS TITLE & CLEAN /bieu-mau TEMPLATE METADATA
IF OBJECT_ID('dbo.DOCUMENTS', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.DOCUMENTS
  SET TenVanBan = N'Chương trình hoạt động Công đoàn năm học 2024 - 2025 (Từ tháng 8/2024 - tháng 8/2025)'
  WHERE DocumentId = 21
     OR SoHieuVanBan = N'55/KH-CĐCS'
     OR TepDinhKem LIKE N'%KEHOACH_11_CHUONG_TRINH_HOAT_dONG_CONG_dOAN_NAM_HOC_2024_2025%';
END;

IF OBJECT_ID('dbo.TEMPLATES', 'U') IS NOT NULL
BEGIN
  -- Remove leaked scraping note on Template #1 (PDF-BC-2024)
  UPDATE dbo.TEMPLATES
  SET MoTa = N'Biểu mẫu báo cáo tháng cập nhật năm 2024 dành cho các Công đoàn bộ phận và Tổ Công đoàn.'
  WHERE TemplateId = 1 OR MaHieu = 'PDF-BC-2024';

  -- Fix contradictory 2017-10-02 date on Template #4 (PDF-DGN-2024) to verified PDF CreationDate 2024-10-21
  UPDATE dbo.TEMPLATES
  SET NgayTao = '2024-10-21 08:35:27',
      MoTa = N'Đơn xin gia nhập Công đoàn bản cập nhật ngày 21/10/2024 dành cho cán bộ, giảng viên và người lao động Trường ĐH Thủ Dầu Một.'
  WHERE TemplateId = 4 OR MaHieu = 'PDF-DGN-2024';
END;
GO
