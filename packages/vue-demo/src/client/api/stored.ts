/** `localStorage`, or nothing where this browser forbids it, and on the server. */
export function allowedStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
