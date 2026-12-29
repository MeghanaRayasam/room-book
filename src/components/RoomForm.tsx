import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, apiFetch } from "@/lib/api";

export type Room = {
  id: number;
  name: string;
  floor: number;
  seats: number;
  equipment: string;
  active: boolean;
};

type Fields = { name: string; floor: string; seats: string; equipment: string };
type FieldErrors = Partial<Record<keyof Fields, string>>;

// Adds a room when no room is passed in, or edits the room passed in. Fields are checked here
// first; the server checks them again and its message is shown above the buttons.
export function RoomForm({
  room,
  onSaved,
  onCancel,
}: {
  room?: Room;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [fields, setFields] = useState<Fields>({
    name: room?.name ?? "",
    floor: room ? String(room.floor) : "",
    seats: room ? String(room.seats) : "",
    equipment: room?.equipment ?? "",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (payload: { name: string; floor: number; seats: number; equipment: string }) =>
      room
        ? apiFetch(`/api/rooms/${room.id}`, { method: "PATCH", body: JSON.stringify(payload) })
        : apiFetch("/api/rooms", { method: "POST", body: JSON.stringify(payload) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      onSaved();
    },
    onError: (err) => {
      setFormError(err instanceof ApiError ? err.message : "Could not save the room. Try again.");
    },
  });

  const update = (key: keyof Fields) => (event: { target: { value: string } }) =>
    setFields((current) => ({ ...current, [key]: event.target.value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const next: FieldErrors = {};
    const name = fields.name.trim();
    if (!name) next.name = "Enter a room name";
    if (!/^-?\d+$/.test(fields.floor.trim())) next.floor = "Enter the floor as a whole number";
    if (!/^\d+$/.test(fields.seats.trim()) || Number(fields.seats) < 1) {
      next.seats = "Seats must be a whole number of at least 1";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    save.mutate({
      name,
      floor: Number(fields.floor),
      seats: Number(fields.seats),
      equipment: fields.equipment.trim(),
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="room-name">Room name</Label>
        <Input
          id="room-name"
          value={fields.name}
          onChange={update("name")}
          aria-invalid={Boolean(errors.name)}
          placeholder="Harbour Hall"
        />
        {errors.name ? <p className="text-sm text-destructive">{errors.name}</p> : null}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="room-floor">Floor</Label>
          <Input
            id="room-floor"
            inputMode="numeric"
            value={fields.floor}
            onChange={update("floor")}
            aria-invalid={Boolean(errors.floor)}
          />
          {errors.floor ? <p className="text-sm text-destructive">{errors.floor}</p> : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor="room-seats">Seats</Label>
          <Input
            id="room-seats"
            inputMode="numeric"
            value={fields.seats}
            onChange={update("seats")}
            aria-invalid={Boolean(errors.seats)}
          />
          {errors.seats ? <p className="text-sm text-destructive">{errors.seats}</p> : null}
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="room-equipment">Equipment</Label>
        <Input
          id="room-equipment"
          value={fields.equipment}
          onChange={update("equipment")}
          placeholder="Screen, whiteboard, video call"
        />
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
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving..." : "Save room"}
        </Button>
      </div>
    </form>
  );
}
