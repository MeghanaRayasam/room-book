import pg from "pg";

// The Neon connection string is read from the DATABASE_URL setting only.
let pool: pg.Pool | undefined;

export function getPool(): pg.Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set. Add the Neon connection string in the app settings.");
    }
    pool = new pg.Pool({ connectionString, max: 5 });
  }
  return pool;
}
