import type { SelectionMode } from "@atscript/ui-table";
import type { Unit } from "../reactivity";
import { isRowsGuest } from "./rows-host";
import type { ReactiveTableState, SelectOn } from "./types";

/** What the first click of the last double click, or a single one, went through. */
let firstClick: EventTarget[] = [];
let tables = 0;

const noteClick = (event: MouseEvent) => {
  if (event.detail <= 1) firstClick = event.composedPath();
};

/** Runs with every table, for {@link isStrayClick}. */
export const firstClicks: Unit = {
  start() {
    if (typeof document === "undefined") return () => {};
    if (tables++ === 0) document.addEventListener("click", noteClick, true);
    return () => {
      if (--tables > 0) return;
      document.removeEventListener("click", noteClick, true);
      firstClick = [];
    };
  },
};

/**
 * Whether a click on a row is the second one of a double click that began elsewhere: on the button
 * of a dialog or the entry of a menu, which closed and left the row under the pointer. Such a click,
 * and its `dblclick`, are not meant for the row.
 */
export function isStrayClick(event: MouseEvent): boolean {
  return (
    event.detail > 1 &&
    event.currentTarget !== null &&
    firstClick.length > 0 &&
    !firstClick.includes(event.currentTarget)
  );
}

/** When a tap has opened a row. */
let tappedAt = -Infinity;
const DOUBLE_TAP_MS = 600;

/**
 * A click on a row makes it the active one and toggles it — not with `selectOn: "control"`, where
 * only the checkbox selects. It never runs the main action: that takes a double click or Enter. But
 * in the rows of a group, where nothing is selected, the tap of a finger does.
 */
export function clickRow(
  state: ReactiveTableState,
  row: Record<string, unknown>,
  index: number,
  opts: { select: SelectionMode; selectOn: SelectOn },
  event?: MouseEvent,
  /** What has clicked; a click event of React does not say it itself. */
  pointerType = (event as Partial<PointerEvent> | undefined)?.pointerType,
): void {
  state.setActive(index);
  const isTap = pointerType === "touch" || pointerType === "pen";
  if (opts.select === "none" && event && isTap && isRowsGuest(state)) {
    if (event.detail > 1) return;
    tappedAt = event.timeStamp;
    state.requestMainAction(event);
    return;
  }
  if (opts.select === "none" || opts.selectOn === "control") return;
  // Refuses a row that is not selectable. The row itself, not the loaded one at `index`: a local
  // sort reorders.
  state.toggleRow(row, index, opts.select);
}

/** A double click on a row runs its main action, in every selection mode. */
export function doubleClickRow(state: ReactiveTableState, index: number, event: MouseEvent): void {
  // Two taps: the first one has opened the row.
  if (event.timeStamp - tappedAt < DOUBLE_TAP_MS) return;
  state.setActive(index);
  state.requestMainAction(event);
}
