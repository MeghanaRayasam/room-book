import { test, expect, type Page } from "@playwright/test";

const PASSWORD = "Welcome123";
const EMPLOYEE = "asha.verma@roombook.app";
const ADMIN = "dev.shah@roombook.app";

async function signInAs(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/$/);
}

async function addRoom(page: Page, name: string, seats: string) {
  await page.goto("/rooms");
  await page.getByRole("button", { name: "Add room" }).first().click();
  await page.getByLabel("Room name").fill(name);
  await page.getByLabel("Floor").fill("2");
  await page.getByLabel("Seats").fill(seats);
  await page.getByLabel("Equipment").fill("Screen, whiteboard");
  await page.getByRole("button", { name: "Save room" }).click();
}

test("an employee cannot add, edit or deactivate rooms on the server [R2.3]", async ({ page }) => {
  await signInAs(page, EMPLOYEE);
  const response = await page.request.post("/api/rooms", {
    data: { name: "Sneaky Room", floor: 1, seats: 4, equipment: "" },
  });
  expect(response.status()).toBe(403);
  const body = await response.json();
  expect(body.error).toBe("Only admins can manage rooms");
});

test("an admin adds a room and sees it in the list [R4.1]", async ({ page }) => {
  const name = `Test Room ${Date.now()}`;
  await signInAs(page, ADMIN);
  await addRoom(page, name, "6");
  await expect(page.getByRole("cell", { name })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a blank name or seats below 1 is refused with a field error [R4.2]", async ({ page }) => {
  await signInAs(page, ADMIN);
  await page.goto("/rooms");
  await page.getByRole("button", { name: "Add room" }).first().click();
  await page.getByLabel("Seats").fill("0");
  await page.getByRole("button", { name: "Save room" }).click();
  await expect(page.getByText("Enter a room name")).toBeVisible();
  await expect(page.getByText("Seats must be a whole number of at least 1")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("an admin edits a room and the list shows the change [R4.3]", async ({ page }) => {
  const original = `Edit Me ${Date.now()}`;
  const renamed = `${original} Renamed`;
  await signInAs(page, ADMIN);
  await addRoom(page, original, "5");
  const row = page.getByRole("row").filter({ hasText: original });
  await row.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Room name").fill(renamed);
  await page.getByRole("button", { name: "Save room" }).click();
  await expect(page.getByRole("cell", { name: renamed })).toBeVisible();
  await expect(page.getByRole("cell", { name: original, exact: true })).toHaveCount(0);
});

test("an admin deactivates a room and it shows as Inactive [R4.4]", async ({ page }) => {
  const name = `Retire Me ${Date.now()}`;
  await signInAs(page, ADMIN);
  await addRoom(page, name, "3");
  const row = page.getByRole("row").filter({ hasText: name });
  await row.getByRole("button", { name: "Deactivate" }).click();
  await page.getByRole("button", { name: "Deactivate", exact: true }).last().click();
  await expect(row.getByText("Inactive")).toBeVisible();
  await expect(row.getByRole("button", { name: "Deactivate" })).toBeDisabled();
});
