import { computed, ref, type ComputedRef, type Ref, type Unit } from "../reactivity";
import type { ColumnDef } from "@atscript/ui";
import { createWatcher } from "../units";
import { NARROW } from "./quick-view-window";
import type { ReactiveTableState } from "./types";

export interface FilterBarOptions {
  /** The fields to show. Default: `state.filterFields`. */
  fields: () => readonly string[] | undefined;
  /** Fields shown in the bar itself; default all. */
  maxVisible: () => number | undefined;
  /**
   * A field that filters the table and is none of them is shown too, for as long as it does: a line
   * that says "3 filters" must not open to two.
   */
  withActive?: () => boolean;
}

/** The filter inputs of a table: the ones in the bar, and the rest. */
export interface FilterBar {
  visible: ComputedRef<ColumnDef[]>;
  overflow: ComputedRef<ColumnDef[]>;
  /** How many of the rest filter the table: what narrows it must not be hidden. */
  activeOverflowCount: ComputedRef<number>;
}

export function createFilterBar(state: ReactiveTableState, opts: FilterBarOptions): FilterBar {
  const byPath = computed(
    () => new Map((state.tableDef.value?.columns ?? []).map((column) => [column.path, column])),
  );
  const columns = computed(() => {
    const paths = new Set(opts.fields() ?? state.filterFields.value);
    if (opts.withActive?.()) {
      for (const [path, conditions] of Object.entries(state.filters.value)) {
        if (conditions.length > 0) paths.add(path);
      }
    }
    const out: ColumnDef[] = [];
    for (const path of paths) {
      const column = byPath.value.get(path);
      if (column) out.push(column);
    }
    return out;
  });
  const limit = computed(() => Math.max(0, opts.maxVisible() ?? columns.value.length));
  const overflow = computed(() => columns.value.slice(limit.value));
  return {
    visible: computed(() => columns.value.slice(0, limit.value)),
    overflow,
    activeOverflowCount: computed(
      () => overflow.value.filter((c) => state.filters.value[c.path]?.length).length,
    ),
  };
}

export interface FilterFoldOptions {
  /** Given by the app: it decides, at every width. */
  folded: () => boolean | undefined;
  onChange: (folded: boolean) => void;
  /** The button, and the element around the fields. */
  button: Ref<HTMLElement | null>;
  fields: Ref<HTMLElement | null>;
}

/** Whether a filter bar is folded to one line. */
export interface FilterFold extends Unit {
  /**
   * `"auto"` before the page runs in the browser, as on a server: the styles show it folded below
   * 640 px and open above, so nothing jumps when it starts.
   */
  fold: ComputedRef<"folded" | "open" | "auto">;
  toggle: () => void;
}

export function createFilterFold(opts: FilterFoldOptions): FilterFold {
  const isNarrow = ref<boolean>();
  /** What the user chose, for a narrow screen and for a wide one: a phone may be turned. */
  const chosen = ref<{ narrow?: boolean; wide?: boolean }>({});
  const key = () => (isNarrow.value ? "narrow" : "wide");
  const isFolded = computed(
    () =>
      opts.folded() ??
      (isNarrow.value === undefined ? undefined : (chosen.value[key()] ?? isNarrow.value)),
  );
  // Before the fields are hidden: the focus would be lost with them.
  const focus = createWatcher(
    isFolded,
    (folded) => {
      if (folded && opts.fields.value?.contains(document.activeElement)) opts.button.value?.focus();
    },
    { flush: "sync" },
  );
  return {
    fold: computed(() =>
      isFolded.value === undefined ? "auto" : isFolded.value ? "folded" : "open",
    ),
    toggle() {
      const folded = !isFolded.value;
      if (opts.folded() === undefined) chosen.value = { ...chosen.value, [key()]: folded };
      opts.onChange(folded);
    },
    start() {
      const query = globalThis.matchMedia?.(NARROW);
      const measure = () => {
        isNarrow.value = query?.matches ?? false;
      };
      measure();
      query?.addEventListener("change", measure);
      const stop = focus.start();
      return () => {
        query?.removeEventListener("change", measure);
        stop();
      };
    },
  };
}
