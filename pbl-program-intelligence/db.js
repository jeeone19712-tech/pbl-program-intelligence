const fs = require('fs');
const path = require('path');
const { neon } = require('@neondatabase/serverless');
const { Pool } = require('pg');
const dotenv = require('dotenv');

dotenv.config();

let dbType = 'neon';
let neonSql = null;
let pgPool = null;
let sqliteDb = null;

// Check if PostgreSQL configuration is provided
const isPgConfigured = Boolean(
  process.env.DATABASE_URL ||
  (process.env.PGUSER && (process.env.PGDATABASE || process.env.PGPASSWORD))
);

if (isPgConfigured && process.env.DATABASE_URL && process.env.DATABASE_URL.includes('neon.tech')) {
  // 1. Neon Cloud Serverless HTTP Engine (Pure JS, no C++ native modules, perfect for Vercel)
  try {
    neonSql = neon(process.env.DATABASE_URL);
    dbType = 'neon';
    console.log('[DB] Configured for Neon Cloud PostgreSQL (@neondatabase/serverless)');
  } catch (err) {
    console.warn('[DB] Neon initialization failed:', err.message);
  }
} else if (isPgConfigured) {
  // 2. Standard node-postgres pool (for local PostgreSQL or traditional hosting)
  try {
    const isProduction = process.env.NODE_ENV === 'production';
    const connectionConfig = process.env.DATABASE_URL
      ? {
          connectionString: process.env.DATABASE_URL,
          ssl: process.env.DATABASE_URL.includes('localhost') || process.env.DATABASE_URL.includes('127.0.0.1')
            ? false
            : { rejectUnauthorized: false }
        }
      : {
          user: process.env.PGUSER || 'postgres',
          host: process.env.PGHOST || 'localhost',
          database: process.env.PGDATABASE || 'postgres',
          password: process.env.PGPASSWORD,
          port: process.env.PGPORT ? parseInt(process.env.PGPORT) : 5432,
          ssl: isProduction ? { rejectUnauthorized: false } : false
        };

    pgPool = new Pool({
      ...connectionConfig,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    dbType = 'postgres';
    console.log('[DB] Configured for PostgreSQL (Connection Pool Active)');
  } catch (err) {
    console.warn('[DB] PostgreSQL pool failed:', err.message);
  }
} else {
  // 3. Fallback to optional sqlite if available locally
  try {
    const Database = require('better-sqlite3');
    const dbFile = path.join(__dirname, 'pbl_analytics.db');
    sqliteDb = new Database(dbFile);
    sqliteDb.pragma('journal_mode = WAL');
    dbType = 'sqlite';
    console.log('[DB] Operating on local SQLite fallback.');
  } catch (e) {
    console.log('[DB] No database configured, running in cloud mode.');
  }
}

/**
 * Universal Query Executor
 */
async function query(sql, params = []) {
  if (dbType === 'neon') {
    if (!params || params.length === 0) {
      const s = [sql];
      s.raw = [sql];
      const rows = await neonSql(s);
      return { rows: Array.isArray(rows) ? rows : [], rowCount: Array.isArray(rows) ? rows.length : 0 };
    }

    // Split query by $1, $2, etc. placeholders for tagged template execution
    const rawTokens = [];
    let cur = sql;
    for (let i = 1; i <= params.length; i++) {
      const token = '$' + i;
      const idx = cur.indexOf(token);
      if (idx !== -1) {
        rawTokens.push(cur.substring(0, idx));
        cur = cur.substring(idx + token.length);
      }
    }
    rawTokens.push(cur);
    rawTokens.raw = [...rawTokens];

    const rows = await neonSql(rawTokens, ...params);
    return { rows: Array.isArray(rows) ? rows : [], rowCount: Array.isArray(rows) ? rows.length : 0 };
  } else if (dbType === 'postgres') {
    return await pgPool.query(sql, params);
  } else if (sqliteDb) {
    let convertedSql = sql.replace(/\$(\d+)/g, '?');
    const stmt = sqliteDb.prepare(convertedSql);
    if (sql.trim().toUpperCase().startsWith('SELECT')) {
      const rows = stmt.all(...params);
      return { rows, rowCount: rows.length };
    } else {
      const info = stmt.run(...params);
      return { rows: [], rowCount: info.changes, lastInsertRowid: info.lastInsertRowid };
    }
  } else {
    throw new Error('No active database connection');
  }
}

function getDbType() {
  return dbType;
}

module.exports = {
  query,
  getDbType,
  sqliteDb,
  pgPool,
  neonSql
};
