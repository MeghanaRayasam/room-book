import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, DoorOpen } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BookingForm } from "@/components/BookingForm";
import { DayTimeline, type DayBooking, type DayRoom } from "@/components/DayTimeline";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { LoadingState } from "@/components/states/LoadingState";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { apiFetch } from "@/lib/api";

type DayResponse = { date: string; rooms: DayRoom[]; bookings: DayBooking[] };

// Today's date in India time, as YYYY-MM-DD.
const todayInIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

function shiftDate(date: string, days: number) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

const longDate = (date: string) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${date}T00:00:00+05:30`));

// The day view: every active room with its booked and free time for one date, and a Book button per room.
export default function DayView() {
  const [date, setDate] = useState(todayInIndia);
  const [bookingRoom, setBookingRoom] = useState<DayRoom | null>(null);

  const day = useQuery({
    queryKey: ["bookings", date],
    queryFn: () => apiFetch<DayResponse>(`/api/bookings/day?date=${date}`),
  });
  const rooms = day.data?.rooms ?? [];

  return (
    <PageContainer>
      <PageHeader
        title="Day view"
        description={longDate(date)}
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <Button variant="outline" size="icon" aria-label="Previous day" onClick={() => setDate(shiftDate(date, -1))}>
              <ChevronLeft className="size-4" />
            </Button>
            <div className="space-y-1">
              <Label htmlFor="day-date">Date</Label>
              <Input
                id="day-date"
                type="date"
                value={date}
                className="w-auto"
                onChange={(event) => event.target.value && setDate(event.target.value)}
              />
            </div>
            <Button variant="outline" size="icon" aria-label="Next day" onClick={() => setDate(shiftDate(date, 1))}>
              <ChevronRight className="size-4" />
            </Button>
            <Button variant="outline" onClick={() => setDate(todayInIndia())}>
              Today
            </Button>
          </div>
        }
      />

      {day.isLoading ? (
        <div data-testid="day-loading">
          <LoadingState variant="table" />
        </div>
      ) : day.isError ? (
        <ErrorState message={day.error.message} onRetry={() => day.refetch()} />
      ) : rooms.length === 0 ? (
        <EmptyState
          icon={DoorOpen}
          title="No rooms open for booking"
          description="Ask an admin to add a meeting room."
        />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Blue blocks are booked. Everything else is free. Times are in India time (IST), 08:00 to 20:00.
          </p>
          <div className="grid gap-4">
            {rooms.map((room) => (
              <DayTimeline
                key={room.id}
                room={room}
                bookings={(day.data?.bookings ?? []).filter((booking) => booking.room_id === room.id)}
                onBook={setBookingRoom}
              />
            ))}
          </div>
        </div>
      )}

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
              onBooked={() => setBookingRoom(null)}
              onCancel={() => setBookingRoom(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
