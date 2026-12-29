import { defineHandler } from "nitro";
import { getQuery, setResponseStatus } from "nitro/h3";
import { getPool } from "../../../../api/_lib/db";
import { databaseReady, kolkataInstant } from "../../../../api/_lib/seed";
import { currentUser } from "../../../../api/_lib/session";

// Returns every active room and the bookings on one India-time day, for the day view.
// Anyone signed in sees the meeting title and who booked it.
export default defineHandler(async (event) => {
  const user = await currentUser(event);
  if (!user) {
    setResponseStatus(event, 401);
    return { error: "Sign in first" };
  }

  const { date } = getQuery<{ date?: string }>(event);
  const validDate =
    typeof date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
  if (!validDate) {
    setResponseStatus(event, 400);
    return { error: "Choose a valid date" };
  }

  await databaseReady();
  const pool = getPool();
  const [rooms, bookings] = await Promise.all([
    pool.query(
      "SELECT id, name, floor, seats, equipment FROM rooms WHERE active = TRUE ORDER BY floor, name",
    ),
    pool.query(
      `SELECT b.id, b.room_id, b.title, b.people, b.starts_at, b.ends_at,
              u.name AS booker_name, (b.user_id = $2) AS is_mine
         FROM bookings b
         JOIN users u ON u.id = b.user_id
         JOIN rooms r ON r.id = b.room_id
        WHERE r.active = TRUE
          AND b.starts_at >= $1::timestamptz
          AND b.starts_at < $1::timestamptz + INTERVAL '1 day'
        ORDER BY b.starts_at`,
      [kolkataInstant(date, "00:00"), user.id],
    ),
  ]);

  return { date, rooms: rooms.rows, bookings: bookings.rows };
});
