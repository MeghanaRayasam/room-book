import { test, expect, type Page } from "@playwright/test";
import { databaseUrl, removeRecords } from "./fixtures/records";

const PASSWORD = "Welcome123";
const EMPLOYEE = "asha.verma@roombook.app";
const ADMIN = "dev.shah@roombook.app";

// Ids of the rooms this file creates. Removed after each test, with their bookings, even when it fails.
const createdRoomIds: number[] = [];

test.afterEach(async () => {
  const roomIds = createdRoomIds.splice(0);
  const url = await databaseUrl();
  if (url && roomIds.length > 0) await removeRecords(url, { roomIds });
});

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

// Creates a fresh room as the admin, so each test starts with an empty room.
async function newRoom(page: Page): Promise<{ id: number; name: string }> {
  const name = `Day test ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const response = await page.request.post("/api/rooms", {
    data: { name, floor: 1, seats: 8, equipment: "" },
  });
  expect(response.status()).toBe(201);
  const { room } = await response.json();
  createdRoomIds.push(room.id as number);
  return { id: room.id as number, name };
}

test("the day view opens on today with a row for each active room [R3.1]", async ({ page }) => {
  await signInAs(page, EMPLOYEE);
  await page.goto("/");
  await expect(page.getByLabel("Date")).toHaveValue(dateInDays(0));
  await expect(page.getByRole("button", { name: "Book", exact: true }).first()).toBeVisible();
});

test("changing the date shows that day's bookings [R3.2]", async ({ page }) => {
  await signInAs(page, ADMIN);
  const room = await newRoom(page);
  await signInAs(page, EMPLOYEE);
  const title = `Later meeting ${Date.now()}`;
  const created = await page.request.post("/api/bookings", {
    data: { roomId: room.id, date: dateInDays(62), start: "10:00", end: "11:00", title, people: 2 },
  });
  expect(created.status()).toBe(201);

  await page.goto("/");
  await page.getByLabel("Date").fill(dateInDays(62));
  await expect(page.getByText(title).first()).toBeVisible();

  await page.getByLabel("Date").fill(dateInDays(63));
  await expect(page.getByText(title)).toHaveCount(0);
});

test("a booking shows its time range, title and who booked it [R3.3]", async ({ page }) => {
  await signInAs(page, ADMIN);
  const room = await newRoom(page);
  await signInAs(page, EMPLOYEE);
  const title = `Planning ${Date.now()}`;
  const created = await page.request.post("/api/bookings", {
    data: { roomId: room.id, date: dateInDays(64), start: "10:00", end: "11:00", title, people: 2 },
  });
  expect(created.status()).toBe(201);

  await page.goto("/");
  await page.getByLabel("Date").fill(dateInDays(64));
  const section = page.getByRole("region", { name: room.name });
  await expect(section.getByText(title).first()).toBeVisible();
  await expect(section.getByText(/10:00\s*–\s*11:00/)).toBeVisible();
  await expect(section.getByText("Asha Verma")).toBeVisible();
});

test("a room with no bookings that day shows as free all day [R3.4]", async ({ page }) => {
  await signInAs(page, ADMIN);
  const room = await newRoom(page);
  await signInAs(page, EMPLOYEE);

  await page.goto("/");
  await page.getByLabel("Date").fill(dateInDays(401));
  const section = page.getByRole("region", { name: room.name });
  await expect(section.getByText("Free all day")).toBeVisible();
});

test("the day view shows a loading state while bookings load [R3.5]", async ({ page }) => {
  await signInAs(page, EMPLOYEE);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/bookings/day**", async (route) => {
    await gate;
    await route.continue();
  });

  await page.goto("/");
  await expect(page.getByTestId("day-loading")).toBeVisible();
  release();
  await expect(page.getByTestId("day-loading")).toBeHidden();
});

test("a booking made from the day view is saved and shown [R5.1]", async ({ page }) => {
  await signInAs(page, ADMIN);
  const room = await newRoom(page);
  await signInAs(page, EMPLOYEE);

  await page.goto("/");
  await page.getByLabel("Date").fill(dateInDays(70));
  const section = page.getByRole("region", { name: room.name });
  await section.getByRole("button", { name: "Book", exact: true }).click();

  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Meeting title").fill("Day view booking");
  await dialog.getByLabel("Number of people").fill("3");
  await dialog.getByRole("button", { name: "Book room" }).click();

  await expect(dialog).toBeHidden();
  await expect(section.getByText("Day view booking").first()).toBeVisible();
});
