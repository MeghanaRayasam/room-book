import { readFileSync } from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";

type Status = {
  employees: number;
  admins: number;
  rooms: number;
  bookings: number;
  backToBackPairs: number;
  roomsBookedToday: number;
  roomsFreeToday: number;
  noOverlapRule: boolean;
  timeZone: string;
  today: string;
  firstTodayStart: string;
};

async function readStatus(request: import("@playwright/test").APIRequestContext): Promise<Status> {
  const response = await request.get("/api/status");
  expect(response.ok()).toBeTruthy();
  return (await response.json()) as Status;
}

function kolkataToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

test("the sample employees, admin, rooms and bookings are held [R9.1]", async ({ request }) => {
  const status = await readStatus(request);
  expect(status.employees).toBe(3);
  expect(status.admins).toBe(1);
  expect(status.rooms).toBe(5);
  expect(status.bookings).toBeGreaterThanOrEqual(12);
  expect(status.backToBackPairs).toBeGreaterThanOrEqual(1);
});

test("today's day view has a booked room and a free room [R9.2]", async ({ request }) => {
  const status = await readStatus(request);
  expect(status.roomsBookedToday).toBeGreaterThanOrEqual(1);
  expect(status.roomsFreeToday).toBeGreaterThanOrEqual(1);
});

test("the database enforces no overlapping bookings in a room [R6.2]", async ({ request }) => {
  const status = await readStatus(request);
  expect(status.noOverlapRule).toBe(true);
});

test("the same rooms and bookings are read back on every visit [R10.1]", async ({ request }) => {
  const first = await readStatus(request);
  const second = await readStatus(request);
  expect(second.rooms).toBe(first.rooms);
  expect(second.employees).toBe(first.employees);
  expect(second.admins).toBe(first.admins);
  expect(second.bookings).toBe(first.bookings);
});

test("the database address is read from settings, not the code [R10.2]", async () => {
  const source = readFileSync(path.resolve(process.cwd(), "api/_lib/db.ts"), "utf8");
  expect(source).toContain("process.env.DATABASE_URL");
  expect(source).not.toMatch(/postgres(ql)?:\/\//);
  expect(source).not.toContain("neon.tech");
});

test("the day and time are reported in Asia/Kolkata [R11.1]", async ({ request }) => {
  const status = await readStatus(request);
  expect(status.timeZone).toBe("Asia/Kolkata");
  expect(status.today).toBe(kolkataToday());
});

test("sample times are stored as India time [R11.2]", async ({ request }) => {
  const status = await readStatus(request);
  const expected = new Date(`${kolkataToday()}T09:00:00+05:30`).getTime();
  expect(new Date(status.firstTodayStart).getTime()).toBe(expected);
});
