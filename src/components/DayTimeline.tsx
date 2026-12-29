import { Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export type DayRoom = {
  id: number;
  name: string;
  floor: number;
  seats: number;
  equipment: string;
};

export type DayBooking = {
  id: number;
  room_id: number;
  title: string;
  people: number;
  starts_at: string;
  ends_at: string;
  booker_name: string;
  is_mine: boolean;
};

// The day runs from 08:00 to 20:00 India time, measured in minutes from midnight.
const WINDOW_START = 8 * 60;
const WINDOW_END = 20 * 60;
const SPAN = WINDOW_END - WINDOW_START;
const HOUR_MARKS = [8, 10, 12, 14, 16, 18, 20];

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// An instant from the server, read as the clock time in India.
const minutesOf = (iso: string) => {
  const [hours, minutes] = clock.format(new Date(iso)).split(":").map(Number);
  return hours * 60 + minutes;
};

const labelOf = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

const percentOf = (minutes: number) => ((minutes - WINDOW_START) / SPAN) * 100;

// The stretches between bookings that are still free inside the 08:00-20:00 window.
function freeStretches(booked: { start: number; end: number }[]) {
  const gaps: { start: number; end: number }[] = [];
  let cursor = WINDOW_START;
  for (const block of booked) {
    if (block.start > cursor) gaps.push({ start: cursor, end: block.start });
    cursor = Math.max(cursor, block.end);
  }
  if (cursor < WINDOW_END) gaps.push({ start: cursor, end: WINDOW_END });
  return gaps;
}

// One room's day: its details, a timeline of booked and free time, and the bookings as a list.
export function DayTimeline({
  room,
  bookings,
  onBook,
}: {
  room: DayRoom;
  bookings: DayBooking[];
  onBook: (room: DayRoom) => void;
}) {
  const blocks = bookings
    .map((booking) => ({
      ...booking,
      start: minutesOf(booking.starts_at),
      end: minutesOf(booking.ends_at),
    }))
    .sort((a, b) => a.start - b.start);
  const free = freeStretches(blocks);

  return (
    <section aria-label={room.name} className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{room.name}</h3>
          <p className="text-sm text-muted-foreground">
            Floor {room.floor} · {room.seats} seats · {room.equipment || "No equipment listed"}
          </p>
        </div>
        <Button size="sm" onClick={() => onBook(room)}>
          <Plus className="size-4" />
          Book
        </Button>
      </div>

      <div className="mt-4 overflow-x-auto pb-1">
        <div className="min-w-[560px]">
          <div className="relative h-11 rounded-md border bg-muted/40">
            {blocks.map((block) => (
              <div
                key={block.id}
                title={`${block.title}, ${labelOf(block.start)}–${labelOf(block.end)}, ${block.booker_name}`}
                className="absolute inset-y-1 flex items-center overflow-hidden rounded-md bg-primary px-2 text-xs font-medium text-primary-foreground"
                style={{
                  left: `${percentOf(block.start)}%`,
                  width: `${percentOf(block.end) - percentOf(block.start)}%`,
                }}
              >
                <span className="truncate">{block.title}</span>
              </div>
            ))}
          </div>
          <div className="relative mt-1 h-4 text-xs text-muted-foreground">
            {HOUR_MARKS.map((hour) => (
              <span
                key={hour}
                className="absolute -translate-x-1/2"
                style={{ left: `${percentOf(hour * 60)}%` }}
              >
                {labelOf(hour * 60)}
              </span>
            ))}
          </div>
        </div>
      </div>

      {blocks.length === 0 ? (
        <p className="mt-4 text-sm font-medium">Free all day</p>
      ) : (
        <>
          <ul className="mt-4 space-y-2">
            {blocks.map((block) => (
              <li key={block.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="font-medium tabular-nums">
                  {labelOf(block.start)}–{labelOf(block.end)}
                </span>
                <span>{block.title}</span>
                <span className="text-muted-foreground">{block.booker_name}</span>
                {block.is_mine ? <Badge variant="secondary">Your booking</Badge> : null}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">
            Free:{" "}
            {free.length === 0
              ? "no free time"
              : free.map((gap) => `${labelOf(gap.start)}–${labelOf(gap.end)}`).join(", ")}
          </p>
        </>
      )}
    </section>
  );
}
