import { createOfflineStore } from "@atscript/db-client/offline";
import type { Me } from "./use-me";

/**
 * Rows on the device, for a start without a network. Off, as the demo is about the tables themselves;
 * on after `localStorage.setItem("demo-offline", "1")` and a reload.
 */
const isOn = (() => {
  try {
    return typeof window !== "undefined" && localStorage.getItem("demo-offline") === "1";
  } catch {
    // This browser forbids storage: then nothing is kept.
    return false;
  }
})();
export const offline = isOn ? createOfflineStore() : undefined;

const LAST = "demo-offline-me";
const idOf = (me: Me) => `${me.userId}:${me.roleName}`;

/** Who was here last and has not signed out: the page has them when the server cannot be asked. */
export const lastMe = (): Me | null =>
  offline ? (JSON.parse(localStorage.getItem(LAST) ?? "null") as Me | null) : null;

/** The server has said who is signed in. `null`: everything on the device is deleted. */
export async function keepFor(me: Me | null): Promise<void> {
  if (!offline) return;
  if (me) localStorage.setItem(LAST, JSON.stringify(me));
  else localStorage.removeItem(LAST);
  await offline.setUser(me && idOf(me));
}

// Before the first table asks: what is read earlier is not kept.
const last = lastMe();
if (last) void offline?.setUser(idOf(last));
