/**
 * The version that `pnpm run bundle` makes, for a server that everybody on the internet can open.
 * Set while it is built, so nothing at run time can switch its limits off.
 */
export const ONLINE = import.meta.env.VITE_DEMO_ONLINE === "1";

/** What a visitor has to know before signing in. */
export const ONLINE_NOTE = ONLINE
  ? "Sign in as admin, manager or viewer with the password demo-password. All visitors share the data and can read it, so type nothing real. It starts anew when nobody was here for an hour. No mail is sent: every code is 000000."
  : undefined;
