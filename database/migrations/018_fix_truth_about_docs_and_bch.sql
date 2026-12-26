-- ============================================================================
-- Migration 018: Ground-Truth Sync for About Page (aboutPageJson),
-- Official Document Numbers & Issuers (dbo.DOCUMENTS), and BCH Unit Cleanup
-- (dbo.MEMBERS) based on primary TDMU PDFs & dbo.UNION_BRANCHES.
-- Idempotent & safe to re-run on TDMU_TradeUnion_DB.
-- ============================================================================

-- 1. UPDATE dbo.SITE_SETTINGS ('aboutPageJson') WITH VERIFIED TRUTH
--    - Reflects current affiliation under LĐLĐ TP. Hồ Chí Minh (post-2025
--      administrative merger; previously LĐLĐ tỉnh Bình Dương), verified on
--      official 2026 stamped Kế hoạch số 52/KH-CĐCSĐHTDM.
--    - Removes unsourced awards ("Cờ thi đua...", "Bằng khen UBND...") and
--      uses verifiable highlights backed by Quyết định số 16/QĐ-LĐLĐ (25/10/2023)
--      and live 3 CĐBP / 13 Tổ CĐ network.
IF OBJECT_ID('dbo.SITE_SETTINGS', 'U') IS NOT NULL
BEGIN
  DECLARE @aboutJson NVARCHAR(MAX) = N'{"heading":"Quá trình hình thành và phát triển","introParagraph":"Công đoàn cơ sở Trường Đại học Thủ Dầu Một tiền thân là Công đoàn Trường Cao đẳng Sư phạm tỉnh Bình Dương, chính thức được thành lập vào ngày 24/06/2009 cùng dấu mốc thành lập Trường Đại học Thủ Dầu Một (trước khi sắp xếp đơn vị hành chính năm 2025 trực thuộc Liên đoàn Lao động tỉnh Bình Dương). Công đoàn Trường là tổ chức chính trị - xã hội của cán bộ, giảng viên, nhân viên và người lao động nhà trường, hoạt động dưới sự lãnh đạo của Đảng ủy Trường và sự chỉ đạo trực tiếp của Liên đoàn Lao động TP. Hồ Chí Minh.","photoUrl":"/uploads/cadres/gioi-thieu-dai-hoi.jpg","photoCaption":"Đại hội Công đoàn cơ sở Trường Đại học Thủ Dầu Một","facts":[{"val":"24/06/2009","key":"Ngày thành lập"},{"val":"700+","key":"Công đoàn viên"},{"val":"13 BCH · 3 UBKT","key":"Cơ cấu lãnh đạo"},{"val":"3 CĐBP · 13 Tổ CĐ","key":"Mạng lưới trực thuộc"}],"scaleParagraph":"Trải qua quá trình xây dựng và trưởng thành, Công đoàn cơ sở Trường Đại học Thủ Dầu Một hiện quy tụ hơn 700 công đoàn viên là giảng viên, viên chức và người lao động. Bộ máy tổ chức gồm Ban Chấp hành 13 thành viên (1 Chủ tịch, 2 Phó Chủ tịch, 10 Ủy viên), Ủy ban Kiểm tra 3 thành viên, cùng 3 Công đoàn bộ phận và 13 Tổ Công đoàn trực thuộc tại các khoa, viện, trung tâm và phòng ban chức năng.","missionParagraph":"Đại diện, chăm lo và bảo vệ quyền, lợi ích hợp pháp, chính đáng của đoàn viên và người lao động; tham gia quản lý, kiểm tra, giám sát hoạt động tại cơ sở; tuyên truyền, vận động cán bộ, viên chức học tập nâng cao trình độ chuyên môn, kỹ năng nghề nghiệp, chấp hành pháp luật, đồng hành xây dựng Trường Đại học Thủ Dầu Một phát triển bền vững.","highlights":["Hoạt động dưới sự lãnh đạo của Đảng ủy Trường và sự chỉ đạo trực tiếp của Liên đoàn Lao động TP. Hồ Chí Minh (trước khi sắp xếp đơn vị hành chính năm 2025 trực thuộc Liên đoàn Lao động tỉnh Bình Dương).","Được Ban Thường vụ Liên đoàn Lao động tỉnh Bình Dương công nhận là Công đoàn cơ sở hoàn thành xuất sắc nhiệm vụ năm học 2022 - 2023 theo Quyết định số 16/QĐ-LĐLĐ ngày 25/10/2023.","Hệ thống 3 Công đoàn bộ phận và 13 Tổ Công đoàn trực thuộc phối hợp tổ chức các hoạt động phong trào, văn hóa - thể thao và chăm lo thiết thực đời sống vật chất, tinh thần cho hơn 700 công đoàn viên toàn trường."],"mottoLabel":"Phương châm hành động nhiệm kỳ 2023 - 2028","mottoQuote":"Đổi mới - Dân chủ - Đoàn kết - Phát triển","mottoSub":"Vì quyền lợi hợp pháp, chính đáng của đoàn viên và người lao động Trường Đại học Thủ Dầu Một."}';

  IF EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'aboutPageJson')
    UPDATE dbo.SITE_SETTINGS
    SET SettingValue = @aboutJson,
        NgayCapNhat = SYSUTCDATETIME()
    WHERE SettingKey = 'aboutPageJson';
  ELSE
    INSERT INTO dbo.SITE_SETTINGS (SettingKey, SettingValue)
    VALUES ('aboutPageJson', @aboutJson);
END;
GO

-- 2. FIX REAL DOCUMENT NUMBERS (SoHieuVanBan) & ISSUERS (CoQuanBanHanh)
--    IN dbo.DOCUMENTS (verified directly against official PDFs in
--    public/uploads/documents/; removes repeated KH-CĐCS / CV-TT and vague
--    "Theo văn bản gốc" / "Văn bản pháp luật (lưu trữ tại CĐ TDMU)").
IF OBJECT_ID('dbo.DOCUMENTS', 'U') IS NOT NULL
BEGIN
  -- Doc #2: Luật Việc làm (Luật số 38/2013/QH13 - Quốc hội)
  UPDATE dbo.DOCUMENTS
  SET SoHieuVanBan = N'38/2013/QH13',
      CoQuanBanHanh = N'Quốc hội'
  WHERE TepDinhKem LIKE N'%LUAT_27_Luat_lam_viec.pdf%';

  -- Doc #3: Luật sửa đổi, bổ sung một số điều của Luật BHYT (46/2014/QH13 - Quốc hội)
  UPDATE dbo.DOCUMENTS
  SET SoHieuVanBan = N'46/2014/QH13',
      CoQuanBanHanh = N'Quốc hội'
  WHERE TepDinhKem LIKE N'%LUAT_28_Luat_bao_hiem_y_te_sua_doi_bo_sung_2014.pdf%';

  -- Doc #4: Luật Viên chức (Luật số 58/2010/QH12 - Quốc hội)
  UPDATE dbo.DOCUMENTS
  SET SoHieuVanBan = N'58/2010/QH12',
      CoQuanBanHanh = N'Quốc hội'
  WHERE TepDinhKem LIKE N'%LUAT_29_Luat_vien_chuc.pdf%';

  -- Doc #5: Tài liệu Giới thiệu Luật Tố cáo năm 2018 (Thanh tra Chính phủ - không đánh số hiệu)
  UPDATE dbo.DOCUMENTS
  SET SoHieuVanBan = N'Luật TC 2018',
      CoQuanBanHanh = N'Thanh tra Chính phủ'
  WHERE TepDinhKem LIKE N'%LUAT_24_Gioi_thieu_luat_to_cao_nam_2018.pdf%';

  -- Doc #7: Công văn số 2583/TLĐ (Tổng Liên đoàn Lao động Việt Nam)
  UPDATE dbo.DOCUMENTS
  SET SoHieuVanBan = N'2583/TLĐ',
      CoQuanBanHanh = N'Tổng Liên đoàn Lao động Việt Nam'
  WHERE TepDinhKem LIKE N'%TUYENTRUYEN_22_Cong_van_so_2583_TLd%';

  -- Doc #11: Quyết định số 08/QĐ-CĐĐHTDM (Công đoàn Trường ĐH Thủ Dầu Một)
  UPDATE dbo.DOCUMENTS
  SET SoHieuVanBan = N'08/QĐ-CĐĐHTDM',
      CoQuanBanHanh = N'Công đoàn Trường ĐH Thủ Dầu Một'
  WHERE TepDinhKem LIKE N'%QUYETDINH_02_Quyet_dinh_so_08%';

  -- Doc #17: Công văn số 1630-CV/BTGTU (Ban Tuyên giáo Tỉnh ủy Bình Dương)
  UPDATE dbo.DOCUMENTS
  SET SoHieuVanBan = N'1630-CV/BTGTU',
      CoQuanBanHanh = N'Ban Tuyên giáo Tỉnh ủy Bình Dương'
  WHERE TepDinhKem LIKE N'%TUYENTRUYEN_16_Cong_van_so_1630%';

  -- Doc #19: Kế hoạch số 40/KH-CĐCS (21/05/2024 - kỷ niệm 15 năm đào tạo bậc đại học)
  UPDATE dbo.DOCUMENTS
  SET SoHieuVanBan = N'40/KH-CĐCS',
      CoQuanBanHanh = N'Công đoàn Trường ĐH Thủ Dầu Một'
  WHERE TepDinhKem LIKE N'%KEHOACH_12_Ke_hoach_to_chuc_hoat_dong_chao_mung_ky_niem_15_nam%';

  -- Doc #20: Kế hoạch Tết Trung thu 2024 (bản dự thảo PDF để trống số hiệu -> ghi trung thực KH-CĐCS/2024)
  UPDATE dbo.DOCUMENTS
  SET SoHieuVanBan = N'KH-CĐCS/2024',
      CoQuanBanHanh = N'Công đoàn Trường ĐH Thủ Dầu Một'
  WHERE TepDinhKem LIKE N'%KEHOACH_10_Ke_hoach_to_chuc_tet_Trung_thu_Vui_hoi_trang_ram_Nam_2024.pdf%';

  -- Doc #21: Chương trình hoạt động Công đoàn năm học 2024 - 2025 (Số 55/KH-CĐCS, 18/08/2024)
  UPDATE dbo.DOCUMENTS
  SET SoHieuVanBan = N'55/KH-CĐCS',
      CoQuanBanHanh = N'Công đoàn Trường ĐH Thủ Dầu Một'
  WHERE TepDinhKem LIKE N'%KEHOACH_11_CHUONG_TRINH_HOAT_dONG_CONG_dOAN_NAM_HOC_2024_2025%';

  -- Doc #22: Công văn số 59/CĐCS-ĐHTDM (11/09/2024 - Vận động ủng hộ đồng bào bão số 3)
  UPDATE dbo.DOCUMENTS
  SET SoHieuVanBan = N'59/CĐCS-ĐHTDM',
      CoQuanBanHanh = N'Công đoàn Trường ĐH Thủ Dầu Một'
  WHERE TepDinhKem LIKE N'%TUYENTRUYEN_15_Van_dong_ung_ho_dong_bao_bi_thiet_hai_do_bao_so_3.pdf%';

  -- Doc #23: Kế hoạch số 70/KH-CĐCS (01/11/2024 - chào mừng ngày Nhà giáo Việt Nam 20/11/2024)
  UPDATE dbo.DOCUMENTS
  SET SoHieuVanBan = N'70/KH-CĐCS',
      CoQuanBanHanh = N'Công đoàn Trường ĐH Thủ Dầu Một'
  WHERE TepDinhKem LIKE N'%KEHOACH_08_Ke_hoach_hoat_dong_chao_mung_ngay_Nha_giao_Viet_Nam_20_11_2024.pdf%';

  -- Doc #24: Kế hoạch số 72/KH-CĐCS (01/11/2024 - tập huấn, tuyên truyền, phổ biến Pháp luật 2024)
  UPDATE dbo.DOCUMENTS
  SET SoHieuVanBan = N'72/KH-CĐCS',
      CoQuanBanHanh = N'Công đoàn Trường ĐH Thủ Dầu Một'
  WHERE TepDinhKem LIKE N'%KEHOACH_09_Ke_hoach_tap_huan_tuyen_truyen_pho_bien_Phap_luat_nam_2024.pdf%';

  -- Doc #25: Kế hoạch số 89/KH-CĐCS (19/05/2025 - cuộc thi ảnh "Gia đình trong tôi là ...")
  UPDATE dbo.DOCUMENTS
  SET SoHieuVanBan = N'89/KH-CĐCS',
      CoQuanBanHanh = N'Công đoàn Trường ĐH Thủ Dầu Một'
  WHERE TepDinhKem LIKE N'%KEHOACH_07_Ke_hoach_to_chuc_cuoc_thi_anh_Gia_dinh_trong_toi_la.pdf%';

  -- Doc #26: Kế hoạch số 90/KH-CĐCS (27/05/2025 - giải Bóng đá truyền thống lần thứ X năm 2025)
  UPDATE dbo.DOCUMENTS
  SET SoHieuVanBan = N'90/KH-CĐCS',
      CoQuanBanHanh = N'Công đoàn Trường ĐH Thủ Dầu Một'
  WHERE TepDinhKem LIKE N'%KEHOACH_06_Ke_hoach_to_chuc_giai_Bong_da_truyen_thong%';
END;
GO

-- 3. ALLOW NULL ON dbo.MEMBERS.MaToCongDoan & CLEAN ARTIFICIAL SEED UNIT NOISE
--    - Earlier seed assigned MaToCongDoan = 1, 2, 3, 4, 9, 11, 15 sequentially
--      from MaCanBo (CB_001..CB_015) and shifted rows #10..#13 by +2 during
--      backfill, causing BCH/UBKT leaders to show wrong Tổ Công đoàn names.
--    - Keep verified unit-leader links matching dbo.UNION_BRANCHES.ToTruong:
--        * Huỳnh Thanh Thúy -> TCD_02 (Tổ Công đoàn 2)
--        * Phú Thị Tuyết Nga -> TCD_12 (Tổ CĐ Viện Đào tạo Kiến trúc)
--        * Âu Minh Triết -> TCD_10 (Tổ CĐ Viện Đào tạo Ngoại ngữ)
--        * Hồ Ngọc Trung Kiên -> TCD_09 (Tổ CĐ Viện Công nghệ số)
--    - Clear unverified/sequential MaToCongDoan to NULL for remaining BCH/UBKT.
IF OBJECT_ID('dbo.MEMBERS', 'U') IS NOT NULL
BEGIN
  IF EXISTS (
    SELECT 1
    FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.MEMBERS')
      AND name = 'MaToCongDoan'
      AND is_nullable = 0
  )
  BEGIN
    IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MEMBERS_Active_Org' AND object_id = OBJECT_ID('dbo.MEMBERS'))
      DROP INDEX IX_MEMBERS_Active_Org ON dbo.MEMBERS;

    IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MEMBERS_Branch_Org' AND object_id = OBJECT_ID('dbo.MEMBERS'))
      DROP INDEX IX_MEMBERS_Branch_Org ON dbo.MEMBERS;

    ALTER TABLE dbo.MEMBERS ALTER COLUMN MaToCongDoan INT NULL;

    CREATE NONCLUSTERED INDEX IX_MEMBERS_Branch_Org
      ON dbo.MEMBERS (MaToCongDoan, MaToChuc, TrangThai);

    CREATE NONCLUSTERED INDEX IX_MEMBERS_Active_Org
      ON dbo.MEMBERS (TrangThai, MaToChuc, MaToCongDoan)
      INCLUDE (MaCanBo, HoVaTen, ChucVuCongDoan, AvatarUrl);
  END;
END;
GO

IF OBJECT_ID('dbo.MEMBERS', 'U') IS NOT NULL AND OBJECT_ID('dbo.UNION_BRANCHES', 'U') IS NOT NULL
BEGIN
  -- Clear artificially seeded MaToCongDoan on BCH/UBKT members who are not verified unit leaders
  UPDATE dbo.MEMBERS
  SET MaToCongDoan = NULL
  WHERE HoVaTen LIKE N'%Lê Thị Kim Út%'
     OR HoVaTen LIKE N'%Nguyễn Minh Danh%'
     OR HoVaTen LIKE N'%Phan Nguyễn Quỳnh Anh%'
     OR HoVaTen LIKE N'%Lê Nguyễn Xuân Lan%'
     OR HoVaTen LIKE N'%Phan Nguyễn Hồng Diễm%'
     OR HoVaTen LIKE N'%Võ Nguyễn Đoan Trinh%'
     OR HoVaTen LIKE N'%Nguyễn Võ Thành Long%'
     OR HoVaTen LIKE N'%Võ Quốc Lương%'
     OR HoVaTen LIKE N'%Nguyễn Thị Thanh Thảo%'
     OR HoVaTen LIKE N'%Nguyễn Ngọc Hiền%'
     OR HoVaTen LIKE N'%Nguyễn Văn Trường%';

  -- Clear mis-shifted MaToCongDoan + wrong ChucVuChuyenMon on Trần Đức Hoàn
  -- (previously copied from Huỳnh Thanh Thúy's Tổ Công đoàn 2 due to +2 ID shift)
  UPDATE dbo.MEMBERS
  SET MaToCongDoan = NULL,
      ChucVuChuyenMon = CASE
        WHEN ChucVuChuyenMon LIKE N'%Tổ trưởng Tổ Công đoàn 2%' THEN NULL
        ELSE ChucVuChuyenMon
      END
  WHERE HoVaTen LIKE N'%Trần Đức Hoàn%';

  -- Fix verified unit leaders matching dbo.UNION_BRANCHES.ToTruong
  UPDATE dbo.MEMBERS
  SET MaToCongDoan = (SELECT TOP 1 MaToCongDoan FROM dbo.UNION_BRANCHES WHERE MaDinhDanh = 'TCD_02'),
      ChucVuChuyenMon = N'Tổ trưởng Tổ Công đoàn 2'
  WHERE HoVaTen LIKE N'%Huỳnh Thanh Thúy%';

  UPDATE dbo.MEMBERS
  SET MaToCongDoan = (SELECT TOP 1 MaToCongDoan FROM dbo.UNION_BRANCHES WHERE MaDinhDanh = 'TCD_12'),
      ChucVuChuyenMon = N'Tổ trưởng Tổ CĐ Viện Đào tạo Kiến trúc'
  WHERE HoVaTen LIKE N'%Phú Thị Tuyết Nga%';

  UPDATE dbo.MEMBERS
  SET MaToCongDoan = (SELECT TOP 1 MaToCongDoan FROM dbo.UNION_BRANCHES WHERE MaDinhDanh = 'TCD_10'),
      ChucVuChuyenMon = N'Tổ trưởng Tổ CĐ Viện Đào tạo Ngoại ngữ'
  WHERE HoVaTen LIKE N'%Âu Minh Triết%';

  UPDATE dbo.MEMBERS
  SET MaToCongDoan = (SELECT TOP 1 MaToCongDoan FROM dbo.UNION_BRANCHES WHERE MaDinhDanh = 'TCD_09')
  WHERE HoVaTen LIKE N'%Hồ Ngọc Trung Kiên%';
END;
GO
