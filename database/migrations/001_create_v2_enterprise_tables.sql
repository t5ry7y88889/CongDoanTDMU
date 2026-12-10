-- ============================================================================
-- Migration 001: Khởi tạo các bảng chuẩn Enterprise cho Truyền thông Đa kênh AI
-- và Tổ chức nhân sự kiêm nhiệm (Non-destructive, Idempotent)
-- ============================================================================

-- 1. Bảng theo dõi tác vụ AI thực tế (AI Telemetry & Cost/Governance)
IF OBJECT_ID('dbo.AI_RUNS', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.AI_RUNS (
    RunId BIGINT IDENTITY(1,1) PRIMARY KEY,
    ArticleId INT NULL FOREIGN KEY REFERENCES dbo.ARTICLES(ArticleId) ON DELETE SET NULL,
    UserId INT NULL FOREIGN KEY REFERENCES dbo.USERS(UserId) ON DELETE SET NULL,
    TaskType VARCHAR(60) NOT NULL,
    Provider VARCHAR(30) NOT NULL DEFAULT 'groq',
    ModelName VARCHAR(100) NULL,
    PromptTokens INT NOT NULL DEFAULT 0,
    CompletionTokens INT NOT NULL DEFAULT 0,
    TotalTokens INT NOT NULL DEFAULT 0,
    LatencyMs INT NOT NULL DEFAULT 0,
    Status VARCHAR(20) NOT NULL DEFAULT 'success'
      CONSTRAINT CK_AI_RUNS_Status CHECK (Status IN ('success', 'error', 'timeout', 'rate_limited')),
    ErrorMessage NVARCHAR(1000) NULL,
    MetadataJson NVARCHAR(MAX) NULL,
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
  );
END;
GO

-- 2. Bảng nối nhân sự kiêm nhiệm nhiều Ban theo Nhiệm kỳ (HRM thực tế tại TDMU)
IF OBJECT_ID('dbo.MEMBER_BOARDS', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.MEMBER_BOARDS (
    MemberBoardId INT IDENTITY(1,1) PRIMARY KEY,
    MaNhanSu INT NOT NULL FOREIGN KEY REFERENCES dbo.MEMBERS(MaNhanSu) ON DELETE CASCADE,
    MaToChuc INT NOT NULL FOREIGN KEY REFERENCES dbo.ORGANIZATIONS(MaToChuc) ON DELETE CASCADE,
    ChucVuTrongBan NVARCHAR(120) NULL,
    NhiemKy NVARCHAR(50) NOT NULL DEFAULT N'2023 - 2028',
    ThuTu INT NOT NULL DEFAULT 10,
    IsPrimary BIT NOT NULL DEFAULT 0,
    NgayTao DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_MEMBER_BOARDS_Term UNIQUE (MaNhanSu, MaToChuc, NhiemKy)
  );
END;
GO

-- 3. Bảng biến thể nội dung đa kênh tách khỏi ARTICLES (Web / Facebook / Zalo / Email)
IF OBJECT_ID('dbo.ARTICLE_VARIANTS', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.ARTICLE_VARIANTS (
    VariantId INT IDENTITY(1,1) PRIMARY KEY,
    ArticleId INT NOT NULL FOREIGN KEY REFERENCES dbo.ARTICLES(ArticleId) ON DELETE CASCADE,
    ChannelType VARCHAR(30) NOT NULL
      CONSTRAINT CK_ARTICLE_VARIANTS_Channel CHECK (ChannelType IN ('web', 'facebook', 'zalo_oa', 'zalo_group', 'email')),
    TieuDe NVARCHAR(300) NULL,
    NoiDung NVARCHAR(MAX) NOT NULL,
    Hashtags NVARCHAR(500) NULL,
    IsAiGenerated BIT NOT NULL DEFAULT 0,
    VersionNo INT NOT NULL DEFAULT 1,
    UpdatedBy INT NULL FOREIGN KEY REFERENCES dbo.USERS(UserId) ON DELETE SET NULL,
    UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_ARTICLE_VARIANTS_Channel UNIQUE (ArticleId, ChannelType)
  );
END;
GO

-- 4. Bảng quản lý tài khoản kênh phát hành (Facebook Fanpage, Zalo OA, Zalo Bot)
IF OBJECT_ID('dbo.CHANNEL_ACCOUNTS', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.CHANNEL_ACCOUNTS (
    ChannelAccountId INT IDENTITY(1,1) PRIMARY KEY,
    ChannelType VARCHAR(30) NOT NULL
      CONSTRAINT CK_CHANNEL_ACCOUNTS_Type CHECK (ChannelType IN ('facebook', 'zalo_oa', 'zalo_bot', 'email')),
    DisplayName NVARCHAR(150) NOT NULL,
    ExternalId VARCHAR(120) NULL,
    ConfigJson NVARCHAR(MAX) NULL,
    IsDefault BIT NOT NULL DEFAULT 0,
    IsActive BIT NOT NULL DEFAULT 1,
    LastVerifiedAt DATETIME2 NULL,
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    UpdatedAt DATETIME2 NULL
  );
END;
GO

-- 5. Bảng hàng đợi hẹn giờ & nhật ký phát hành đa kênh chống đăng trùng
IF OBJECT_ID('dbo.PUBLISH_JOBS', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.PUBLISH_JOBS (
    JobId BIGINT IDENTITY(1,1) PRIMARY KEY,
    ArticleId INT NULL FOREIGN KEY REFERENCES dbo.ARTICLES(ArticleId) ON DELETE SET NULL,
    ChannelAccountId INT NULL FOREIGN KEY REFERENCES dbo.CHANNEL_ACCOUNTS(ChannelAccountId) ON DELETE SET NULL,
    ChannelType VARCHAR(30) NOT NULL
      CONSTRAINT CK_PUBLISH_JOBS_Channel CHECK (ChannelType IN ('web', 'facebook', 'zalo_oa', 'zalo_group', 'email')),
    TargetId VARCHAR(150) NULL,
    PayloadJson NVARCHAR(MAX) NULL,
    ScheduledAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    TrangThai VARCHAR(20) NOT NULL DEFAULT 'pending'
      CONSTRAINT CK_PUBLISH_JOBS_Status CHECK (TrangThai IN ('pending', 'processing', 'published', 'failed', 'cancelled')),
    LockedAt DATETIME2 NULL,
    RetryCount INT NOT NULL DEFAULT 0,
    ExternalPostId VARCHAR(150) NULL,
    ExternalPostUrl NVARCHAR(500) NULL,
    ErrorMessage NVARCHAR(1000) NULL,
    CreatedBy INT NULL FOREIGN KEY REFERENCES dbo.USERS(UserId) ON DELETE SET NULL,
    ExecutedAt DATETIME2 NULL,
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
  );
END;
GO

-- 6. Bảng kho lưu trữ tài nguyên Ảnh / PDF / DOCX dùng chung toàn hệ thống
IF OBJECT_ID('dbo.MEDIA_ASSETS', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.MEDIA_ASSETS (
    AssetId INT IDENTITY(1,1) PRIMARY KEY,
    StorageProvider VARCHAR(20) NOT NULL DEFAULT 'local',
    FileName NVARCHAR(255) NOT NULL,
    ObjectKey NVARCHAR(500) NOT NULL,
    ThumbKey NVARCHAR(500) NULL,
    MimeType VARCHAR(100) NOT NULL,
    SizeBytes BIGINT NOT NULL DEFAULT 0,
    Sha256Hash VARCHAR(64) NULL,
    AltText NVARCHAR(500) NULL,
    AiCaption NVARCHAR(1000) NULL,
    UploadedBy INT NULL FOREIGN KEY REFERENCES dbo.USERS(UserId) ON DELETE SET NULL,
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
  );
END;
GO

-- 7. Bảng nhật ký kiểm toán toàn hệ thống (Append-only Governance Log)
IF OBJECT_ID('dbo.AUDIT_LOGS', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.AUDIT_LOGS (
    AuditLogId BIGINT IDENTITY(1,1) PRIMARY KEY,
    EntityType VARCHAR(50) NOT NULL,
    EntityId VARCHAR(64) NULL,
    Action VARCHAR(60) NOT NULL,
    ActorUserId INT NULL FOREIGN KEY REFERENCES dbo.USERS(UserId) ON DELETE SET NULL,
    ActorEmail VARCHAR(150) NULL,
    IpAddress VARCHAR(60) NULL,
    BeforeJson NVARCHAR(MAX) NULL,
    AfterJson NVARCHAR(MAX) NULL,
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
  );
END;
GO
