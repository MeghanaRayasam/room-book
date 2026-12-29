import { defineHandler } from "nitro";
import { readBody, setResponseStatus } from "nitro/h3";
import { getPool } from "../../../api/_lib/db";
import { checkBookingTimes, parseBookingInput } from "../../../api/_lib/rules";
import { databaseReady } from "../../../api/_lib/seed";
import { currentUser } from "../../../api/_lib/session";

// Books a room for the signed-in user. Every rule is checked here, and the room row is locked
// while the booking is written, so two people pressing Book at the same moment cannot both win.
// The database exclusion constraint (bookings_no_overlap) is the final guard against overlaps.
const OVERLAP_CODE = "23P01";
const ALREADY_BOOKED = "This room is already booked at that time";

export default defineHandler(async (event) => {
  const user = await currentUser(event);
  if (!user) {
    setResponseStatus(event, 401);
    return { error: "Sign in first" };
  }

  const parsed = parseBookingInput(await readBody<Record<string, unknown>>(event));
  if (!parsed.ok) {
    setResponseStatus(event, 400);
    return { error: parsed.error };
  }
  const { roomId, date, start, end, title, people } = parsed.booking;

  const times = checkBookingTimes(date, start, end, new Date());
  if (!times.ok) {
    setResponseStatus(event, 400);
    return { error: times.error };
  }

  await databaseReady();
  const client = await getPool().connect();
  const refuse = async (status: number, error: string) => {
    await client.query("ROLLBACK");
    setResponseStatus(event, status);
    return { error };
  };

  try {
    await client.query("BEGIN");
    const { rows: roomRows } = await client.query<{ name: string; seats: number; active: boolean }>(
      "SELECT name, seats, active FROM rooms WHERE id = $1 FOR UPDATE",
      [roomId],
    );
    const room = roomRows[0];
    if (!room) return refuse(404, "Room not found");
    if (!room.active) return refuse(409, "This room is not available for booking");
    if (people > room.seats) return refuse(400, `This room seats ${room.seats} people`);

    const { rows } = await client.query(
      `INSERT INTO bookings (room_id, user_id, title, people, starts_at, ends_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, room_id, title, people, starts_at, ends_at`,
      [roomId, user.id, title, people, times.startsAt, times.endsAt],
    );
    await client.query("COMMIT");
    setResponseStatus(event, 201);
    return { booking: { ...rows[0], room_name: room.name } };
  } catch (error) {
    await client.query("ROLLBACK");
    if ((error as { code?: string }).code === OVERLAP_CODE) {
      setResponseStatus(event, 409);
      return { error: ALREADY_BOOKED };
    }
    throw error;
  } finally {
    client.release();
  }
});
