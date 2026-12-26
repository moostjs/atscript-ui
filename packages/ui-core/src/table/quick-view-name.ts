import { codeOf, type ColumnDef } from "@atscript/ui";
import { getCellValue } from "@atscript/ui-table";
import type { QuickView } from "./quick-view";

/** The mouse rests this long on a name before the quick view opens by itself. */
const REST_MS = 400;
/** It is gone this long before such a quick view closes: the way from the name into the window. */
const GONE_MS = 250;

/** The mouse is over one thing at a time: the timers are those of the page. */
let resting: ReturnType<typeof setTimeout> | undefined;
let leaving: ReturnType<typeof setTimeout> | undefined;

const ofMouse = (event: PointerEvent) => event.pointerType === "mouse";
const anchorOf = (event: Event) => event.currentTarget as HTMLElement;

/** The mouse came into a quick view that it opened: it stays. */
export function stayOpen(): void {
  clearTimeout(leaving);
}

/** The mouse left the name or the window: what it alone opened closes. */
export function closeSoon(view: Pick<QuickView, "content" | "close">): void {
  clearTimeout(leaving);
  leaving = setTimeout(() => {
    if (view.content.value?.byHover) view.close();
  }, GONE_MS);
}

/** What the cell shows of the name. */
export interface QuickViewNameState {
  /** The quick view is open for this name. */
  isOpen: boolean;
  /** With `name: "link"`: the address the name itself opens. The quick view has a button beside it. */
  href: string | undefined;
  /**
   * The name has nothing else that comes by the mouse alone or by a long tap: a name that is cut off
   * may show itself whole then.
   */
  isQuiet: boolean;
}

/** The name in a cell that opens the quick view. */
export interface QuickViewName {
  /** `undefined`: plain text. There is no quick view of this value, or not for this user. Reactive. */
  read: () => QuickViewNameState | undefined;
  /** For the button. The row hears neither a click nor a double click on it. */
  handlers: {
    click: (event: MouseEvent) => void;
    dblclick: (event: MouseEvent) => void;
    pointerenter: (event: PointerEvent) => void;
    pointerleave: (event: PointerEvent) => void;
  };
  /** For the link of `name: "link"`. */
  onLinkClick: (event: MouseEvent) => void;
  /**
   * The cell shows another row now, or is gone (`isGone`). A quick view that it opened closes then:
   * it would stand beside a stranger. A new version of the same row changes nothing.
   */
  moved: (isGone?: boolean) => void;
}

/** {@link QuickViewName.read} of one row. */
export function readQuickViewName(
  view: QuickView,
  row: Record<string, unknown>,
  column: ColumnDef,
): QuickViewNameState | undefined {
  if (codeOf(getCellValue(row, column.path)) === undefined || !view.offers(column)) {
    return undefined;
  }
  const { name, hover } = view.settingsOf(column);
  const href = name === "link" ? view.linkOf(row, column)?.href : undefined;
  return { isOpen: view.isOpenAt(row, column), href, isQuiet: !hover && href === undefined };
}

/** `now` says of which row and column, at each call. */
export function createQuickViewName(
  view: QuickView,
  now: () => { row: Record<string, unknown>; column: ColumnDef },
): QuickViewName {
  /** The button that opened it last. */
  let button: HTMLElement | undefined;
  const isMine = () => button !== undefined && view.content.value?.anchor === button;

  const read = () => {
    const { row, column } = now();
    return readQuickViewName(view, row, column);
  };

  return {
    read,
    handlers: {
      click(event) {
        event.stopPropagation();
        clearTimeout(resting);
        const { row, column } = now();
        button = anchorOf(event);
        if (isMine() && !view.content.value!.byHover) {
          // The second click of a double click would close it at once.
          if (event.detail <= 1) view.close();
          return;
        }
        view.open(row, column, { anchor: button });
      },
      dblclick: (event) => event.stopPropagation(),
      pointerenter(event) {
        const { row, column } = now();
        if (!ofMouse(event) || !view.settingsOf(column).hover) return;
        const anchor = anchorOf(event);
        stayOpen();
        clearTimeout(resting);
        if (view.content.value?.anchor === anchor) return;
        resting = setTimeout(() => {
          const shown = view.content.value;
          // One that the user pressed for stays.
          if ((shown && !shown.byHover) || !anchor.isConnected) return;
          button = anchor;
          view.open(row, column, { anchor, byHover: true });
        }, REST_MS);
      },
      pointerleave(event) {
        if (!ofMouse(event)) return;
        clearTimeout(resting);
        if (view.content.value?.byHover) closeSoon(view);
      },
    },
    onLinkClick(event) {
      event.stopPropagation();
      const { row, column } = now();
      view.follow(event, row, column);
    },
    moved(isGone = false) {
      const shown = view.content.value;
      if (!shown || !isMine()) return;
      const { row } = now();
      const { path } = shown.column;
      const isSame =
        !isGone && read()?.isOpen && getCellValue(row, path) === getCellValue(shown.row, path);
      if (!isSame) view.close();
    },
  };
}
