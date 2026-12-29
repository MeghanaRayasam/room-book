import { defineHandler } from "nitro";
import { setResponseStatus } from "nitro/h3";
import { getPool } from "../../../../api/_lib/db";
import { databaseReady } from "../../../../api/_lib/seed";
import { currentUser } from "../../../../api/_lib/session";

// Lists the signed-in user's bookings that have not yet ended, soonest first.
export default defineHandler(async (event) => {
  const user = await currentUser(event);
  if (!user) {
    setResponseStatus(event, 401);
    return { error: "Sign in first" };
  }

  await databaseReady();
  const { rows } = await getPool().query(
    `SELECT b.id, b.room_id, b.title, b.people, b.starts_at, b.ends_at, r.name AS room_name, r.floor
       FROM bookings b
       JOIN rooms r ON r.id = b.room_id
      WHERE b.user_id = $1 AND b.ends_at > now()
      ORDER BY b.starts_at`,
    [user.id],
  );
  return { bookings: rows };
});
