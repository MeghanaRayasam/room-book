import { defineHandler } from "nitro";
import { createError } from "nitro/h3";
import { getPool } from "../../../api/_lib/db";
import { databaseReady, kolkataToday } from "../../../api/_lib/seed";

// Reports what the database holds: the starting data, the no-overlap rule and today's bookings.
export default defineHandler(async () => {
  try {
    await databaseReady();
  } catch {
    throw createError({ statusCode: 503, statusMessage: "The database is not reachable" });
  }
  const today = kolkataToday();
  const { rows } = await getPool().query(
    `SELECT
       (SELECT COUNT(*)::int FROM users WHERE role = 'employee') AS employees,
       (SELECT COUNT(*)::int FROM users WHERE role = 'admin') AS admins,
       (SELECT COUNT(*)::int FROM rooms) AS rooms,
       (SELECT COUNT(*)::int FROM bookings) AS bookings,
       (SELECT COUNT(*)::int FROM bookings a JOIN bookings b
          ON a.room_id = b.room_id AND a.ends_at = b.starts_at) AS back_to_back_pairs,
       (SELECT COUNT(DISTINCT room_id)::int FROM bookings
          WHERE (starts_at AT TIME ZONE 'Asia/Kolkata')::date = $1::date) AS rooms_booked_today,
       (SELECT COUNT(*)::int FROM rooms r WHERE r.active AND NOT EXISTS (
          SELECT 1 FROM bookings b WHERE b.room_id = r.id
          AND (b.starts_at AT TIME ZONE 'Asia/Kolkata')::date = $1::date)) AS rooms_free_today,
       (SELECT COUNT(*)::int FROM pg_constraint WHERE conname = 'bookings_no_overlap') AS no_overlap_rules,
       (SELECT starts_at FROM bookings
          WHERE (starts_at AT TIME ZONE 'Asia/Kolkata')::date = $1::date
          ORDER BY starts_at LIMIT 1) AS first_today_start`,
    [today],
  );
  const row = rows[0];
  return {
    employees: row.employees,
    admins: row.admins,
    rooms: row.rooms,
    bookings: row.bookings,
    backToBackPairs: row.back_to_back_pairs,
    roomsBookedToday: row.rooms_booked_today,
    roomsFreeToday: row.rooms_free_today,
    noOverlapRule: row.no_overlap_rules > 0,
    timeZone: "Asia/Kolkata",
    today,
    firstTodayStart: row.first_today_start,
  };
});
