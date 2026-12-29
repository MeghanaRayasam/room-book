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

// Fills the search form. Searches use sample data only and create nothing, so there is nothing to clean up.
async function search(page: Page, date: string, start: string, end: string, people: string) {
  await page.goto("/search");
  await page.getByLabel("Date").fill(date);
  await page.getByLabel("Start time").fill(start);
  await page.getByLabel("End time").fill(end);
  await page.getByLabel("Number of people").fill(people);
  await page.getByRole("button", { name: "Search" }).click();
}

test("search lists only rooms free for the whole range that seat enough people [R7.1]", async ({ page }) => {
  await signInAs(page, EMPLOYEE);
  // Tomorrow 10:00-11:00 for 4 people. Harbour Hall is booked 10:00-12:00 and Focus Pod seats only 2.
  await search(page, dateInDays(1), "10:00", "11:00", "4");
  await expect(page.getByText("Maple", { exact: true })).toBeVisible();
  await expect(page.getByText("Birch", { exact: true })).toBeVisible();
  await expect(page.getByText("Harbour Hall", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Focus Pod", { exact: true })).toHaveCount(0);
});

test("a back-to-back start counts as free [R5.9]", async ({ page }) => {
  await signInAs(page, EMPLOYEE);
  // Harbour Hall ends at 12:00 tomorrow, so 12:00-13:00 for 18 people is free.
  await search(page, dateInDays(1), "12:00", "13:00", "18");
  await expect(page.getByText("Harbour Hall", { exact: true })).toBeVisible();
});

test("no matching room shows the no-rooms message [R7.2]", async ({ page }) => {
  await signInAs(page, EMPLOYEE);
  // No room seats 25 people.
  await search(page, dateInDays(1), "10:00", "11:00", "25");
  await expect(page.getByText("No rooms are free for that time")).toBeVisible();
});

test("search times that break the booking rules show the booking message [R7.3]", async ({ page }) => {
  await signInAs(page, EMPLOYEE);
  await search(page, dateInDays(1), "11:00", "10:00", "2");
  await expect(page.getByText("End time must be after start time")).toBeVisible();
});

test("a room booked 10:00-11:00 is free at 11:00-12:00 and can be booked from search [R7.1]", async ({ page }) => {
  const url = await databaseUrl();
  test.skip(!url, "DATABASE_URL is not set");
  const pool = new pg.Pool({ connectionString: url });
  const date = dateInDays(3);
  const roomName = `Search test room ${Date.now()}`;
  let roomId: number | undefined;

  try {
    await signInAs(page, ADMIN);
    const room = await page.request.post("/api/rooms", {
      data: { name: roomName, floor: 1, seats: 4, equipment: "" },
    });
    expect(room.status()).toBe(201);
    roomId = (await room.json()).room.id as number;

    await signInAs(page, EMPLOYEE);
    const existing = await page.request.post("/api/bookings", {
      data: { roomId, date, start: "10:00", end: "11:00", title: "Existing meeting", people: 2 },
    });
    expect(existing.status()).toBe(201);

    await page.goto("/search");
    await page.getByLabel("Date").fill(date);
    await page.getByLabel("Start time").fill("11:00");
    await page.getByLabel("End time").fill("12:00");
    await page.getByLabel("Number of people").fill("2");
    await page.getByRole("button", { name: "Search" }).click();

    const result = page.getByTestId(`room-result-${roomId}`);
    await expect(result).toBeVisible();
    await expect(result.getByText(roomName, { exact: true })).toBeVisible();

    await result.getByRole("button", { name: "Book", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Meeting title").fill("Search test meeting");
    await dialog.getByLabel("Number of people").fill("2");
    await dialog.getByRole("button", { name: "Book room" }).click();
    await expect(dialog).toHaveCount(0);
  } finally {
    if (roomId !== undefined) {
      await pool.query("DELETE FROM bookings WHERE room_id = $1", [roomId]);
      await pool.query("DELETE FROM rooms WHERE id = $1", [roomId]);
    }
    await pool.end();
  }
});
