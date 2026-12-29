import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DoorOpen, Plus, ShieldAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { LoadingState } from "@/components/states/LoadingState";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { RoomForm, type Room } from "@/components/RoomForm";
import { ApiError, apiFetch, useCurrentUser } from "@/lib/api";

export default function Rooms() {
  const me = useCurrentUser();
  const queryClient = useQueryClient();
  const isAdmin = me.data?.user?.role === "admin";
  const [editing, setEditing] = useState<Room | "new" | null>(null);
  const [deactivating, setDeactivating] = useState<Room | null>(null);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);

  const rooms = useQuery({
    queryKey: ["rooms"],
    queryFn: () => apiFetch<{ rooms: Room[] }>("/api/rooms"),
    enabled: isAdmin,
  });

  const deactivate = useMutation({
    mutationFn: (room: Room) =>
      apiFetch(`/api/rooms/${room.id}`, { method: "PATCH", body: JSON.stringify({ active: false }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      setDeactivating(null);
      setDeactivateError(null);
    },
    onError: (err) => {
      setDeactivateError(err instanceof ApiError ? err.message : "Could not deactivate the room. Try again.");
    },
  });

  if (me.isLoading) return <LoadingState variant="table" />;

  if (!isAdmin) {
    return (
      <PageContainer>
        <PageHeader title="Manage rooms" />
        <Card className="rounded-xl border shadow-none">
          <CardContent className="flex items-center gap-3 p-6 text-muted-foreground">
            <ShieldAlert className="size-5 text-primary" />
            Only admins can manage rooms.
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  const list = rooms.data?.rooms ?? [];

  return (
    <PageContainer>
      <PageHeader
        title="Manage rooms"
        description="Add rooms, change their details and deactivate rooms that are not available."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus className="size-4" />
            Add room
          </Button>
        }
      />

      {rooms.isLoading ? (
        <LoadingState variant="table" />
      ) : rooms.isError ? (
        <ErrorState message={rooms.error.message} onRetry={() => rooms.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={DoorOpen}
          title="No rooms yet"
          description="Add the first meeting room so people can start booking."
          action={
            <Button onClick={() => setEditing("new")}>
              <Plus className="size-4" />
              Add room
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Floor</TableHead>
                <TableHead>Seats</TableHead>
                <TableHead>Equipment</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((room) => (
                <TableRow key={room.id}>
                  <TableCell className="font-medium">{room.name}</TableCell>
                  <TableCell>{room.floor}</TableCell>
                  <TableCell>{room.seats}</TableCell>
                  <TableCell className="text-muted-foreground">{room.equipment || "None"}</TableCell>
                  <TableCell>
                    <Badge variant={room.active ? "secondary" : "outline"}>
                      {room.active ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setEditing(room)}>
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!room.active}
                        onClick={() => {
                          setDeactivateError(null);
                          setDeactivating(room);
                        }}
                      >
                        Deactivate
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="rounded-xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Add room" : "Edit room"}</DialogTitle>
            <DialogDescription>
              Name, floor, number of seats and the equipment people can use.
            </DialogDescription>
          </DialogHeader>
          {editing !== null ? (
            <RoomForm
              room={editing === "new" ? undefined : editing}
              onSaved={() => setEditing(null)}
              onCancel={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertDialog open={deactivating !== null} onOpenChange={(open) => !open && setDeactivating(null)}>
        <AlertDialogContent className="rounded-xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Deactivate {deactivating?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The room will stop taking new bookings and will leave search. Existing bookings stay.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deactivateError ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {deactivateError}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel>Keep active</AlertDialogCancel>
            <AlertDialogAction
              disabled={deactivate.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (deactivating) deactivate.mutate(deactivating);
              }}
            >
              {deactivate.isPending ? "Deactivating..." : "Deactivate"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageContainer>
  );
}
