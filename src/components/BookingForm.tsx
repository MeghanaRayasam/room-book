import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ApiError, apiFetch } from "@/lib/api";

export type BookableRoom = { id: number; name: string; seats: number };

// Times every 15 minutes from 08:00 to 20:00, India time.
function timeSlots(fromMinutes: number, toMinutes: number): string[] {
  const slots: string[] = [];
  for (let minutes = fromMinutes; minutes <= toMinutes; minutes += 15) {
    const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
    slots.push(`${hours}:${String(minutes % 60).padStart(2, "0")}`);
  }
  return slots;
}

const SLOTS = timeSlots(8 * 60, 20 * 60);
const START_TIMES = SLOTS.slice(0, -1);

// Books a room. The room comes from the screen that opens the form; the server checks every rule
// and its refusal message is shown above the buttons.
export function BookingForm({
  room,
  date: initialDate,
  start: initialStart = "09:00",
  onBooked,
  onCancel,
}: {
  room: BookableRoom;
  date: string;
  start?: string;
  onBooked: () => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [date, setDate] = useState(initialDate);
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState(SLOTS[Math.min(SLOTS.indexOf(initialStart) + 4, SLOTS.length - 1)]);
  const [title, setTitle] = useState("");
  const [people, setPeople] = useState("");
  const [errors, setErrors] = useState<{ title?: string; people?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);

  const book = useMutation({
    mutationFn: () =>
      apiFetch<{ booking: unknown }>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({ roomId: room.id, date, start, end, title: title.trim(), people: Number(people) }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
      onBooked();
    },
    onError: (err) => {
      setFormError(err instanceof ApiError ? err.message : "Could not book the room. Try again.");
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const next: { title?: string; people?: string } = {};
    if (!title.trim()) next.title = "Enter a meeting title";
    if (!/^\d+$/.test(people.trim()) || Number(people) < 1) {
      next.people = `Enter the number of people, up to ${room.seats}`;
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    book.mutate();
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <p className="text-sm text-muted-foreground">
        {room.name} seats up to {room.seats} people.
      </p>
      <div className="space-y-2">
        <Label htmlFor="booking-title">Meeting title</Label>
        <Input
          id="booking-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          aria-invalid={Boolean(errors.title)}
          placeholder="Weekly team sync"
        />
        {errors.title ? <p className="text-sm text-destructive">{errors.title}</p> : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="booking-date">Date</Label>
          <Input
            id="booking-date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="booking-people">Number of people</Label>
          <Input
            id="booking-people"
            inputMode="numeric"
            value={people}
            onChange={(event) => setPeople(event.target.value)}
            aria-invalid={Boolean(errors.people)}
          />
          {errors.people ? <p className="text-sm text-destructive">{errors.people}</p> : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor="booking-start">Start time</Label>
          <Select value={start} onValueChange={setStart}>
            <SelectTrigger id="booking-start" aria-label="Start time">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {START_TIMES.map((time) => (
                <SelectItem key={time} value={time}>
                  {time}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="booking-end">End time</Label>
          <Select value={end} onValueChange={setEnd}>
            <SelectTrigger id="booking-end" aria-label="End time">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SLOTS.slice(1).map((time) => (
                <SelectItem key={time} value={time}>
                  {time}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {formError ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {formError}
        </p>
      ) : null}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={book.isPending}>
          {book.isPending ? "Booking..." : "Book room"}
        </Button>
      </div>
    </form>
  );
}
