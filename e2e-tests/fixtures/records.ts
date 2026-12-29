import pg from "pg";
import { readFile } from "node:fs/promises";

// The Neon address is read from the environment, or from the app's local settings file.
export async function databaseUrl(): Promise<string | undefined> {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const text = await readFile(".env.local", "utf8").catch(() => "");
  const line = text.split("\n").find((row) => row.startsWith("DATABASE_URL="));
  return line?.slice("DATABASE_URL=".length).trim().replace(/^["']|["']$/g, "");
}

// Finds the ids of the rooms a test created, by the exact unique names it gave them.
export async function roomIdsNamed(url: string, names: string[]): Promise<number[]> {
  const pool = new pg.Pool({ connectionString: url });
  try {
    const { rows } = await pool.query<{ id: number }>("SELECT id FROM rooms WHERE name = ANY($1::text[])", [names]);
    return rows.map((row) => row.id);
  } finally {
    await pool.end();
  }
}

// Removes only the rows a test created, by id. Bookings go first, because they point at rooms.
// Sample rooms, bookings and users are never passed in, so they are never removed.
export async function removeRecords(
  url: string,
  { roomIds = [], bookingIds = [], userIds = [] }: { roomIds?: number[]; bookingIds?: number[]; userIds?: number[] },
): Promise<void> {
  const pool = new pg.Pool({ connectionString: url });
  try {
    await pool.query("DELETE FROM bookings WHERE id = ANY($1::int[]) OR room_id = ANY($2::int[])", [bookingIds, roomIds]);
    await pool.query("DELETE FROM rooms WHERE id = ANY($1::int[])", [roomIds]);
    await pool.query("DELETE FROM users WHERE id = ANY($1::int[])", [userIds]);
  } finally {
    await pool.end();
  }
}
