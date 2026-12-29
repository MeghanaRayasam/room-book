import { test, expect, type Page } from "@playwright/test";

const PASSWORD = "Welcome123";
const EMPLOYEE = "asha.verma@roombook.app";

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
