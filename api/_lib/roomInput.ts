export type RoomInput = {
  name: string;
  floor: number;
  seats: number;
  equipment: string;
};

export type RoomInputResult = { ok: true; room: RoomInput } | { ok: false; error: string };

// Checks the room fields sent by the admin form. Used by create and edit on the server.
export function parseRoomInput(body: Record<string, unknown> | undefined): RoomInputResult {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return { ok: false, error: "Enter a room name" };

  const floorText = String(body?.floor ?? "").trim();
  const floor = Number(floorText);
  if (!floorText || !Number.isInteger(floor)) {
    return { ok: false, error: "Enter the floor as a whole number" };
  }

  const seatsText = String(body?.seats ?? "").trim();
  const seats = Number(seatsText);
  if (!seatsText || !Number.isInteger(seats) || seats < 1) {
    return { ok: false, error: "Seats must be a whole number of at least 1" };
  }

  const equipment = typeof body?.equipment === "string" ? body.equipment.trim() : "";
  return { ok: true, room: { name, floor, seats, equipment } };
}
