import { randomBytes } from "node:crypto";
import { ONLINE } from "../../online";

// Whoever knows the secret signs in as anybody, so the one in the sources is for development only.
const fallback = ONLINE ? randomBytes(32).toString("hex") : "dev-secret-change-me";

/** What session cookies and the states of workflows are signed with. */
export const sessionSecret = (): string => process.env.SESSION_SECRET || fallback;
