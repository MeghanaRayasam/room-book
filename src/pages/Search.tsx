import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { DoorOpen, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BookingForm } from "@/components/BookingForm";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { ErrorState } from "@/components/states/ErrorState";
import { apiFetch, ApiError } from "@/lib/api";

type FreeRoom = { id: number; name: string; floor: number; seats: number; equipment: string };
type SearchResponse = { rooms: FreeRoom[] };

// Today's date in India time, as YYYY-MM-DD.
const todayInIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

// Finds the active rooms free for the whole range that seat enough people.
export default function Search() {
  const [date, setDate] = useState(todayInIndia);
  const [start, setStart] = useState("10:00");
  const [end, setEnd] = useState("11:00");
  const [people, setPeople] = useState("2");
  const [bookingRoom, setBookingRoom] = useState<FreeRoom | null>(null);

  const search = useMutation({
    mutationFn: () => {
      const params = new URLSearchParams({ date, start, end, people });
      return apiFetch<SearchResponse>(`/api/rooms/search?${params.toString()}`);
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    search.mutate();
  };

  const rooms = search.data?.rooms ?? [];
  const searchError = search.error instanceof ApiError ? search.error.message : null;

  return (
    <PageContainer>
      <PageHeader title="Find a room" description="Rooms that are free for the whole time and seat enough people." />

      <form onSubmit={submit} className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
        <div className="space-y-1">
          <Label htmlFor="search-date">Date</Label>
          <Input id="search-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="search-start">Start time</Label>
          <Input id="search-start" type="time" step={900} value={start} onChange={(e) => setStart(e.target.value)} required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="search-end">End time</Label>
          <Input id="search-end" type="time" step={900} value={end} onChange={(e) => setEnd(e.target.value)} required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="search-people">Number of people</Label>
          <Input id="search-people" type="number" min={1} value={people} onChange={(e) => setPeople(e.target.value)} required />
        </div>
        <Button type="submit" disabled={search.isPending}>
          {search.isPending ? "Searching…" : "Search"}
        </Button>
      </form>

      <div className="mt-6 space-y-3">
        {searchError && <ErrorState title="Search refused" message={searchError} />}

        {search.isSuccess && rooms.length === 0 && (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No rooms are free for that time
          </p>
        )}

        {rooms.map((room) => (
          <div
            key={room.id}
            data-testid={`room-result-${room.id}`}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4"
          >
            <div className="space-y-1">
              <p className="flex items-center gap-2 font-medium">
                <DoorOpen className="size-4 text-primary" aria-hidden="true" />
                {room.name}
              </p>
              <p className="text-sm text-muted-foreground">Floor {room.floor}{room.equipment ? ` · ${room.equipment}` : ""}</p>
            </div>
            <div className="flex items-center gap-4">
              <p className="flex items-center gap-1 text-sm text-muted-foreground">
                <Users className="size-4" aria-hidden="true" />
                Seats {room.seats}
              </p>
              <Button onClick={() => setBookingRoom(room)}>Book</Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={bookingRoom !== null} onOpenChange={(open) => !open && setBookingRoom(null)}>
        <DialogContent className="rounded-xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Book {bookingRoom?.name}</DialogTitle>
            <DialogDescription>Choose the time and tell us about the meeting.</DialogDescription>
          </DialogHeader>
          {bookingRoom ? (
            <BookingForm
              room={bookingRoom}
              date={date}
              start={start}
              onBooked={() => setBookingRoom(null)}
              onCancel={() => setBookingRoom(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
