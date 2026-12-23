-- ============================================================================
-- Migration 015: Drop redundant indexes on tiny (<10-row) lookup tables
-- Keeps ONLY high-value secondary indexes on tables that grow over time:
--   ARTICLES, MEMBERS, AUDIT_LOGS, AI_RUNS, KNOWLEDGE_CHUNKS, MEDIA_ASSETS,
--   INBOX_FEEDBACK, DOCUMENTS, TEMPLATES, WELFARE_PROGRAMS, PUBLISH_JOBS, USERS
-- ============================================================================

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_BANNERS_Active_Order' AND object_id = OBJECT_ID('dbo.BANNERS'))
  DROP INDEX IX_BANNERS_Active_Order ON dbo.BANNERS;

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_EXTERNAL_LINKS_Active_Order' AND object_id = OBJECT_ID('dbo.EXTERNAL_LINKS'))
  DROP INDEX IX_EXTERNAL_LINKS_Active_Order ON dbo.EXTERNAL_LINKS;

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_QUICK_NOTICES_Active_Order' AND object_id = OBJECT_ID('dbo.QUICK_NOTICES'))
  DROP INDEX IX_QUICK_NOTICES_Active_Order ON dbo.QUICK_NOTICES;

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_BOOKMARKS_Email_Date' AND object_id = OBJECT_ID('dbo.BOOKMARKS'))
  DROP INDEX IX_BOOKMARKS_Email_Date ON dbo.BOOKMARKS;
GO
