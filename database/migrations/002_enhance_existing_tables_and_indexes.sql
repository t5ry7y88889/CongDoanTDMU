-- ============================================================================
-- Migration 002: Nâng cấp cột nghiệp vụ thực tế & Đánh Secondary Indexes
-- Nâng tổng Secondary Indexes của TDMU_TradeUnion_DB từ 0 -> 15+ index tối ưu
-- ============================================================================

-- 1. Mở rộng cột cần thiết cho nghiệp vụ TDMU & bảo vệ PII
IF COL_LENGTH('dbo.UNION_BRANCHES', 'ZaloGroupId') IS NULL
  ALTER TABLE dbo.UNION_BRANCHES ADD ZaloGroupId NVARCHAR(120) NULL;
GO

IF COL_LENGTH('dbo.ARTICLES', 'DeletedAt') IS NULL
  ALTER TABLE dbo.ARTICLES ADD DeletedAt DATETIME2 NULL;
GO

IF COL_LENGTH('dbo.MEMBERS', 'HidePublicPhone') IS NULL
  ALTER TABLE dbo.MEMBERS ADD HidePublicPhone BIT NOT NULL CONSTRAINT DF_MEMBERS_HidePublicPhone DEFAULT 1;
GO

-- 2. Đánh Secondary Indexes chiến lược cho truy vấn Cổng thông tin & Studio AI
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ARTICLES_Status_PublishedAt' AND object_id = OBJECT_ID('dbo.ARTICLES'))
  CREATE NONCLUSTERED INDEX IX_ARTICLES_Status_PublishedAt
  ON dbo.ARTICLES (TrangThai, DeletedAt, NgayXuatBan DESC)
  INCLUDE (TieuDe, Slug, CategoryId, HinhAnhDaiDien, LuotXem, IsAiGenerated);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ARTICLES_CategoryId' AND object_id = OBJECT_ID('dbo.ARTICLES'))
  CREATE NONCLUSTERED INDEX IX_ARTICLES_CategoryId ON dbo.ARTICLES (CategoryId, TrangThai);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_DOCUMENTS_Loai_Ngay' AND object_id = OBJECT_ID('dbo.DOCUMENTS'))
  CREATE NONCLUSTERED INDEX IX_DOCUMENTS_Loai_Ngay ON dbo.DOCUMENTS (LoaiVanBan, HieuLuc, NgayBanHanh DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_TEMPLATES_ChuyenMuc' AND object_id = OBJECT_ID('dbo.TEMPLATES'))
  CREATE NONCLUSTERED INDEX IX_TEMPLATES_ChuyenMuc ON dbo.TEMPLATES (ChuyenMuc, TrangThai);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_WELFARE_Status_ChuyenMuc' AND object_id = OBJECT_ID('dbo.WELFARE_PROGRAMS'))
  CREATE NONCLUSTERED INDEX IX_WELFARE_Status_ChuyenMuc ON dbo.WELFARE_PROGRAMS (TrangThai, ChuyenMuc, NgayTao DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MEMBERS_Branch_Org' AND object_id = OBJECT_ID('dbo.MEMBERS'))
  CREATE NONCLUSTERED INDEX IX_MEMBERS_Branch_Org ON dbo.MEMBERS (MaToCongDoan, MaToChuc, TrangThai);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MEMBER_BOARDS_Org' AND object_id = OBJECT_ID('dbo.MEMBER_BOARDS'))
  CREATE NONCLUSTERED INDEX IX_MEMBER_BOARDS_Org ON dbo.MEMBER_BOARDS (MaToChuc, NhiemKy, ThuTu);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_COMMENTS_Article_Status' AND object_id = OBJECT_ID('dbo.COMMENTS'))
  CREATE NONCLUSTERED INDEX IX_COMMENTS_Article_Status ON dbo.COMMENTS (ArticleId, TrangThai, NgayTao DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_BOOKMARKS_User_Article' AND object_id = OBJECT_ID('dbo.BOOKMARKS'))
  CREATE NONCLUSTERED INDEX IX_BOOKMARKS_User_Article ON dbo.BOOKMARKS (UserId, ArticleId);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_INBOX_Status_NgayGui' AND object_id = OBJECT_ID('dbo.INBOX_FEEDBACK'))
  CREATE NONCLUSTERED INDEX IX_INBOX_Status_NgayGui ON dbo.INBOX_FEEDBACK (TrangThai, NgayGui DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AI_RUNS_Created_Provider' AND object_id = OBJECT_ID('dbo.AI_RUNS'))
  CREATE NONCLUSTERED INDEX IX_AI_RUNS_Created_Provider ON dbo.AI_RUNS (CreatedAt DESC, Provider, Status)
  INCLUDE (TaskType, ModelName, TotalTokens, LatencyMs);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AI_RUNS_ArticleId' AND object_id = OBJECT_ID('dbo.AI_RUNS'))
  CREATE NONCLUSTERED INDEX IX_AI_RUNS_ArticleId ON dbo.AI_RUNS (ArticleId, CreatedAt DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_PUBLISH_JOBS_Queue' AND object_id = OBJECT_ID('dbo.PUBLISH_JOBS'))
  CREATE NONCLUSTERED INDEX IX_PUBLISH_JOBS_Queue ON dbo.PUBLISH_JOBS (TrangThai, ScheduledAt);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AUDIT_LOGS_Entity' AND object_id = OBJECT_ID('dbo.AUDIT_LOGS'))
  CREATE NONCLUSTERED INDEX IX_AUDIT_LOGS_Entity ON dbo.AUDIT_LOGS (EntityType, EntityId, CreatedAt DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MEDIA_ASSETS_Hash' AND object_id = OBJECT_ID('dbo.MEDIA_ASSETS'))
  CREATE NONCLUSTERED INDEX IX_MEDIA_ASSETS_Hash ON dbo.MEDIA_ASSETS (Sha256Hash) WHERE Sha256Hash IS NOT NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MONTHLY_REPORTS_Period' AND object_id = OBJECT_ID('dbo.MONTHLY_REPORTS'))
  CREATE NONCLUSTERED INDEX IX_MONTHLY_REPORTS_Period ON dbo.MONTHLY_REPORTS (NamBaoCao, ThangBaoCao, MaToCongDoan);
GO
