-- ============================================================================
-- Migration 016: No-Code CMS Support (Pinned Featured Articles + Structured
-- Site Settings & Editable About Page JSON in dbo.SITE_SETTINGS)
-- Idempotent & safe to re-run on TDMU_TradeUnion_DB
-- ============================================================================

-- 1. Add IsPinned BIT column to dbo.ARTICLES for Admin homepage curation
IF OBJECT_ID('dbo.ARTICLES', 'U') IS NOT NULL
   AND COL_LENGTH('dbo.ARTICLES', 'IsPinned') IS NULL
BEGIN
  ALTER TABLE dbo.ARTICLES
    ADD IsPinned BIT NOT NULL CONSTRAINT DF_ARTICLES_IsPinned DEFAULT 0;
END;
GO

-- 2. Seed structured no-code keys in dbo.SITE_SETTINGS (only if missing)
IF OBJECT_ID('dbo.SITE_SETTINGS', 'U') IS NOT NULL
BEGIN
  IF NOT EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'tenure')
    INSERT INTO dbo.SITE_SETTINGS (SettingKey, SettingValue) VALUES ('tenure', N'Nhiệm kỳ 2023 - 2028');

  IF NOT EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'officeEmail')
    INSERT INTO dbo.SITE_SETTINGS (SettingKey, SettingValue) VALUES ('officeEmail', N'vpcongdoan@tdmu.edu.vn');

  IF NOT EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'slogan')
    INSERT INTO dbo.SITE_SETTINGS (SettingKey, SettingValue) VALUES ('slogan', N'Đổi mới - Dân chủ - Đoàn kết - Phát triển');

  IF NOT EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'footerNote')
    INSERT INTO dbo.SITE_SETTINGS (SettingKey, SettingValue) VALUES ('footerNote', N'Đồ án Cơ sở ngành, Viện Công nghệ số, ĐH Thủ Dầu Một · Nhóm thực hiện: Nguyễn Bình Dương, Trần Hồng Thanh, Phạm Anh Tuấn.');

  IF NOT EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'showHomeBanner')
    INSERT INTO dbo.SITE_SETTINGS (SettingKey, SettingValue) VALUES ('showHomeBanner', N'true');

  IF NOT EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'logoUnion')
    INSERT INTO dbo.SITE_SETTINGS (SettingKey, SettingValue) VALUES ('logoUnion', N'/images/logo_cong_doan.png');

  IF NOT EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'logoUniversity')
    INSERT INTO dbo.SITE_SETTINGS (SettingKey, SettingValue) VALUES ('logoUniversity', N'/images/tdmu_mark.png');

  IF NOT EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'aboutPageJson')
    INSERT INTO dbo.SITE_SETTINGS (SettingKey, SettingValue) VALUES (
      'aboutPageJson',
      N'{"heading":"Quá trình hình thành và phát triển","introParagraph":"Công đoàn cơ sở Trường Đại học Thủ Dầu Một tiền thân là Công đoàn Trường Cao đẳng Sư phạm tỉnh Bình Dương, chính thức được thành lập vào ngày 24/06/2009 cùng dấu mốc thành lập Trường Đại học Thủ Dầu Một. Công đoàn Trường là tổ chức chính trị - xã hội của cán bộ, giảng viên, nhân viên và người lao động nhà trường, hoạt động dưới sự lãnh đạo của Đảng ủy Trường và sự chỉ đạo trực tiếp của Liên đoàn Lao động tỉnh Bình Dương.","photoUrl":"/uploads/cadres/gioi-thieu-dai-hoi.jpg","photoCaption":"Đại hội Công đoàn cơ sở Trường Đại học Thủ Dầu Một","facts":[{"val":"24/06/2009","key":"Ngày thành lập"},{"val":"700+","key":"Công đoàn viên"},{"val":"13 BCH · 3 UBKT","key":"Cơ cấu lãnh đạo"},{"val":"3 CĐBP & Tổ CĐ","key":"Mạng lưới trực thuộc"}],"scaleParagraph":"Trải qua quá trình xây dựng và trưởng thành, Công đoàn cơ sở Trường Đại học Thủ Dầu Một hiện quy tụ hơn 700 công đoàn viên là giảng viên, viên chức và người lao động. Bộ máy tổ chức gồm Ban Chấp hành 13 thành viên (1 Chủ tịch, 2 Phó Chủ tịch, 10 Ủy viên), Ủy ban Kiểm tra 3 thành viên, cùng 3 Công đoàn bộ phận và hệ thống các Tổ Công đoàn trực thuộc tại các khoa, viện, trung tâm và phòng ban chức năng.","missionParagraph":"Đại diện, chăm lo và bảo vệ quyền, lợi ích hợp pháp, chính đáng của đoàn viên và người lao động; tham gia quản lý, kiểm tra, giám sát hoạt động tại cơ sở; tuyên truyền, vận động cán bộ, viên chức học tập nâng cao trình độ chuyên môn, kỹ năng nghề nghiệp, chấp hành pháp luật, đồng hành xây dựng Trường Đại học Thủ Dầu Một phát triển bền vững.","highlights":["Cờ thi đua xuất sắc của Tổng Liên đoàn Lao động Việt Nam trao tặng cho Công đoàn cơ sở vững mạnh.","Bằng khen của Chủ tịch UBND tỉnh Bình Dương trong phong trào thi đua lao động giỏi, lao động sáng tạo.","Hệ thống 3 Công đoàn bộ phận và các Tổ Công đoàn trực thuộc phối hợp chăm lo thiết thực đời sống vật chất, tinh thần cho hơn 700 công đoàn viên toàn trường."],"mottoLabel":"Phương châm hành động nhiệm kỳ 2023 - 2028","mottoQuote":"Đổi mới - Dân chủ - Đoàn kết - Phát triển","mottoSub":"Vì quyền lợi hợp pháp, chính đáng của đoàn viên và người lao động Trường Đại học Thủ Dầu Một."}'
    );
END;
GO
