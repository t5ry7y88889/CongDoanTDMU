-- ============================================================================
-- Migration 005: Dọn sạch 4 bảng cũ thừa / trùng chức năng với kiến trúc mới
-- (PUBLISH_LOGS -> PUBLISH_JOBS; WELFARE_FUND, AID_REQUESTS -> bỏ kế toán quỹ;
--  SCHEDULES -> trống không dùng cho cổng truyền thông TDMU)
-- ============================================================================

IF OBJECT_ID('dbo.PUBLISH_LOGS', 'U') IS NOT NULL
  DROP TABLE dbo.PUBLISH_LOGS;
GO

IF OBJECT_ID('dbo.WELFARE_FUND', 'U') IS NOT NULL
  DROP TABLE dbo.WELFARE_FUND;
GO

IF OBJECT_ID('dbo.AID_REQUESTS', 'U') IS NOT NULL
  DROP TABLE dbo.AID_REQUESTS;
GO

IF OBJECT_ID('dbo.SCHEDULES', 'U') IS NOT NULL
  DROP TABLE dbo.SCHEDULES;
GO
