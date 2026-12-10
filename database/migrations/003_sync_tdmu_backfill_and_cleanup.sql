-- ============================================================================
-- Migration 003: Đồng bộ dữ liệu thực tế TDMU, Backfill MEMBER_BOARDS &
-- ARTICLE_VARIANTS, và dọn gọn bảng rác không thuộc cổng truyền thông
-- ============================================================================

-- 1. Backfill MEMBER_BOARDS từ dbo.MEMBERS hiện có
INSERT INTO dbo.MEMBER_BOARDS (MaNhanSu, MaToChuc, ChucVuTrongBan, NhiemKy, ThuTu, IsPrimary)
SELECT m.MaNhanSu, m.MaToChuc, m.ChucVuCongDoan, N'2023 - 2028', 10, 1
FROM dbo.MEMBERS m
WHERE m.MaToChuc IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM dbo.MEMBER_BOARDS mb
    WHERE mb.MaNhanSu = m.MaNhanSu AND mb.MaToChuc = m.MaToChuc AND mb.NhiemKy = N'2023 - 2028'
  );
GO

-- 2. Backfill ARTICLE_VARIANTS từ cột NoiDungFB và NoiDungZalo của dbo.ARTICLES
INSERT INTO dbo.ARTICLE_VARIANTS (ArticleId, ChannelType, TieuDe, NoiDung, IsAiGenerated)
SELECT a.ArticleId, 'facebook', a.TieuDe, a.NoiDungFB, a.IsAiGenerated
FROM dbo.ARTICLES a
WHERE a.NoiDungFB IS NOT NULL AND LTRIM(RTRIM(a.NoiDungFB)) <> ''
  AND NOT EXISTS (
    SELECT 1 FROM dbo.ARTICLE_VARIANTS v WHERE v.ArticleId = a.ArticleId AND v.ChannelType = 'facebook'
  );
GO

INSERT INTO dbo.ARTICLE_VARIANTS (ArticleId, ChannelType, TieuDe, NoiDung, IsAiGenerated)
SELECT a.ArticleId, 'zalo_oa', a.TieuDe, a.NoiDungZalo, a.IsAiGenerated
FROM dbo.ARTICLES a
WHERE a.NoiDungZalo IS NOT NULL AND LTRIM(RTRIM(a.NoiDungZalo)) <> ''
  AND NOT EXISTS (
    SELECT 1 FROM dbo.ARTICLE_VARIANTS v WHERE v.ArticleId = a.ArticleId AND v.ChannelType = 'zalo_oa'
  );
GO

-- 3. Đồng bộ thông tin liên hệ chính thức mới nhất từ congdoan.tdmu.edu.vn
IF EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'contact_address')
  UPDATE dbo.SITE_SETTINGS
  SET SettingValue = N'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh', NgayCapNhat = SYSUTCDATETIME()
  WHERE SettingKey = 'contact_address';

IF EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'contact_email')
  UPDATE dbo.SITE_SETTINGS
  SET SettingValue = N'congdoan@tdmu.edu.vn', NgayCapNhat = SYSUTCDATETIME()
  WHERE SettingKey = 'contact_email';

IF EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'contact_phone')
  UPDATE dbo.SITE_SETTINGS
  SET SettingValue = N'(0274) 3.815.184', NgayCapNhat = SYSUTCDATETIME()
  WHERE SettingKey = 'contact_phone';
GO

-- 4. Gỡ bảng rác ghi mỗi lượt F5 (VISITOR_SESSIONS) và bảng kế toán quỹ trống (WELFARE_TRANSACTIONS)
IF OBJECT_ID('dbo.VISITOR_SESSIONS', 'U') IS NOT NULL
  DROP TABLE dbo.VISITOR_SESSIONS;
GO

IF OBJECT_ID('dbo.WELFARE_TRANSACTIONS', 'U') IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM dbo.WELFARE_TRANSACTIONS)
  DROP TABLE dbo.WELFARE_TRANSACTIONS;
GO
