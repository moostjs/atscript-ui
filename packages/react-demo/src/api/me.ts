import { useEffect, useSyncExternalStore } from "react";
import { setMetaCacheIdentity } from "@atscript/ui";
import { sharedFetch } from "@atscript/vue-demo/src/client/api/fetch";
import type { Me } from "@atscript/vue-demo/src/client/api/use-me";

export type { Me };

/** `undefined`: not known yet. */
let current: Me | null | undefined;
let request: Promise<void> | undefined;
const changed = new EventTarget();

/** What the server says about a table depends on who asks, so the cache of that does too. */
export function setMe(me: Me | null): void {
  current = me;
  setMetaCacheIdentity(me ? `${me.userId}:${me.roleName}` : null);
  changed.dispatchEvent(new Event("change"));
}

export async function refreshMe(): Promise<void> {
  const res = await sharedFetch("/api/me");
  setMe(res.ok ? ((await res.json()) as Me) : null);
}

export async function logout(): Promise<void> {
  try {
    await sharedFetch("/api/auth/logout", { method: "POST" });
  } finally {
    setMe(null);
  }
}

function subscribe(onChange: () => void) {
  changed.addEventListener("change", onChange);
  return () => changed.removeEventListener("change", onChange);
}

/** Who has signed in; `null`: nobody, `undefined`: not known yet. */
export function useMe(): Me | null | undefined {
  const me = useSyncExternalStore(
    subscribe,
    () => current,
    () => undefined,
  );
  useEffect(() => {
    if (current === undefined) request ??= refreshMe().catch(() => setMe(null));
  }, []);
  return me;
}
