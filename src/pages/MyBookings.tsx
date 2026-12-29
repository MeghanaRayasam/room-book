import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { LoadingState } from "@/components/states/LoadingState";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { apiFetch } from "@/lib/api";

type MyBooking = {
  id: number;
  title: string;
  people: number;
  starts_at: string;
  ends_at: string;
  room_name: string;
  floor: string;
};

const formatWhen = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));

// My bookings: the signed-in user's upcoming bookings, each with a Cancel button.
export default function MyBookings() {
  const queryClient = useQueryClient();
  const [cancelError, setCancelError] = useState<string | null>(null);

  const mine = useQuery({
    queryKey: ["mybookings"],
    queryFn: () => apiFetch<{ bookings: MyBooking[] }>("/api/bookings/mine"),
  });

  const cancel = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/bookings/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setCancelError(null);
      queryClient.invalidateQueries({ queryKey: ["mybookings"] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (error: Error) => setCancelError(error.message),
  });

  const bookings = mine.data?.bookings ?? [];

  return (
    <PageContainer>
      <PageHeader title="My bookings" description="Your upcoming meetings, soonest first. Times are in India time (IST)." />

      {cancelError && <ErrorState title="Cancellation refused" message={cancelError} />}

      {mine.isLoading ? (
        <div data-testid="mybookings-loading">
          <LoadingState variant="list" count={3} />
        </div>
      ) : mine.isError ? (
        <ErrorState message={mine.error.message} onRetry={() => mine.refetch()} />
      ) : bookings.length === 0 ? (
        <EmptyState icon={CalendarClock} title="No upcoming bookings" description="Book a room from the day view or Find a room." />
      ) : (
        <ul className="grid gap-3">
          {bookings.map((booking) => (
            <li
              key={booking.id}
              className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <p className="font-semibold">{booking.title}</p>
                <p className="text-sm text-muted-foreground">
                  {booking.room_name} (floor {booking.floor}) · {booking.people} people
                </p>
                <p className="text-sm">
                  {formatWhen(booking.starts_at)} to {formatWhen(booking.ends_at)}
                </p>
              </div>
              <Button
                variant="outline"
                disabled={cancel.isPending}
                onClick={() => cancel.mutate(booking.id)}
                aria-label={`Cancel ${booking.title}`}
              >
                Cancel
              </Button>
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}
