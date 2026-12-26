import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  type MouseEvent,
  type PointerEvent,
  type RefCallback,
  type SyntheticEvent,
} from "react";
import type { ColumnDef } from "@atscript/ui";
import { useLatest } from "@atscript/react-form/internal";
import { useAsUnitTexts, useTracked } from "@atscript/react-form/reactivity";
import {
  createQuickViewName,
  quickViewOf,
  readQuickViewName,
  runQuickViewWindow,
  type QuickView,
  type QuickViewContent,
} from "@atscript/ui-core/table";
import { asCoreEvent } from "../events";
import { useCore } from "./context";
import type { AsRow, AsTableHandle } from "./table-types";

function useQuickView(hook: string, table?: AsTableHandle): QuickView {
  const { state, client } = useCore(hook, table);
  return quickViewOf(state, { texts: useAsUnitTexts(), client });
}

/** What `useAsQuickView` gives. */
export interface UseAsQuickViewReturn extends Pick<QuickView, "open" | "close" | "retry"> {
  /** What it shows; `null` while it is closed. */
  content: QuickViewContent | null;
  /**
   * For a click on the link to the record's page: a plain one goes there as an action of the table
   * does, and closes the quick view; any other is the browser's.
   */
  onLinkClick: (event: MouseEvent) => void;
}

/**
 * The quick view of the table around it, or of `table`: the key facts of the record that a cell
 * names. For a window of your own; `<AsQuickView>` is the one that comes with it. All parts of a
 * table share one, which shows one record at a time.
 */
export function useAsQuickView(table?: AsTableHandle): UseAsQuickViewReturn {
  const view = useQuickView("useAsQuickView", table);
  const content = useTracked(view.content);
  return useMemo(() => {
    const { open, close, retry, follow } = view;
    return { content, open, close, retry, onLinkClick: (event) => follow(asCoreEvent(event)) };
  }, [view, content]);
}

/**
 * The `ref` for a window of your own that behaves like ours: a
 * `<dialog popover="manual" tabIndex={-1} key={content.id}>`, on the page while there is a `content`.
 * It stands beside the name, or below 640 px comes from below over the page; it takes the focus and
 * gives it back; it closes by Escape, a press outside, Tab beyond its end, and with its row.
 */
export function useAsQuickViewWindow(table?: AsTableHandle): RefCallback<HTMLDialogElement> {
  const view = useQuickView("useAsQuickViewWindow", table);
  return useCallback(
    (element) => (element ? runQuickViewWindow(element, view) : undefined),
    [view],
  );
}

/** What `useAsQuickViewName` gives. */
export interface UseAsQuickViewNameReturn {
  /**
   * Whether this value has a quick view: its column has one (`quickView` of the table), and this user
   * may read the record. Without one the name is plain text.
   */
  isOffered: boolean;
  /** With `name: "link"`, for an `<a>` with the name: the button stands beside it then. */
  linkProps:
    | {
        href: string;
        onClick: (event: MouseEvent) => void;
        onDoubleClick: (event: MouseEvent) => void;
      }
    | undefined;
  /** For the button that opens and closes it. The row hears neither its click nor its double click. */
  buttonProps: {
    type: "button";
    "aria-haspopup": "dialog";
    "aria-expanded": boolean;
    onClick: (event: MouseEvent) => void;
    onDoubleClick: (event: MouseEvent) => void;
    onPointerEnter: (event: PointerEvent) => void;
    onPointerLeave: (event: PointerEvent) => void;
  };
  /** For the text: marks a name that shows itself whole when it is cut off. */
  isQuiet: boolean;
}

const stop = (event: SyntheticEvent) => event.stopPropagation();

/**
 * The name in a cell of your own that opens the quick view of its table. The stock cells do it by
 * themselves.
 *
 * ```tsx
 * const { isOffered, buttonProps } = useAsQuickViewName(row, column);
 * return <td {...cellProps}>{isOffered ? <button {...buttonProps}>{text}</button> : text}</td>;
 * ```
 */
export function useAsQuickViewName(row: AsRow, column: ColumnDef): UseAsQuickViewNameReturn {
  const view = useQuickView("useAsQuickViewName");
  const place = useLatest({ row, column });
  const { name, buttonProps, onLinkClick } = useMemo(() => {
    const name = createQuickViewName(view, () => place.current);
    const { click, dblclick, pointerenter, pointerleave } = name.handlers;
    return {
      name,
      onLinkClick: (event: MouseEvent) => name.onLinkClick(asCoreEvent(event)),
      buttonProps: {
        type: "button" as const,
        "aria-haspopup": "dialog" as const,
        onClick: (event: MouseEvent) => click(asCoreEvent(event)),
        onDoubleClick: (event: MouseEvent) => dblclick(asCoreEvent(event)),
        onPointerEnter: (event: PointerEvent) => pointerenter(asCoreEvent(event)),
        onPointerLeave: (event: PointerEvent) => pointerleave(asCoreEvent(event)),
      },
    };
  }, [view, place]);
  // Of the row of this render.
  const read = useCallback(() => readQuickViewName(view, row, column), [view, row, column]);
  const state = useTracked(read);
  const isOffered = state !== undefined;
  useLayoutEffect(() => name.moved(), [name, row, column, isOffered]);
  useEffect(() => () => name.moved(true), [name]);
  const href = state?.href;
  return {
    isOffered,
    linkProps: href === undefined ? undefined : { href, onClick: onLinkClick, onDoubleClick: stop },
    buttonProps: { ...buttonProps, "aria-expanded": state?.isOpen ?? false },
    isQuiet: state?.isQuiet ?? false,
  };
}
