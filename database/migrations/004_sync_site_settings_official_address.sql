-- ============================================================================
-- Migration 004: Cập nhật đúng khóa SettingKey ('address', 'email', 'hotline')
-- theo thông tin chính thức mới nhất của congdoan.tdmu.edu.vn
-- ============================================================================

IF EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'address')
  UPDATE dbo.SITE_SETTINGS
  SET SettingValue = N'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh',
      NgayCapNhat = SYSUTCDATETIME()
  WHERE SettingKey = 'address';

IF EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'email')
  UPDATE dbo.SITE_SETTINGS
  SET SettingValue = N'congdoan@tdmu.edu.vn',
      NgayCapNhat = SYSUTCDATETIME()
  WHERE SettingKey = 'email';

IF EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'hotline')
  UPDATE dbo.SITE_SETTINGS
  SET SettingValue = N'(0274) 3.815.184',
      NgayCapNhat = SYSUTCDATETIME()
  WHERE SettingKey = 'hotline';
GO
