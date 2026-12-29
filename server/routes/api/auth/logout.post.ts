import { defineHandler } from "nitro";
import { endSession } from "../../../../api/_lib/session";

// Ends the current session and clears its cookie.
export default defineHandler(async (event) => {
  await endSession(event);
  return { ok: true };
});
