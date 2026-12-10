-- ============================================================================
-- Migration 006: Hợp nhất dbo.ARTICLE_AUDITS (41 dòng lịch sử thật) vào bảng
-- kiểm toán thống nhất dbo.AUDIT_LOGS, xóa bỏ bảng trùng dbo.ARTICLE_AUDITS
-- ============================================================================

IF OBJECT_ID('dbo.ARTICLE_AUDITS', 'U') IS NOT NULL
BEGIN
  INSERT INTO dbo.AUDIT_LOGS (
    EntityType, EntityId, Action, ActorUserId, ActorEmail, IpAddress, AfterJson, CreatedAt
  )
  SELECT
    'article',
    CAST(aa.ArticleId AS VARCHAR(64)),
    aa.HanhDong,
    aa.UserId,
    u.Email,
    aa.IpAddress,
    (SELECT aa.GhiChu AS note, a.TieuDe AS title FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
    COALESCE(aa.NgayThucHien, SYSUTCDATETIME())
  FROM dbo.ARTICLE_AUDITS aa
  LEFT JOIN dbo.USERS u ON aa.UserId = u.UserId
  LEFT JOIN dbo.ARTICLES a ON aa.ArticleId = a.ArticleId;

  DROP TABLE dbo.ARTICLE_AUDITS;
END;
GO
