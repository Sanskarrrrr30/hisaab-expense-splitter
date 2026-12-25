import fs from 'node:fs';
import pg from 'pg';

const schema = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

// With DATABASE_URL we use a normal PostgreSQL server (for hosting).
// Without it we use PGlite: real PostgreSQL running inside Node, saved in a folder.
// Both give back { query, transaction }, so the rest of the app does not care which.
export async function openDb({ url, folder } = {}) {
  if (url) {
    const pool = new pg.Pool({ connectionString: url });
    // A sleeping database closes idle connections. The pool opens new ones by itself.
    pool.on('error', (err) => console.error('Idle database connection closed:', err.message));
    // The lock stops two copies of the server from creating the tables at the same moment.
    await pool.query(`BEGIN; SELECT pg_advisory_xact_lock(724001); ${schema}; COMMIT;`);
    return {
      query: (sql, params) => pool.query(sql, params),
      async transaction(work) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const result = await work(client);
          await client.query('COMMIT');
          return result;
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
      },
      close: () => pool.end(),
    };
  }

  const { PGlite } = await import('@electric-sql/pglite');
  if (folder) fs.mkdirSync(folder, { recursive: true });
  const lite = new PGlite(folder); // no folder = in memory, used by the tests
  await lite.exec(schema);
  return {
    query: (sql, params) => lite.query(sql, params),
    transaction: (work) => lite.transaction(work),
    close: () => lite.close(),
  };
}
