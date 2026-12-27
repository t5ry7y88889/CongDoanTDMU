-- ============================================================================
-- Migration 020: Cleanup Corrupted RAG Junk Board Row & Polluted Scan/PDF
-- Media Assets (Idempotent & Safe to Re-Run on TDMU_TradeUnion_DB)
-- ============================================================================

-- 1. DELETE CORRUPTED SPECIALIZED BOARD ROW (TenToChuc = '1' or <=2 chars with empty description)
--    In TDMU_TradeUnion_DB, specialized boards live in dbo.ORGANIZATIONS (guarded for FK safety).
IF OBJECT_ID('dbo.ORGANIZATIONS', 'U') IS NOT NULL
BEGIN
  DELETE o
  FROM dbo.ORGANIZATIONS o
  WHERE (
      LTRIM(RTRIM(ISNULL(o.TenToChuc, N''))) = N'1'
      OR (
        LEN(LTRIM(RTRIM(ISNULL(o.TenToChuc, N'')))) <= 2
        AND (o.MoTaChucNang IS NULL OR LTRIM(RTRIM(o.MoTaChucNang)) = N'')
      )
    )
    AND (
      OBJECT_ID('dbo.MEMBERS', 'U') IS NULL
      OR NOT EXISTS (SELECT 1 FROM dbo.MEMBERS m WHERE m.MaToChuc = o.MaToChuc)
    )
    AND (
      OBJECT_ID('dbo.MEMBER_BOARDS', 'U') IS NULL
      OR NOT EXISTS (SELECT 1 FROM dbo.MEMBER_BOARDS mb WHERE mb.MaToChuc = o.MaToChuc)
    );
END;

-- Defensive guard if dbo.SPECIALIZED_BOARDS exists in any alternate deployment
IF OBJECT_ID('dbo.SPECIALIZED_BOARDS', 'U') IS NOT NULL
BEGIN
  EXEC sp_executesql N'
    DELETE FROM dbo.SPECIALIZED_BOARDS
    WHERE LTRIM(RTRIM(ISNULL(TenBan, N''''))) = N''1''
       OR (
         LEN(LTRIM(RTRIM(ISNULL(TenBan, N'''')))) <= 2
         AND (MoTa IS NULL OR LTRIM(RTRIM(MoTa)) = N'''')
       );
  ';
END;
GO

-- 2. DELETE CORRESPONDING STALE org_board JUNK CHUNK FROM dbo.KNOWLEDGE_CHUNKS
IF OBJECT_ID('dbo.KNOWLEDGE_CHUNKS', 'U') IS NOT NULL
BEGIN
  DELETE FROM dbo.KNOWLEDGE_CHUNKS
  WHERE SourceType = N'org_board'
    AND (
      LTRIM(RTRIM(ISNULL(Title, N''))) = N'1'
      OR LEN(LTRIM(RTRIM(ISNULL(Title, N'')))) <= 2
    );
END;
GO

-- 3. DELETE POLLUTED B&W SCANNED PDF PAGE CHUNKS FROM dbo.KNOWLEDGE_CHUNKS
--    AND CORRESPONDING ROWS FROM dbo.MEDIA_ASSETS (preserving all real event/article photos)
IF OBJECT_ID('dbo.KNOWLEDGE_CHUNKS', 'U') IS NOT NULL
BEGIN
  DELETE kc
  FROM dbo.KNOWLEDGE_CHUNKS kc
  WHERE kc.SourceType = N'media'
    AND (
      kc.Title LIKE N'scan[_]%'
      OR kc.Title LIKE N'pdf[_]%'
      OR kc.Title LIKE N'docx[_]%'
      OR kc.Title LIKE N'pptx[_]%'
      OR kc.Title LIKE N'xlsx[_]%'
      OR kc.ContentText LIKE N'%/ai[_]extracted/scan[_]%'
      OR kc.ContentText LIKE N'%/ai[_]extracted/pdf[_]%'
      OR kc.ContentText LIKE N'%/uploads/pdf[_]%'
      OR kc.MetadataJson LIKE N'%"fileName":"scan[_]%'
      OR kc.MetadataJson LIKE N'%"fileName":"pdf[_]%'
      OR (
        OBJECT_ID('dbo.MEDIA_ASSETS', 'U') IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM dbo.MEDIA_ASSETS m
          WHERE CAST(m.AssetId AS NVARCHAR(80)) = kc.SourceId
            AND (
              m.FileName LIKE N'scan[_]%'
              OR m.FileName LIKE N'pdf[_]%'
              OR m.ObjectKey LIKE N'%/ai[_]extracted/scan[_]%'
              OR m.ObjectKey LIKE N'%/ai[_]extracted/pdf[_]%'
            )
        )
      )
    );
END;

IF OBJECT_ID('dbo.MEDIA_ASSETS', 'U') IS NOT NULL
BEGIN
  DELETE FROM dbo.MEDIA_ASSETS
  WHERE FileName LIKE N'scan[_]%'
     OR FileName LIKE N'pdf[_]%'
     OR ObjectKey LIKE N'%/ai[_]extracted/scan[_]%'
     OR ObjectKey LIKE N'%/ai[_]extracted/pdf[_]%';
END;
GO
