-- ============================================================================
-- Migration 021: Org Cadres, Ban Nu Cong Links, Documents, Notices, Article 23,
-- Monthly Reports & Public Feedback Truth Fixes (Idempotent)
-- Target DB: TDMU_TradeUnion_DB
-- ============================================================================

-- 1. Align CB_018 (ThS. Huỳnh Thị Lệ Kha) & CB_019 (ThS. Hồ Ngọc Trung Kiên)
IF OBJECT_ID('dbo.MEMBERS', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.MEMBERS
  SET HocHamHocVi = N'Thạc sĩ',
      ChucVuChuyenMon = N'Giảng viên Khoa Luật',
      MaToCongDoan = COALESCE(
        (SELECT TOP 1 MaToCongDoan FROM dbo.UNION_BRANCHES WHERE MaDinhDanh = 'TCD_08'),
        8
      )
  WHERE MaCanBo = 'CB_018';

  UPDATE dbo.MEMBERS
  SET HocHamHocVi = N'Thạc sĩ',
      ChucVuCongDoan = N'Tổ trưởng Tổ Công đoàn',
      ChucVuChuyenMon = N'Giảng viên Viện Công nghệ số',
      MaToCongDoan = COALESCE(
        (SELECT TOP 1 MaToCongDoan FROM dbo.UNION_BRANCHES WHERE MaDinhDanh = 'TCD_09'),
        9
      )
  WHERE MaCanBo = 'CB_019';
END;
GO

-- 2. Link Ban Nữ công (MaToChuc = 4) in MEMBER_BOARDS to active BCH cadres whose duties mention Ban Nữ công
IF OBJECT_ID('dbo.MEMBER_BOARDS', 'U') IS NOT NULL
   AND OBJECT_ID('dbo.MEMBERS', 'U') IS NOT NULL
   AND EXISTS (SELECT 1 FROM dbo.ORGANIZATIONS WHERE MaToChuc = 4)
BEGIN
  INSERT INTO dbo.MEMBER_BOARDS (MaNhanSu, MaToChuc, ChucVuTrongBan, NhiemKy, ThuTu, IsPrimary)
  SELECT
    m.MaNhanSu,
    4 AS MaToChuc,
    CASE
      WHEN m.NhiemVuPhanCong LIKE N'%Trưởng ban Nữ công%' THEN N'Trưởng ban Nữ công - Đời sống'
      WHEN m.NhiemVuPhanCong LIKE N'%Thường vụ phụ trách Ban Nữ công%' THEN N'Thường vụ phụ trách Ban Nữ công - Đời sống'
      ELSE N'Thành viên Ban Nữ công - Đời sống'
    END AS ChucVuTrongBan,
    N'2023 - 2028' AS NhiemKy,
    CASE
      WHEN m.NhiemVuPhanCong LIKE N'%Trưởng ban Nữ công%' THEN 1
      WHEN m.NhiemVuPhanCong LIKE N'%Thường vụ phụ trách Ban Nữ công%' THEN 2
      ELSE 3
    END AS ThuTu,
    CAST(0 AS BIT) AS IsPrimary
  FROM dbo.MEMBERS m
  WHERE COALESCE(m.TrangThai, 1) = 1
    AND m.NhiemVuPhanCong LIKE N'%Ban Nữ công%'
    AND NOT EXISTS (
      SELECT 1
      FROM dbo.MEMBER_BOARDS mb
      WHERE mb.MaNhanSu = m.MaNhanSu
        AND mb.MaToChuc = 4
    );
END;
GO

-- 3. Fix DOCUMENTS metadata (#1 expired status, #2 typo, #7 issuer title)
IF OBJECT_ID('dbo.DOCUMENTS', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.DOCUMENTS
  SET HieuLuc = 'het_hieu_luc'
  WHERE DocumentId = 1
     OR SoHieuVanBan = N'85/2015/NĐ-CP';

  UPDATE dbo.DOCUMENTS
  SET TenVanBan = N'Luật Việc làm'
  WHERE DocumentId = 2
     OR SoHieuVanBan = N'38/2013/QH13';

  UPDATE dbo.DOCUMENTS
  SET TenVanBan = REPLACE(TenVanBan, N'Tổng liên đoàn lao động tỉnh Bình Dương', N'Tổng Liên đoàn Lao động Việt Nam'),
      CoQuanBanHanh = N'Tổng Liên đoàn Lao động Việt Nam'
  WHERE DocumentId = 7
     OR SoHieuVanBan = N'2583/TLĐ';
END;
GO

-- 4. Update stale past-tense QUICK_NOTICES #1 ("tháng 10/2026") to current year-end / 2027 notice
IF OBJECT_ID('dbo.QUICK_NOTICES', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.QUICK_NOTICES
  SET TieuDe = N'Chăm lo Tết & Hoạt động 2027:',
      NoiDung = N'Triển khai chương trình chăm lo Tết Nguyên đán 2027 và kế hoạch hoạt động Công đoàn học kỳ II năm học 2026 - 2027.'
  WHERE NoticeId = 1
    AND NoiDung LIKE N'%tháng 10/2026%';
END;
GO

-- 5. Assign a real existing local /uploads/... cover image to ARTICLES #23
IF OBJECT_ID('dbo.ARTICLES', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.ARTICLES
  SET HinhAnhDaiDien = N'/uploads/art_2_cover.jpg'
  WHERE ArticleId = 23
    AND (HinhAnhDaiDien IS NULL OR LTRIM(RTRIM(HinhAnhDaiDien)) = N'');
END;
GO

-- 6. Clear placeholder fake Drive proof URLs in MONTHLY_REPORTS
IF OBJECT_ID('dbo.MONTHLY_REPORTS', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.MONTHLY_REPORTS
  SET LinkMinhChung = NULL
  WHERE LinkMinhChung LIKE N'%minhchung_t8%'
     OR LinkMinhChung LIKE N'%drive.google.com/drive/folders/to%';
END;
GO

-- 7. Seed 2 respectful, anonymized, replied sample feedbacks if INBOX_FEEDBACK is empty
IF OBJECT_ID('dbo.INBOX_FEEDBACK', 'U') IS NOT NULL
BEGIN
  IF NOT EXISTS (SELECT 1 FROM dbo.INBOX_FEEDBACK)
  BEGIN
    INSERT INTO dbo.INBOX_FEEDBACK (
      HoTen, Email, SoDienThoai, DonVi, ChuDe, TieuDe, NoiDung,
      TrangThai, TraLoi, IsAnonymous, NgayGui
    )
    VALUES
    (
      N'Đoàn viên ẩn danh',
      '',
      '',
      N'Ẩn danh',
      N'Góp ý chế độ chính sách',
      N'Đề nghị thông báo sớm lịch khám sức khỏe định kỳ năm 2027 cho giảng viên',
      N'Kính gửi Ban Thường vụ Công đoàn Trường, đề nghị Văn phòng Công đoàn thông báo sớm kế hoạch và khung giờ khám sức khỏe định kỳ năm 2027 trước ít nhất 2 tuần để giảng viên các khoa chủ động sắp xếp lịch giảng dạy và coi thi.',
      'replied',
      N'Ban Thường vụ Công đoàn Trường cảm ơn ý kiến thiết thực của Quý Thầy/Cô. Công đoàn đã phối hợp với Phòng Hành chính và Tổ Y tế đưa yêu cầu công bố lịch khám sớm trước 15 ngày vào kế hoạch chăm lo sức khỏe năm 2027, đồng thời chia khung giờ linh hoạt theo từng Công đoàn bộ phận và Tổ Công đoàn.',
      1,
      DATEADD(DAY, -5, SYSDATETIME())
    ),
    (
      N'Đoàn viên ẩn danh',
      '',
      '',
      N'Ẩn danh',
      N'Hoạt động phong trào & văn thể mỹ',
      N'Đề xuất duy trì giải thể thao giao lưu liên Tổ Công đoàn vào dịp đầu xuân 2027',
      N'Kính gửi Ban Chấp hành Công đoàn, các giải thể thao và hội thi năm vừa qua tạo không khí rất gắn kết giữa các phòng ban, khoa và viện. Mong Công đoàn tiếp tục tổ chức thêm nội dung cầu lông và bóng bàn đôi nam nữ trong quý I/2027.',
      'replied',
      N'Ban Thường vụ Công đoàn Trường ghi nhận và rất hoan nghênh đề xuất của Quý Thầy/Cô. Ban Phong trào đang dự thảo kế hoạch Hội thao Công đoàn đầu năm 2027, trong đó dự kiến bổ sung các nội dung cầu lông, bóng bàn đôi nam nữ và sẽ gửi thông báo chính thức tới 3 Công đoàn bộ phận và 13 Tổ Công đoàn ngay khi ban hành.',
      1,
      DATEADD(DAY, -2, SYSDATETIME())
    );
  END;
END;
GO
