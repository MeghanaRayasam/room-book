import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { H3Event } from "nitro/h3";
import { deleteCookie, getCookie, setCookie } from "nitro/h3";
import { getPool } from "./db";
import { databaseReady } from "./seed";

const scrypt = promisify(scryptCallback);

const COOKIE = "roombook_session";
const SESSION_DAYS = 7;

export type SessionUser = {
  id: number;
  name: string;
  email: string;
  role: "employee" | "admin";
};

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hex] = stored.split(":");
  const expected = Buffer.from(hex, "hex");
  const actual = (await scrypt(password, salt, expected.length)) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// Only a hash of the session token is stored, so a copy of the table cannot be used to sign in.
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function startSession(event: H3Event, userId: number): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await getPool().query(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)",
    [tokenHash(token), userId, expiresAt],
  );
  setCookie(event, COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function currentUser(event: H3Event): Promise<SessionUser | null> {
  await databaseReady();
  const token = getCookie(event, COOKIE);
  if (!token) return null;
  const { rows } = await getPool().query<SessionUser>(
    `SELECT u.id, u.name, u.email, u.role
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash(token)],
  );
  return rows[0] ?? null;
}

export async function endSession(event: H3Event): Promise<void> {
  const token = getCookie(event, COOKIE);
  if (token) {
    await getPool().query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash(token)]);
  }
  deleteCookie(event, COOKIE, { path: "/" });
}
