/**
 * ============================================================================
 * VERSIONED SQL MIGRATION RUNNER (TDMU_TradeUnion_DB)
 * Chạy các file database/migrations/*.sql theo thứ tự tăng dần,
 * theo dõi trạng thái trong bảng dbo.SCHEMA_MIGRATIONS (Idempotent & Safe).
 * ============================================================================
 */

require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sql = require('mssql');
const bcrypt = require('bcryptjs');

function getSqlConfig() {
  return {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    server: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '56205', 10),
    database: process.env.DB_DATABASE || 'TDMU_TradeUnion_DB',
    options: {
      encrypt: process.env.DB_ENCRYPT === 'true',
      trustServerCertificate: process.env.DB_TRUST_CERT !== 'false',
      connectTimeout: 8000
    }
  };
}

function splitSqlBatches(sqlText) {
  return sqlText
    .split(/^\s*GO\s*$/gim)
    .map((chunk) => chunk.trim())
    .filter(Boolean);
}

async function ensureMigrationsTable(pool) {
  await pool.request().query(`
    IF OBJECT_ID('dbo.SCHEMA_MIGRATIONS', 'U') IS NULL
    BEGIN
      CREATE TABLE dbo.SCHEMA_MIGRATIONS (
        MigrationId INT IDENTITY(1,1) PRIMARY KEY,
        FileName NVARCHAR(255) NOT NULL UNIQUE,
        Checksum VARCHAR(64) NOT NULL,
        AppliedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
      );
    END
  `);
}

async function upgradeLegacyPlaintextPasswords(pool) {
  const res = await pool.request().query(`
    SELECT UserId, Email, PasswordHash FROM dbo.USERS
  `);
  let upgraded = 0;
  const defaultDevPassword = process.env.DEFAULT_SEED_PASSWORD || 'Tdmu@2026';

  for (const row of res.recordset || []) {
    const pwd = String(row.PasswordHash || '');
    if (pwd === 'google_oauth_auth') continue;
    const isBcrypt = /^\$2[aby]\$\d{2}\$.{53}$/.test(pwd);
    if (!isBcrypt) {
      // Nâng cấp các mật khẩu yếu/plaintext mẫu ('123', '123456', '$2a$10$samplepwd') sang bcrypt thật
      const plainToHash = (!pwd || pwd === '123' || pwd === '123456' || pwd === '$2a$10$samplepwd')
        ? defaultDevPassword
        : pwd;
      const hashed = await bcrypt.hash(plainToHash, 10);
      await pool.request()
        .input('id', sql.Int, row.UserId)
        .input('hash', sql.VarChar(255), hashed)
        .query('UPDATE dbo.USERS SET PasswordHash = @hash WHERE UserId = @id');
      upgraded++;
    }
  }
  return upgraded;
}

async function runMigrations() {
  const migrationsDir = path.join(__dirname, '../../database/migrations');
  if (!fs.existsSync(migrationsDir)) {
    throw new Error('Không tìm thấy thư mục migrations: ' + migrationsDir);
  }

  const files = fs.readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const pool = await sql.connect(getSqlConfig());
  try {
    await ensureMigrationsTable(pool);
    const appliedRes = await pool.request().query('SELECT FileName, Checksum FROM dbo.SCHEMA_MIGRATIONS');
    const appliedMap = new Map(appliedRes.recordset.map((r) => [r.FileName, r.Checksum]));

    const executed = [];
    for (const file of files) {
      const fullPath = path.join(migrationsDir, file);
      const content = fs.readFileSync(fullPath, 'utf8');
      const checksum = crypto.createHash('sha256').update(content).digest('hex');

      if (appliedMap.has(file)) {
        console.log(`[SKIP] ${file} (đã chạy trước đó)`);
        continue;
      }

      console.log(`[RUN ] Đang áp dụng migration: ${file}...`);
      const batches = splitSqlBatches(content);
      for (const batch of batches) {
        await pool.request().query(batch);
      }

      await pool.request()
        .input('file', sql.NVarChar(255), file)
        .input('hash', sql.VarChar(64), checksum)
        .query('INSERT INTO dbo.SCHEMA_MIGRATIONS (FileName, Checksum) VALUES (@file, @hash)');

      executed.push(file);
      console.log(`[DONE] ${file}`);
    }

    const pwdUpgraded = await upgradeLegacyPlaintextPasswords(pool);
    console.log(`[AUTH] Đã nâng cấp băm bcrypt cho ${pwdUpgraded} tài khoản trong dbo.USERS.`);

    const stats = await pool.request().query(`
      SELECT
        (SELECT COUNT(*) FROM sys.tables WHERE name <> 'sysdiagrams') AS TableCount,
        (SELECT COUNT(*) FROM sys.indexes WHERE is_primary_key = 0 AND is_unique_constraint = 0 AND type > 0 AND OBJECTPROPERTY(object_id, 'IsUserTable') = 1) AS SecondaryIndexCount,
        (SELECT COUNT(*) FROM dbo.MEMBER_BOARDS) AS MemberBoardsCount,
        (SELECT COUNT(*) FROM dbo.ARTICLE_VARIANTS) AS ArticleVariantsCount,
        (SELECT COUNT(*) FROM dbo.AI_RUNS) AS AiRunsCount
    `);
    console.log('[STATS]', stats.recordset[0]);

    return { executed, pwdUpgraded, stats: stats.recordset[0] };
  } finally {
    await pool.close();
  }
}

if (require.main === module) {
  runMigrations()
    .then(() => {
      console.log('Migration completed successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

module.exports = { runMigrations };
