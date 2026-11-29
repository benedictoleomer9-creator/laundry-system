require('dotenv').config();
const { Pool, types } = require('pg');

// PostgreSQL returns NUMERIC / BIGINT as strings and TIMESTAMP as Date objects.
// Convert them so the rest of the app (which expects numbers and plain strings) keeps working.
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v))); // NUMERIC (weight_kg, total, price_per_kg)
types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10))); // BIGINT (COUNT(*))
types.setTypeParser(1114, (v) => v); // TIMESTAMP without time zone -> string

const SCHEMA = process.env.DB_SCHEMA || 'laundry';

const isRender = !!process.env.DATABASE_URL;

const pool = new Pool(
  isRender
    ? {
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      options: `-c search_path=${SCHEMA},public`,
      max: 10,
    }
    : {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 5432),
      database: process.env.DB_NAME || 'laundry_db',
      user: process.env.DB_USER || 'postgres',
      password: String(process.env.DB_PASS || ''),
      options: `-c search_path=${SCHEMA},public`,
      max: 10,
    }
);

pool.on('error', (err) => {
  console.error('[DB] Unexpected PostgreSQL error:', err.message);
});

// Connection test at startup
pool
  .query('SELECT current_database() AS db, current_schema() AS sch')
  .then((r) => {
    console.log(`[DB] Connected to PostgreSQL (database: ${r.rows[0].db}, schema: ${r.rows[0].sch}).`);
  })
  .catch((err) => {
    console.error('[DB] Could not connect to PostgreSQL:', err.message);
    console.error('[DB] Check DB_HOST, DB_PORT, DB_NAME, DB_USER and DB_PASS in your .env file.');
  });

// Converts "?" placeholders to $1, $2, ... (ignores "?" inside quotes)
function toPgPlaceholders(sql) {
  let out = '';
  let n = 0;
  let quote = null;
  for (const ch of sql) {
    if (quote) {
      out += ch;
      if (ch === quote) quote = null;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
      out += ch;
    } else if (ch === '?') {
      out += '$' + ++n;
    } else {
      out += ch;
    }
  }
  return out;
}

// Same interface as before:
//   SELECT  -> resolves [rows]
//   INSERT  -> resolves [{ insertId, affectedRows }]
//   others  -> resolves [{ insertId: undefined, affectedRows }]
const db = {
  async query(sql, params = []) {
    let text = toPgPlaceholders(sql);
    const head = text.trim().toUpperCase();
    const isRead = head.startsWith('SELECT') || head.startsWith('WITH');
    const isInsert = head.startsWith('INSERT');

    if (isInsert && !/\bRETURNING\b/i.test(text)) {
      text = text.replace(/;\s*$/, '') + ' RETURNING id';
    }

    const result = await pool.query(text, params);

    if (isRead) return [result.rows];
    return [
      {
        insertId: isInsert && result.rows[0] ? result.rows[0].id : undefined,
        affectedRows: result.rowCount
      }
    ];
  },

  // Technical Requirement: Transaction management using BEGIN, COMMIT, and ROLLBACK
  async withTransaction(callback) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const tx = {
        async query(sql, params = []) {
          let text = toPgPlaceholders(sql);
          const head = text.trim().toUpperCase();
          const isRead = head.startsWith('SELECT') || head.startsWith('WITH');
          const isInsert = head.startsWith('INSERT');
          if (isInsert && !/\bRETURNING\b/i.test(text)) {
            text = text.replace(/;\s*$/, '') + ' RETURNING id';
          }
          const result = await client.query(text, params);
          if (isRead) return [result.rows];
          return [{
            insertId: isInsert && result.rows[0] ? result.rows[0].id : undefined,
            affectedRows: result.rowCount
          }];
        },
        raw: client
      };
      const result = await callback(tx);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  pool
};

module.exports = db;
