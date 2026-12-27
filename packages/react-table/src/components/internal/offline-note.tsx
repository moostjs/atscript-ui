import { useEffect, useRef } from "react";

/** "Offline, data from 14:05": above the first of the parts of a page that show the same table. */
export function OfflineNote({ note }: { note: string }) {
  return note ? <Note note={note} /> : null;
}

function Note({ note }: { note: string }) {
  // A screen reader hears only of what changes in an element that is there.
  const status = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    status.current!.textContent = note;
  }, [note]);
  return (
    <div className="as-offline-note">
      <span className="as-offline-note-icon i-as-offline" aria-hidden="true" />
      <span aria-hidden="true">{note}</span>
      <span ref={status} className="as-sr-only" role="status" />
    </div>
  );
}
