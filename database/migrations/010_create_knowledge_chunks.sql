-- ============================================================================
-- Migration 010: Kho Tri Thuc AI (Hybrid RAG: Lexical + Vector + Lifecycle)
-- Cong Doan Truong Dai hoc Thu Dau Mot (TDMU)
-- ============================================================================

IF OBJECT_ID('dbo.KNOWLEDGE_CHUNKS', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.KNOWLEDGE_CHUNKS (
    ChunkId INT IDENTITY(1,1) PRIMARY KEY,
    SourceType NVARCHAR(40) NOT NULL,
    SourceId NVARCHAR(80) NOT NULL,
    ChunkIndex INT NOT NULL DEFAULT 0,
    Title NVARCHAR(500) NOT NULL,
    SectionHeader NVARCHAR(400) NULL,
    ContentText NVARCHAR(MAX) NOT NULL,
    NormalizedText NVARCHAR(MAX) NOT NULL,
    EffectiveStatus NVARCHAR(20) NOT NULL DEFAULT 'active',
    PublishedDate NVARCHAR(40) NULL,
    MetadataJson NVARCHAR(MAX) NULL,
    ContentHash VARCHAR(64) NOT NULL,
    EmbeddingModel NVARCHAR(80) NULL,
    EmbeddingJson NVARCHAR(MAX) NULL,
    UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
  );

  CREATE UNIQUE INDEX UX_KNOWLEDGE_CHUNKS_SOURCE
    ON dbo.KNOWLEDGE_CHUNKS (SourceType, SourceId, ChunkIndex);

  CREATE INDEX IX_KNOWLEDGE_CHUNKS_STATUS
    ON dbo.KNOWLEDGE_CHUNKS (EffectiveStatus, SourceType);
END
GO
