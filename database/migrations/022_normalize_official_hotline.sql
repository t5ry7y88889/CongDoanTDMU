-- =========================================================================
-- Migration 022: Normalize official TDMU union hotline to landline only
-- Removes legacy personal mobile suffix (0918.154.609) from SITE_SETTINGS
-- so Navbar, Footer, Login, LienHe and /api/settings stay 100% consistent.
-- =========================================================================

IF OBJECT_ID('dbo.SITE_SETTINGS', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.SITE_SETTINGS
  SET SettingValue = N'(0274) 3.815.184'
  WHERE SettingKey = N'hotline'
    AND (SettingValue LIKE N'%0918%' OR SettingValue LIKE N'%/%');
END;
GO
