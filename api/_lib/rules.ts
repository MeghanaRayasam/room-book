import { kolkataInstant } from "./seed";

export type BookingInput = {
  roomId: number;
  date: string;
  start: string;
  end: string;
  title: string;
  people: number;
};

export type BookingInputResult = { ok: true; booking: BookingInput } | { ok: false; error: string };

// Checks the booking fields sent by the form. The title is checked first, then the shape of each field.
export function parseBookingInput(body: Record<string, unknown> | undefined): BookingInputResult {
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (!title) return { ok: false, error: "Enter a meeting title" };

  const roomId = Number(body?.roomId);
  if (!Number.isInteger(roomId) || roomId < 1) return { ok: false, error: "Choose a room" };

  const date = typeof body?.date === "string" ? body.date : "";
  const [year, month, day] = date.split("-").map(Number);
  const validDate =
    /^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(Date.UTC(year, month - 1, day)).getUTCDate() === day;
  if (!validDate) return { ok: false, error: "Choose a valid date" };

  const start = typeof body?.start === "string" ? body.start : "";
  const end = typeof body?.end === "string" ? body.end : "";
  if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) {
    return { ok: false, error: "Choose a start and end time" };
  }

  const peopleText = String(body?.people ?? "").trim();
  const people = Number(peopleText);
  if (!peopleText || !Number.isInteger(people) || people < 1) {
    return { ok: false, error: "Enter the number of people as a whole number of at least 1" };
  }

  return { ok: true, booking: { roomId, date, start, end, title, people } };
}

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

// Checks the time rules. Times are India time (Asia/Kolkata); the result holds the instants to store.
export function checkBookingTimes(
  date: string,
  start: string,
  end: string,
  now: Date,
): { ok: true; startsAt: string; endsAt: string } | { ok: false; error: string } {
  const startMinutes = toMinutes(start);
  const endMinutes = toMinutes(end);
  if (endMinutes <= startMinutes) return { ok: false, error: "End time must be after start time" };

  const startsAt = kolkataInstant(date, start);
  const endsAt = kolkataInstant(date, end);
  if (Date.parse(startsAt).valueOf() < now.getTime()) {
    return { ok: false, error: "Bookings cannot start in the past" };
  }
  if (startMinutes < 8 * 60 || endMinutes > 20 * 60) {
    return { ok: false, error: "Bookings must be between 08:00 and 20:00" };
  }
  if (startMinutes % 15 !== 0 || endMinutes % 15 !== 0) {
    return { ok: false, error: "Bookings must start and end on 15-minute steps" };
  }
  if (endMinutes - startMinutes > 4 * 60) {
    return { ok: false, error: "Bookings can last at most 4 hours" };
  }
  return { ok: true, startsAt, endsAt };
}
