import { useEffect, useRef } from "react";

/** "The server is busy, waiting…": in the first of the parts of a page that wait. */
export function BusyNote({ note }: { note: string }) {
  // A screen reader hears only of what changes in an element that is there.
  const status = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    status.current!.textContent = note;
  }, [note]);
  return (
    <div className="as-busy-note">
      <span className="as-busy-note-icon i-as-clock" aria-hidden="true" />
      <span aria-hidden="true">{note}</span>
      <span ref={status} className="as-sr-only" role="status" />
    </div>
  );
}
