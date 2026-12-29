import { defineHandler } from "nitro";
import { readBody, setResponseStatus } from "nitro/h3";
import { getPool } from "../../../api/_lib/db";
import { parseRoomInput } from "../../../api/_lib/roomInput";
import { databaseReady } from "../../../api/_lib/seed";
import { currentUser } from "../../../api/_lib/session";

// Adds a room. Only admins may add rooms; the fields are checked here as well as in the form.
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

  const parsed = parseRoomInput(await readBody<Record<string, unknown>>(event));
  if (!parsed.ok) {
    setResponseStatus(event, 400);
    return { error: parsed.error };
  }

  await databaseReady();
  const { rows } = await getPool().query(
    `INSERT INTO rooms (name, floor, seats, equipment, active)
     VALUES ($1, $2, $3, $4, TRUE)
     RETURNING id, name, floor, seats, equipment, active`,
    [parsed.room.name, parsed.room.floor, parsed.room.seats, parsed.room.equipment],
  );
  setResponseStatus(event, 201);
  return { room: rows[0] };
});
