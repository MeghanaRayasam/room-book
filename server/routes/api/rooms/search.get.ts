import { defineHandler } from "nitro";
import { getQuery, setResponseStatus } from "nitro/h3";
import { getPool } from "../../../../api/_lib/db";
import { checkBookingTimes } from "../../../../api/_lib/rules";
import { databaseReady } from "../../../../api/_lib/seed";
import { currentUser } from "../../../../api/_lib/session";

// Lists the active rooms that seat at least `people` and have no booking overlapping the range.
// The same time rules as the booking form apply. Back-to-back bookings do not count as overlap.
export default defineHandler(async (event) => {
  const user = await currentUser(event);
  if (!user) {
    setResponseStatus(event, 401);
    return { error: "Sign in first" };
  }

  const query = getQuery<{ date?: string; start?: string; end?: string; people?: string }>(event);
  const date = typeof query.date === "string" ? query.date : "";
  const [year, month, day] = date.split("-").map(Number);
  const validDate =
    /^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(Date.UTC(year, month - 1, day)).getUTCDate() === day;
  if (!validDate) {
    setResponseStatus(event, 400);
    return { error: "Choose a valid date" };
  }

  const start = typeof query.start === "string" ? query.start : "";
  const end = typeof query.end === "string" ? query.end : "";
  if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) {
    setResponseStatus(event, 400);
    return { error: "Choose a start and end time" };
  }

  const people = Number(query.people);
  if (!Number.isInteger(people) || people < 1) {
    setResponseStatus(event, 400);
    return { error: "Enter the number of people as a whole number of at least 1" };
  }

  const times = checkBookingTimes(date, start, end, new Date());
  if (!times.ok) {
    setResponseStatus(event, 400);
    return { error: times.error };
  }

  await databaseReady();
  const { rows } = await getPool().query(
    `SELECT r.id, r.name, r.floor, r.seats, r.equipment
       FROM rooms r
      WHERE r.active = TRUE
        AND r.seats >= $1
        AND NOT EXISTS (
          SELECT 1 FROM bookings b
           WHERE b.room_id = r.id
             AND b.starts_at < $3::timestamptz
             AND b.ends_at > $2::timestamptz
        )
      ORDER BY r.floor, r.name`,
    [people, times.startsAt, times.endsAt],
  );

  return { rooms: rows };
});
