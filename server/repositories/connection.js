const sql = require('mssql');
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });

const serverName = process.env.DB_SERVER || 'RTX-ON\\MSSQLVESE';

const sqlConfig = {
  server: (process.env.DB_HOST || '127.0.0.1').trim(),
  port: parseInt(String(process.env.DB_PORT || '56205').trim(), 10),
  database: (process.env.DB_DATABASE || 'TDMU_TradeUnion_DB').trim(),
  user: (process.env.DB_USER || 'node_app').trim(),
  password: (process.env.DB_PASSWORD || 'TDMUNode@2026').trim(),
  connectionTimeout: 10000,
  requestTimeout: 15000,
  pool: {
    max: 20,
    min: 2,
    idleTimeoutMillis: 30000
  },
  options: {
    encrypt: false,
    trustServerCertificate: true,
    enableArithAbort: true
  }
};

let mssqlPool = null;
let connected = false;
let mssqlInitPromise = null;
let mssqlRetryTimer = null;

function scheduleMssqlRetry() {
  if (mssqlRetryTimer || connected) return;
  mssqlRetryTimer = setTimeout(() => {
    mssqlRetryTimer = null;
    if (!connected) initMssqlConnection();
  }, 15000);
  if (typeof mssqlRetryTimer.unref === 'function') mssqlRetryTimer.unref();
}

async function initMssqlConnection() {
  if (connected && mssqlPool) return mssqlPool;
  if (mssqlInitPromise) return mssqlInitPromise;
  mssqlInitPromise = (async () => {
    try {
      mssqlPool = await sql.connect(sqlConfig);
      connected = true;
      console.log('====================================================');
      console.log('🟢 MICROSOFT SQL SERVER V2 LIVE CONNECTED!');
      console.log(`🗄️ Database: ${sqlConfig.database} @ ${serverName} (Port ${sqlConfig.port})`);
      console.log('====================================================');
      return mssqlPool;
    } catch (err) {
      connected = false;
      console.log(`🟡 Operating in JSON DB Fallback mode: ${err.message}`);
      scheduleMssqlRetry();
      return null;
    } finally {
      mssqlInitPromise = null;
    }
  })();
  return mssqlInitPromise;
}

initMssqlConnection();

module.exports = {
  sqlConfig,
  initMssqlConnection,
  isMssqlConnected: () => connected,
  getMssqlPool: () => mssqlPool
};
