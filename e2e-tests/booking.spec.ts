import { test, expect, type Page } from "@playwright/test";
import pg from "pg";
import { readFile } from "node:fs/promises";

// The Neon address is read from the environment, or from the app's local settings file.
async function databaseUrl(): Promise<string | undefined> {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const text = await readFile(".env.local", "utf8").catch(() => "");
  const line = text.split("\n").find((row) => row.startsWith("DATABASE_URL="));
  return line?.slice("DATABASE_URL=".length).trim().replace(/^["']|["']$/g, "");
}

const PASSWORD = "Welcome123";
const EMPLOYEE = "asha.verma@roombook.app";
const ADMIN = "dev.shah@roombook.app";

// A date in India time, `days` from today. Each test books on its own far-future date.
const dateInDays = (days: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date(Date.now() + days * 24 * 60 * 60 * 1000),
  );
const BOOKING_DAY = dateInDays(60);

// Creates a fresh room as the signed-in admin, so each test starts with an empty room.
async function newRoom(page: Page, seats = 4): Promise<number> {
  const response = await page.request.post("/api/rooms", {
    data: { name: `Test room ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, floor: 1, seats, equipment: "" },
  });
  expect(response.status()).toBe(201);
  return (await response.json()).room.id as number;
}

function bookingFor(roomId: number, overrides: Record<string, unknown> = {}) {
  return { roomId, date: BOOKING_DAY, start: "10:00", end: "11:00", title: "Planning", people: 3, ...overrides };
}

async function signInAs(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/$/);
}

test("a visitor with no session is sent to the sign-in page [R1.1]", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("a wrong password shows an error and stays on sign-in [R1.2]", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(EMPLOYEE);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Email or password is incorrect")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test("signing out returns to the sign-in page [R1.3]", async ({ page }) => {
  await signInAs(page, EMPLOYEE);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("an employee is told only admins can manage rooms [R2.1]", async ({ page }) => {
  await signInAs(page, EMPLOYEE);
  await page.goto("/rooms");
  await expect(page.getByText("Only admins can manage rooms.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add room" })).toHaveCount(0);
});

test("an admin sees every room with Add, Edit and Deactivate [R2.2]", async ({ page }) => {
  await signInAs(page, ADMIN);
  await page.goto("/rooms");
  await expect(page.getByRole("button", { name: "Add room" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Harbour Hall" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Deactivate" }).first()).toBeVisible();
});

test("a valid booking is saved and returned [R5.1]", async ({ page }) => {
  await signInAs(page, ADMIN);
  const roomId = await newRoom(page);
  await signInAs(page, EMPLOYEE);
  const response = await page.request.post("/api/bookings", { data: bookingFor(roomId) });
  expect(response.status()).toBe(201);
  const { booking } = await response.json();
  expect(booking.title).toBe("Planning");
  expect(booking.room_id).toBe(roomId);
});

test("a blank meeting title is refused [R5.2]", async ({ page }) => {
  await signInAs(page, ADMIN);
  const roomId = await newRoom(page);
  await signInAs(page, EMPLOYEE);
  const response = await page.request.post("/api/bookings", { data: bookingFor(roomId, { title: "   " }) });
  expect(response.status()).toBe(400);
  expect((await response.json()).error).toBe("Enter a meeting title");
});

test("more people than seats is refused [R5.3]", async ({ page }) => {
  await signInAs(page, ADMIN);
  const roomId = await newRoom(page, 4);
  await signInAs(page, EMPLOYEE);
  const response = await page.request.post("/api/bookings", { data: bookingFor(roomId, { people: 5 }) });
  expect(response.status()).toBe(400);
  expect((await response.json()).error).toBe("This room seats 4 people");
});

test("an end time not after the start is refused [R5.4]", async ({ page }) => {
  await signInAs(page, ADMIN);
  const roomId = await newRoom(page);
  await signInAs(page, EMPLOYEE);
  const response = await page.request.post("/api/bookings", {
    data: bookingFor(roomId, { start: "11:00", end: "10:00" }),
  });
  expect(response.status()).toBe(400);
  expect((await response.json()).error).toBe("End time must be after start time");
});

test("a booking that starts in the past is refused [R5.5]", async ({ page }) => {
  await signInAs(page, ADMIN);
  const roomId = await newRoom(page);
  await signInAs(page, EMPLOYEE);
  const response = await page.request.post("/api/bookings", {
    data: bookingFor(roomId, { date: dateInDays(-1) }),
  });
  expect(response.status()).toBe(400);
  expect((await response.json()).error).toBe("Bookings cannot start in the past");
});

test("times outside 08:00-20:00, off 15-minute steps, or over 4 hours are refused [R5.6]", async ({ page }) => {
  await signInAs(page, ADMIN);
  const roomId = await newRoom(page);
  await signInAs(page, EMPLOYEE);
  const outside = await page.request.post("/api/bookings", {
    data: bookingFor(roomId, { start: "07:00", end: "08:00" }),
  });
  expect((await outside.json()).error).toBe("Bookings must be between 08:00 and 20:00");
  const offStep = await page.request.post("/api/bookings", {
    data: bookingFor(roomId, { start: "10:05", end: "11:00" }),
  });
  expect((await offStep.json()).error).toBe("Bookings must start and end on 15-minute steps");
  const tooLong = await page.request.post("/api/bookings", {
    data: bookingFor(roomId, { start: "08:00", end: "13:00" }),
  });
  expect((await tooLong.json()).error).toBe("Bookings can last at most 4 hours");
});

test("a deactivated room takes no new bookings [R5.7]", async ({ page }) => {
  await signInAs(page, ADMIN);
  const roomId = await newRoom(page);
  const deactivated = await page.request.patch(`/api/rooms/${roomId}`, { data: { active: false } });
  expect(deactivated.status()).toBe(200);
  await signInAs(page, EMPLOYEE);
  const response = await page.request.post("/api/bookings", { data: bookingFor(roomId) });
  expect(response.status()).toBe(409);
  expect((await response.json()).error).toBe("This room is not available for booking");
});

test("an overlapping booking is refused [R5.8]", async ({ page }) => {
  await signInAs(page, ADMIN);
  const roomId = await newRoom(page);
  await signInAs(page, EMPLOYEE);
  await page.request.post("/api/bookings", { data: bookingFor(roomId) });
  const response = await page.request.post("/api/bookings", {
    data: bookingFor(roomId, { start: "10:30", end: "11:30" }),
  });
  expect(response.status()).toBe(409);
  expect((await response.json()).error).toBe("This room is already booked at that time");
});

test("back-to-back bookings are both accepted [R5.9]", async ({ page }) => {
  await signInAs(page, ADMIN);
  const roomId = await newRoom(page);
  await signInAs(page, EMPLOYEE);
  const first = await page.request.post("/api/bookings", { data: bookingFor(roomId) });
  const second = await page.request.post("/api/bookings", {
    data: bookingFor(roomId, { start: "11:00", end: "12:00", title: "Next" }),
  });
  expect(first.status()).toBe(201);
  expect(second.status()).toBe(201);
});

test("two simultaneous bookings for the same time: one saved, one refused [R6.1]", async ({ page }) => {
  await signInAs(page, ADMIN);
  const roomId = await newRoom(page);
  await signInAs(page, EMPLOYEE);
  const [a, b] = await Promise.all([
    page.request.post("/api/bookings", { data: bookingFor(roomId) }),
    page.request.post("/api/bookings", { data: bookingFor(roomId, { title: "Same time" }) }),
  ]);
  expect([a.status(), b.status()].sort()).toEqual([201, 409]);
  const refused = a.status() === 409 ? a : b;
  expect((await refused.json()).error).toBe("This room is already booked at that time");
});

test("the database refuses an overlapping row even when the server is bypassed [R6.2]", async ({ page }) => {
  await signInAs(page, ADMIN);
  const roomId = await newRoom(page);
  await signInAs(page, EMPLOYEE);
  const first = await page.request.post("/api/bookings", { data: bookingFor(roomId) });
  expect(first.status()).toBe(201);

  const client = new pg.Client({ connectionString: await databaseUrl() });
  await client.connect();
  try {
    const { rows } = await client.query<{ id: number }>("SELECT id FROM users WHERE email = $1", [EMPLOYEE]);
    const overlap = client.query(
      `INSERT INTO bookings (room_id, user_id, title, people, starts_at, ends_at)
       VALUES ($1, $2, 'Direct', 2, $3, $4)`,
      [roomId, rows[0].id, `${BOOKING_DAY}T10:30:00+05:30`, `${BOOKING_DAY}T11:30:00+05:30`],
    );
    await expect(overlap).rejects.toMatchObject({ code: "23P01" });
  } finally {
    await client.end();
  }
});
