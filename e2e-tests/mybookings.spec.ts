import { test, expect, type Page } from "@playwright/test";
import pg from "pg";
import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
import { databaseUrl } from "./fixtures/records";

const scrypt = promisify(scryptCallback);

const PASSWORD = "Welcome123";
const EMPLOYEE = "asha.verma@roombook.app";
const ADMIN = "dev.shah@roombook.app";

// A date in India time, `days` from today.
const dateInDays = (days: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date(Date.now() + days * 24 * 60 * 60 * 1000),
  );

async function signInAs(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/$/);
}

// Books a 15-minute slot two days out through the app's own booking API, using the first room with free time.
// Returns the booking id, which the test cancels again in its finally block.
async function bookSlot(page: Page, title: string): Promise<number> {
  const date = dateInDays(2);
  const day = await page.request.get(`/api/bookings/day?date=${date}`);
  const { rooms } = (await day.json()) as { rooms: { id: number }[] };
  for (const room of rooms) {
    const response = await page.request.post("/api/bookings", {
      data: { roomId: room.id, date, start: "19:00", end: "19:15", title, people: 1 },
    });
    if (response.status() === 201) {
      const { booking } = (await response.json()) as { booking: { id: number } };
      return booking.id;
    }
  }
  throw new Error("No room was free for the test booking");
}

test("a booking appears on My bookings and Cancel frees it [R8.1]", async ({ page }) => {
  await signInAs(page, EMPLOYEE);
  const title = `Cancel test ${Date.now()}`;
  const bookingId = await bookSlot(page, title);
  try {
    await page.goto("/my-bookings");
    await expect(page.getByText(title, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: `Cancel ${title}` }).click();
    await expect(page.getByText(title, { exact: true })).toHaveCount(0);
  } finally {
    await page.request.delete(`/api/bookings/${bookingId}`);
  }
});

test("an empty My bookings list shows the empty state [R8.2]", async ({ page }) => {
  const url = await databaseUrl();
  test.skip(!url, "DATABASE_URL is not set");
  const pool = new pg.Pool({ connectionString: url });
  const email = `no-bookings-${Date.now()}@roombook.app`;
  let userId: number | undefined;

  try {
    const salt = randomBytes(16).toString("hex");
    const hash = (await scrypt(PASSWORD, salt, 64)) as Buffer;
    const inserted = await pool.query<{ id: number }>(
      "INSERT INTO users (name, email, password_hash, role) VALUES ('No Bookings', $1, $2, 'employee') RETURNING id",
      [email, `${salt}:${hash.toString("hex")}`],
    );
    userId = inserted.rows[0].id;

    await signInAs(page, email);
    await page.goto("/my-bookings");
    await expect(page.getByText("No upcoming bookings")).toBeVisible();
  } finally {
    if (userId !== undefined) await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    await pool.end();
  }
});

test("cancelling frees the time in the day view at once [R8.3]", async ({ page }) => {
  await signInAs(page, EMPLOYEE);
  const title = `Free after cancel ${Date.now()}`;
  const bookingId = await bookSlot(page, title);
  const date = dateInDays(2);
  try {
    await page.goto("/my-bookings");
    await page.getByRole("button", { name: `Cancel ${title}` }).click();
    await expect(page.getByText(title, { exact: true })).toHaveCount(0);

    const day = await page.request.get(`/api/bookings/day?date=${date}`);
    const { bookings } = (await day.json()) as { bookings: { title: string }[] };
    expect(bookings.some((booking) => booking.title === title)).toBe(false);
  } finally {
    await page.request.delete(`/api/bookings/${bookingId}`);
  }
});

test("a meeting that has started cannot be cancelled [R8.4]", async ({ page }) => {
  const url = await databaseUrl();
  test.skip(!url, "DATABASE_URL is not set");
  const pool = new pg.Pool({ connectionString: url });
  let roomId: number | undefined;

  try {
    await signInAs(page, ADMIN);
    const room = await page.request.post("/api/rooms", {
      data: { name: `Started test ${Date.now()}`, floor: 1, seats: 4, equipment: "" },
    });
    roomId = (await room.json()).room.id as number;

    const title = `Already started ${Date.now()}`;
    const user = await pool.query<{ id: number }>("SELECT id FROM users WHERE email = $1", [EMPLOYEE]);
    await pool.query(
      `INSERT INTO bookings (room_id, user_id, title, people, starts_at, ends_at)
       VALUES ($1, $2, $3, 1, now() - interval '30 minutes', now() + interval '30 minutes')`,
      [roomId, user.rows[0].id, title],
    );

    await signInAs(page, EMPLOYEE);
    await page.goto("/my-bookings");
    await page.getByRole("button", { name: `Cancel ${title}` }).click();
    await expect(page.getByText("This meeting has already started")).toBeVisible();
    await expect(page.getByText(title, { exact: true })).toBeVisible();
  } finally {
    if (roomId !== undefined) {
      await pool.query("DELETE FROM bookings WHERE room_id = $1", [roomId]);
      await pool.query("DELETE FROM rooms WHERE id = $1", [roomId]);
    }
    await pool.end();
  }
});

test("an admin is refused when cancelling another person's booking [R8.5]", async ({ page }) => {
  await signInAs(page, EMPLOYEE);
  const title = `Owner only ${Date.now()}`;
  const bookingId = await bookSlot(page, title);

  try {
    await signInAs(page, ADMIN);
    const response = await page.request.delete(`/api/bookings/${bookingId}`);
    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual({ error: "Only the person who booked can cancel this" });
  } finally {
    // The booker cancels their own test booking.
    await signInAs(page, EMPLOYEE);
    await page.request.delete(`/api/bookings/${bookingId}`);
  }
});
