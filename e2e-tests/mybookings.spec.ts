import { test, expect, type Page } from "@playwright/test";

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
// Returns the booking id. The test removes it again by cancelling it.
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
  await bookSlot(page, title);

  await page.goto("/my-bookings");
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: `Cancel ${title}` }).click();
  await expect(page.getByText(title, { exact: true })).toHaveCount(0);
});

test("an admin is refused when cancelling another person's booking [R8.5]", async ({ page }) => {
  await signInAs(page, EMPLOYEE);
  const title = `Owner only ${Date.now()}`;
  const bookingId = await bookSlot(page, title);

  await signInAs(page, ADMIN);
  const response = await page.request.delete(`/api/bookings/${bookingId}`);
  expect(response.status()).toBe(403);
  expect(await response.json()).toEqual({ error: "Only the person who booked can cancel this" });

  // Tidy up: the booker cancels their own test booking.
  await signInAs(page, EMPLOYEE);
  await page.request.delete(`/api/bookings/${bookingId}`);
});
