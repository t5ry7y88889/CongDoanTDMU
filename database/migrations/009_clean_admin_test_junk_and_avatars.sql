-- Migration 009: Clean test junk records, Unsplash placeholder avatars/banners, and legacy .html banner links.

IF OBJECT_ID('dbo.USERS', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.USERS
  SET Avatar = N'/images/default-avatar.svg'
  WHERE Avatar LIKE N'%unsplash.com%';
END;

IF OBJECT_ID('dbo.BANNERS', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.BANNERS
  SET HinhAnhUrl = N'/images/banner.jpg'
  WHERE HinhAnhUrl LIKE N'%unsplash.com%';

  UPDATE dbo.BANNERS
  SET DuongDanLienKet = REPLACE(DuongDanLienKet, N'.html', N'')
  WHERE DuongDanLienKet LIKE N'%.html';
END;

IF OBJECT_ID('dbo.WELFARE_PROGRAMS', 'U') IS NOT NULL
BEGIN
  DELETE FROM dbo.WELFARE_PROGRAMS
  WHERE MaHieu LIKE N'%TEST%' OR TieuDe LIKE N'Test %';
END;

IF OBJECT_ID('dbo.INBOX_FEEDBACK', 'U') IS NOT NULL
BEGIN
  DELETE FROM dbo.INBOX_FEEDBACK
  WHERE LTRIM(RTRIM(ISNULL(TieuDe, N''))) IN (N'1', N'test', N'123')
     OR LTRIM(RTRIM(ISNULL(TraLoi, N''))) = N'123';
END;
