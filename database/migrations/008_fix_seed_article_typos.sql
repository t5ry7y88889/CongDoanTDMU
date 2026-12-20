-- Migration 008: Fix seed article spelling typos (e.g., "Thủ Dầy Một" -> "Thủ Dầu Một")
-- Safe and idempotent across all text columns in dbo.ARTICLES and dbo.ARTICLE_VARIANTS.

IF OBJECT_ID('dbo.ARTICLES', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.ARTICLES
  SET
    TieuDe = REPLACE(TieuDe, N'Thủ Dầy Một', N'Thủ Dầu Một'),
    TomTat = REPLACE(TomTat, N'Thủ Dầy Một', N'Thủ Dầu Một'),
    NoiDung = REPLACE(NoiDung, N'Thủ Dầy Một', N'Thủ Dầu Một')
  WHERE
    TieuDe LIKE N'%Thủ Dầy Một%'
    OR TomTat LIKE N'%Thủ Dầy Một%'
    OR NoiDung LIKE N'%Thủ Dầy Một%';
END;

IF OBJECT_ID('dbo.ARTICLE_VARIANTS', 'U') IS NOT NULL
  AND COL_LENGTH('dbo.ARTICLE_VARIANTS', 'Title') IS NOT NULL
  AND COL_LENGTH('dbo.ARTICLE_VARIANTS', 'Content') IS NOT NULL
BEGIN
  EXEC(N'
    UPDATE dbo.ARTICLE_VARIANTS
    SET
      Title = REPLACE(Title, N''Thủ Dầy Một'', N''Thủ Dầu Một''),
      Content = REPLACE(Content, N''Thủ Dầy Một'', N''Thủ Dầu Một'')
    WHERE
      Title LIKE N''%Thủ Dầy Một%''
      OR Content LIKE N''%Thủ Dầy Một%'';
  ');
END;
