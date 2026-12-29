import { defineHandler } from "nitro";
import { getRouterParam, setResponseStatus } from "nitro/h3";
import { getPool } from "../../../../api/_lib/db";
import { databaseReady } from "../../../../api/_lib/seed";
import { currentUser } from "../../../../api/_lib/session";

// Cancels a booking. Only the person who made it can cancel it (admins included),
// and only before it has started. Deleting the row frees the time at once.
export default defineHandler(async (event) => {
  const user = await currentUser(event);
  if (!user) {
    setResponseStatus(event, 401);
    return { error: "Sign in first" };
  }

  const id = Number(getRouterParam(event, "id"));
  if (!Number.isInteger(id) || id < 1) {
    setResponseStatus(event, 400);
    return { error: "Booking not found" };
  }

  await databaseReady();
  const pool = getPool();
  const { rows } = await pool.query<{ user_id: number; started: boolean }>(
    "SELECT user_id, starts_at <= now() AS started FROM bookings WHERE id = $1",
    [id],
  );
  const booking = rows[0];
  if (!booking) {
    setResponseStatus(event, 404);
    return { error: "Booking not found" };
  }
  if (booking.user_id !== user.id) {
    setResponseStatus(event, 403);
    return { error: "Only the person who booked can cancel this" };
  }
  if (booking.started) {
    setResponseStatus(event, 409);
    return { error: "This meeting has already started" };
  }

  await pool.query("DELETE FROM bookings WHERE id = $1 AND user_id = $2 AND starts_at > now()", [
    id,
    user.id,
  ]);
  return { ok: true };
});
