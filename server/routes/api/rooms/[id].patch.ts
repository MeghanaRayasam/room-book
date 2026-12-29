import { defineHandler } from "nitro";
import { getRouterParam, readBody, setResponseStatus } from "nitro/h3";
import { getPool } from "../../../../api/_lib/db";
import { parseRoomInput } from "../../../../api/_lib/roomInput";
import { databaseReady } from "../../../../api/_lib/seed";
import { currentUser } from "../../../../api/_lib/session";

// Edits a room's details, or deactivates it when the body is { "active": false }.
// Existing bookings are kept when a room is deactivated. Only admins may do this.
export default defineHandler(async (event) => {
  const user = await currentUser(event);
  if (!user) {
    setResponseStatus(event, 401);
    return { error: "Sign in first" };
  }
  if (user.role !== "admin") {
    setResponseStatus(event, 403);
    return { error: "Only admins can manage rooms" };
  }

  const id = Number(getRouterParam(event, "id"));
  if (!Number.isInteger(id) || id < 1) {
    setResponseStatus(event, 404);
    return { error: "Room not found" };
  }

  const body = await readBody<Record<string, unknown>>(event);
  await databaseReady();
  const pool = getPool();

  if (typeof body?.active === "boolean" && Object.keys(body).length === 1) {
    const { rows } = await pool.query(
      "UPDATE rooms SET active = $2 WHERE id = $1 RETURNING id, name, floor, seats, equipment, active",
      [id, body.active],
    );
    if (!rows[0]) {
      setResponseStatus(event, 404);
      return { error: "Room not found" };
    }
    return { room: rows[0] };
  }

  const parsed = parseRoomInput(body);
  if (!parsed.ok) {
    setResponseStatus(event, 400);
    return { error: parsed.error };
  }
  const { rows } = await pool.query(
    `UPDATE rooms SET name = $2, floor = $3, seats = $4, equipment = $5
     WHERE id = $1
     RETURNING id, name, floor, seats, equipment, active`,
    [id, parsed.room.name, parsed.room.floor, parsed.room.seats, parsed.room.equipment],
  );
  if (!rows[0]) {
    setResponseStatus(event, 404);
    return { error: "Room not found" };
  }
  return { room: rows[0] };
});
