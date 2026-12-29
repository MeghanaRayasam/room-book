import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
import { getPool } from "./db";
import { ensureSchema } from "./schema";

const scrypt = promisify(scryptCallback);

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}

// All times are India time. Dates are computed in Asia/Kolkata, not the server's zone.
const KOLKATA = "Asia/Kolkata";

export function kolkataToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: KOLKATA }).format(new Date());
}

export function kolkataDate(offsetDays: number): string {
  const [year, month, day] = kolkataToday().split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + offsetDays)).toISOString().slice(0, 10);
}

// "2025-06-10" + "09:00" -> an instant written with the +05:30 offset of India.
export function kolkataInstant(date: string, time: string): string {
  return `${date}T${time}:00+05:30`;
}

const SAMPLE_PASSWORD = "Welcome123";

const USERS = [
  { name: "Asha Verma", email: "asha.verma@roombook.app", role: "employee" },
  { name: "Ravi Kumar", email: "ravi.kumar@roombook.app", role: "employee" },
  { name: "Meera Nair", email: "meera.nair@roombook.app", role: "employee" },
  { name: "Dev Shah", email: "dev.shah@roombook.app", role: "admin" },
];

const ROOMS = [
  { name: "Focus Pod", floor: 1, seats: 2, equipment: "Wall screen, phone booth" },
  { name: "Maple", floor: 2, seats: 4, equipment: "Screen, whiteboard" },
  { name: "Birch", floor: 2, seats: 8, equipment: "Screen, whiteboard, video call kit" },
  { name: "Cedar", floor: 3, seats: 12, equipment: "Projector, whiteboard, video call kit" },
  { name: "Harbour Hall", floor: 4, seats: 20, equipment: "Projector, two whiteboards, video call kit, sound system" },
];

// dayOffset: 0 = today, 1 = tomorrow, 2 = the day after.
const BOOKINGS = [
  { room: "Maple", email: "asha.verma@roombook.app", dayOffset: 0, start: "09:00", end: "10:00", title: "Sprint planning", people: 4 },
  { room: "Cedar", email: "ravi.kumar@roombook.app", dayOffset: 0, start: "10:00", end: "11:30", title: "Client onboarding", people: 8 },
  { room: "Birch", email: "meera.nair@roombook.app", dayOffset: 0, start: "11:00", end: "12:00", title: "Design review", people: 6 },
  { room: "Birch", email: "dev.shah@roombook.app", dayOffset: 0, start: "12:00", end: "13:00", title: "Budget sync", people: 5 },
  { room: "Harbour Hall", email: "asha.verma@roombook.app", dayOffset: 0, start: "14:00", end: "16:00", title: "All-hands prep", people: 15 },
  { room: "Focus Pod", email: "ravi.kumar@roombook.app", dayOffset: 1, start: "09:30", end: "10:00", title: "One-to-one", people: 2 },
  { room: "Cedar", email: "meera.nair@roombook.app", dayOffset: 1, start: "13:00", end: "14:00", title: "Vendor demo", people: 7 },
  { room: "Maple", email: "dev.shah@roombook.app", dayOffset: 1, start: "15:00", end: "16:30", title: "Interview debrief", people: 3 },
  { room: "Harbour Hall", email: "ravi.kumar@roombook.app", dayOffset: 1, start: "10:00", end: "12:00", title: "Town hall rehearsal", people: 18 },
  { room: "Birch", email: "asha.verma@roombook.app", dayOffset: 2, start: "09:00", end: "09:45", title: "Team stand-up", people: 6 },
  { room: "Cedar", email: "dev.shah@roombook.app", dayOffset: 2, start: "14:00", end: "15:00", title: "Quarterly review", people: 10 },
  { room: "Maple", email: "meera.nair@roombook.app", dayOffset: 2, start: "11:00", end: "12:30", title: "Customer call", people: 4 },
];

// Adds the starting data only when the database has no users yet, so data is kept across restarts.
async function seedIfEmpty(): Promise<void> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(4217)");
    const { rows } = await client.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM users");
    if (rows[0].n === 0) {
      const passwordHash = await hashPassword(SAMPLE_PASSWORD);
      for (const user of USERS) {
        await client.query(
          "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)",
          [user.name, user.email, passwordHash, user.role],
        );
      }
      for (const room of ROOMS) {
        await client.query(
          "INSERT INTO rooms (name, floor, seats, equipment) VALUES ($1, $2, $3, $4)",
          [room.name, room.floor, room.seats, room.equipment],
        );
      }
      for (const booking of BOOKINGS) {
        const date = kolkataDate(booking.dayOffset);
        await client.query(
          `INSERT INTO bookings (room_id, user_id, title, people, starts_at, ends_at)
           SELECT r.id, u.id, $3, $4, $5::timestamptz, $6::timestamptz
           FROM rooms r, users u
           WHERE r.name = $1 AND u.email = $2`,
          [
            booking.room,
            booking.email,
            booking.title,
            booking.people,
            kolkataInstant(date, booking.start),
            kolkataInstant(date, booking.end),
          ],
        );
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

let ready: Promise<void> | undefined;

// Creates the tables and seeds them once per server process. Safe to call from every route.
export function databaseReady(): Promise<void> {
  ready ??= ensureSchema()
    .then(seedIfEmpty)
    .catch((error: unknown) => {
      ready = undefined;
      throw error;
    });
  return ready;
}
