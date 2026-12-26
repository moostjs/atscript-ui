export const SESSION_COOKIE = "demo.sid";
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

/** The attributes of the session cookie; over https it is never sent without it. */
export const sessionCookieAttrs = (maxAge = SESSION_MAX_AGE_SEC) => ({
  httpOnly: true,
  sameSite: "Lax" as const,
  path: "/",
  maxAge, // seconds
  ...(process.env.DEMO_BASE_URL?.startsWith("https:") && { secure: true }),
});

export interface SessionPayload {
  userId: number;
  username: string;
  roleId: number;
  roleName: "admin" | "manager" | "viewer";
  issuedAt: number; // unix seconds
}
