import { defineHandler } from "nitro";
import { currentUser } from "../../../../api/_lib/session";

// Returns the signed-in user, or null when nobody is signed in.
export default defineHandler(async (event) => {
  return { user: await currentUser(event) };
});
