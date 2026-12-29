import { defineHandler } from "nitro";
import { readBody, setResponseStatus } from "nitro/h3";
import { getPool } from "../../../../api/_lib/db";
import { databaseReady } from "../../../../api/_lib/seed";
import { startSession, verifyPassword } from "../../../../api/_lib/session";

// Checks an email and password, and starts a session cookie when they match.
export default defineHandler(async (event) => {
  const body = await readBody<{ email?: unknown; password?: unknown }>(event);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password) {
    setResponseStatus(event, 400);
    return { error: "Enter your email and password" };
  }

  await databaseReady();
  const { rows } = await getPool().query(
    "SELECT id, name, email, role, password_hash FROM users WHERE email = $1",
    [email],
  );
  const user = rows[0];
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    setResponseStatus(event, 401);
    return { error: "Email or password is incorrect" };
  }

  await startSession(event, user.id);
  return { user: { id: user.id, name: user.name, email: user.email, role: user.role } };
});
