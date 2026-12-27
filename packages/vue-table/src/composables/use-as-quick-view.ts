import {
  createQuickViewName,
  quickViewOf,
  runQuickViewWindow,
  type QuickView,
  type QuickViewContent,
} from "@atscript/ui-core/table";
import type { ColumnDef } from "@atscript/ui";
import { useAsTexts } from "@atscript/vue-form/locale";
import {
  computed,
  onScopeDispose,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
} from "vue";
import { useTableContext } from "./use-table-state";

function useQuickView(): QuickView {
  const { state, client } = useTableContext();
  return quickViewOf(state, { texts: useAsTexts(), client: () => client });
}

/** What {@link useAsQuickView} gives. */
export interface UseAsQuickViewReturn extends Pick<QuickView, "open" | "close" | "retry"> {
  /** What it shows; `null` while it is closed. */
  content: ComputedRef<QuickViewContent | null>;
  /**
   * For a click on the link to the record's page: a plain one goes there as an action of the table
   * does, and closes the quick view; any other is the browser's.
   */
  onLinkClick: (event: MouseEvent) => void;
}

/**
 * The quick view of the table around it (`<AsTableRoot>`): the key facts of the record that a cell
 * names. For a window of your own; `<AsQuickView>` is the one that comes with it. All parts of a
 * table share one, which shows one record at a time.
 */
export function useAsQuickView(): UseAsQuickViewReturn {
  const { content, open, close, retry, follow } = useQuickView();
  return { content, open, close, retry, onLinkClick: (event) => follow(event) };
}

/**
 * Makes a window of your own behave like ours. `element`: a template ref of a
 * `<dialog tabindex="-1" :key="content.id">`, on the page while there is a `content`.
 * It stands beside the name, or below 640 px comes from below over the page; it takes the focus and
 * gives it back; it closes by Escape, a press outside, Tab beyond its end, and with its row.
 */
export function useAsQuickViewWindow(
  element: MaybeRefOrGetter<HTMLDialogElement | null | undefined>,
): void {
  const view = useQuickView();
  watch(
    () => toValue(element),
    (el, _, onCleanup) => {
      if (el) onCleanup(runQuickViewWindow(el, view));
    },
    { flush: "post", immediate: true },
  );
}

/** What {@link useAsQuickViewName} gives. */
export interface UseAsQuickViewNameReturn {
  /**
   * Whether this value has a quick view: its column has one (`quickView` of the table), and this user
   * may read the record. Without one the name is plain text.
   */
  isOffered: ComputedRef<boolean>;
  /** With `name: "link"`, for an `<a>` with the name: the button stands beside it then. */
  linkProps: ComputedRef<
    | { href: string; onClick: (event: MouseEvent) => void; onDblclick: (event: Event) => void }
    | undefined
  >;
  /** For the button that opens and closes it. The row hears neither its click nor its double click. */
  buttonProps: ComputedRef<{
    type: "button";
    "aria-haspopup": "dialog";
    "aria-expanded": boolean;
    onClick: (event: MouseEvent) => void;
    onDblclick: (event: MouseEvent) => void;
    onPointerenter: (event: PointerEvent) => void;
    onPointerleave: (event: PointerEvent) => void;
  }>;
  /** For the text: marks a name that shows itself whole when it is cut off. */
  isQuiet: ComputedRef<boolean>;
}

const stop = (event: Event) => event.stopPropagation();

/**
 * The name in a cell of your own that opens the quick view of its table. The stock cells do it by
 * themselves.
 *
 * ```ts
 * const { isOffered, buttonProps } = useAsQuickViewName(() => props.row, () => props.column);
 * ```
 */
export function useAsQuickViewName(
  row: () => Record<string, unknown>,
  column: () => ColumnDef,
): UseAsQuickViewNameReturn {
  const name = createQuickViewName(useQuickView(), () => ({ row: row(), column: column() }));
  const state = computed(name.read);
  // WHY: all names on the page read again when one of them opens. As values of their own these two
  // stay the same for the others, so only the cells whose name opens or closes render again.
  const isOpen = computed(() => state.value?.isOpen ?? false);
  const href = computed(() => state.value?.href);
  const { click, dblclick, pointerenter, pointerleave } = name.handlers;
  watch([row, () => state.value === undefined], () => name.moved(), { flush: "post" });
  onScopeDispose(() => name.moved(true));
  return {
    isOffered: computed(() => state.value !== undefined),
    linkProps: computed(() => {
      if (href.value === undefined) return undefined;
      return { href: href.value, onClick: name.onLinkClick, onDblclick: stop };
    }),
    buttonProps: computed(() => ({
      type: "button",
      "aria-haspopup": "dialog",
      "aria-expanded": isOpen.value,
      onClick: click,
      onDblclick: dblclick,
      onPointerenter: pointerenter,
      onPointerleave: pointerleave,
    })),
    isQuiet: computed(() => state.value?.isQuiet ?? false),
  };
}
