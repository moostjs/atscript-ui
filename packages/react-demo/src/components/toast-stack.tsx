import { useEffect, useState } from "react";
import {
  on403,
  onActionToast,
  type ActionToast,
} from "@atscript/vue-demo/src/client/api/error-bus";

/** What an action said, and what the server refused, for some seconds. */
export function ToastStack() {
  const [entries, setEntries] = useState<ActionToast[]>([]);
  const dismiss = (id: string) => setEntries((now) => now.filter((entry) => entry.id !== id));
  useEffect(() => {
    function push(entry: ActionToast) {
      setEntries((now) => [...now, entry]);
      setTimeout(() => setEntries((now) => now.filter(({ id }) => id !== entry.id)), 5000);
    }
    const offs = [
      on403.on(({ id, message }) => push({ id, ok: false, message })),
      onActionToast.on(push),
    ];
    return () => offs.forEach((off) => off());
  }, []);
  return (
    <div className="fixed bottom-4 right-4 flex flex-col gap-$xs z-50">
      {entries.map(({ id, ok, message }) => (
        <div
          key={id}
          className={`layer-0 px-$m py-$s rounded-r2 shadow-popup flex items-center gap-$s border-1 ${ok ? "scope-good" : "scope-error"}`}
        >
          <span
            className={`${ok ? "i-as-check" : "i-as-warning"} text-current-hl text-[1.25em]`}
            aria-hidden="true"
          />
          <span className="text-current">{message}</span>
          <button
            type="button"
            className="ml-$s c8-flat fingertip-xs px-$xs rounded-r1"
            aria-label="Dismiss"
            onClick={() => dismiss(id)}
          >
            <span className="i-as-close" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
