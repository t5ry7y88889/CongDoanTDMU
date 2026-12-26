-- ============================================================================
-- Migration 017: Track Authenticated Sender Account & Public Anonymity Flag
-- on dbo.INBOX_FEEDBACK (anti-DDoS accountability + public anonymity)
-- Idempotent & safe to re-run on TDMU_TradeUnion_DB
-- ============================================================================

IF OBJECT_ID('dbo.INBOX_FEEDBACK', 'U') IS NOT NULL
BEGIN
  IF COL_LENGTH('dbo.INBOX_FEEDBACK', 'SubmittedByUserId') IS NULL
  BEGIN
    ALTER TABLE dbo.INBOX_FEEDBACK
      ADD SubmittedByUserId INT NULL;
  END;

  IF COL_LENGTH('dbo.INBOX_FEEDBACK', 'IsAnonymous') IS NULL
  BEGIN
    ALTER TABLE dbo.INBOX_FEEDBACK
      ADD IsAnonymous BIT NOT NULL CONSTRAINT DF_INBOX_FEEDBACK_IsAnonymous DEFAULT 0;
  END;
END;
GO

IF OBJECT_ID('dbo.INBOX_FEEDBACK', 'U') IS NOT NULL
   AND NOT EXISTS (
     SELECT 1
     FROM sys.indexes
     WHERE object_id = OBJECT_ID('dbo.INBOX_FEEDBACK')
       AND name = 'IX_INBOX_FEEDBACK_SubmittedByUserId'
   )
BEGIN
  CREATE NONCLUSTERED INDEX IX_INBOX_FEEDBACK_SubmittedByUserId
    ON dbo.INBOX_FEEDBACK (SubmittedByUserId, NgayGui DESC);
END;
GO
