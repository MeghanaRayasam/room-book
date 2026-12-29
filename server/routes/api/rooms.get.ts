import { defineHandler } from "nitro";
import { setResponseStatus } from "nitro/h3";
import { getPool } from "../../../api/_lib/db";
import { databaseReady } from "../../../api/_lib/seed";
import { currentUser } from "../../../api/_lib/session";

// Lists every room for admins. Employees are refused.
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
  await databaseReady();
  const { rows } = await getPool().query(
    "SELECT id, name, floor, seats, equipment, active FROM rooms ORDER BY floor, name",
  );
  return { rooms: rows };
});
