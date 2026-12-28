import { useAsLocale } from "@atscript/react-form/locale";
import { useTracked } from "@atscript/react-form/reactivity";
import {
  giveFocusBack,
  OFFLINE_RETRY_TEXTS,
  offlineRetry,
  retryNow,
} from "@atscript/ui-core/table";
import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * "Offline, data from 14:05", and a button that asks the server at once: above the first of the parts
 * of a page that show the same table.
 */
export function OfflineNote({ note }: { note: string }) {
  const { t } = useAsLocale();
  const retry = useTracked(offlineRetry);
  const retryText = t(OFFLINE_RETRY_TEXTS[retry]);
  // A screen reader hears only of what changes in an element that is there.
  const status = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    status.current!.textContent = note;
  }, [note]);
  useEffect(() => {
    if (retry !== "ready") status.current!.textContent = retryText;
  }, [retry, retryText]);

  // The server is back: the note goes, and the focus is not to fall to the page.
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const own = root.current!;
    return () => {
      const around = own.contains(document.activeElement) && own.parentElement;
      if (around) queueMicrotask(() => around.isConnected && giveFocusBack(around));
    };
  }, []);
  return (
    <div ref={root} className="as-offline-note">
      <span className="as-offline-note-icon i-as-offline" aria-hidden="true" />
      <span aria-hidden="true">{note}</span>
      <button
        type="button"
        className="as-offline-note-btn"
        aria-disabled={retry !== "ready" || undefined}
        onClick={() => void retryNow()}
      >
        {retryText}
      </button>
      <span ref={status} className="as-sr-only" role="status" />
    </div>
  );
}
