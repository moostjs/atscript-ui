import { useCallback, useMemo, type DragEvent, type KeyboardEvent, type PointerEvent } from "react";
import type { ColumnDef, SortControl } from "@atscript/ui";
import { useSame } from "@atscript/react-form/internal";
import { useTracked, useUnit } from "@atscript/react-form/reactivity";
import {
  createChipRow,
  createConfigDraft,
  createOrderableList,
  createSorterList,
  type ActionFormState,
  type ConfigSummary,
  type ConfirmRequest,
  type OrderableItem,
} from "@atscript/ui-core/table";
import { computed, type Ref } from "@atscript/ui-core/reactivity";
import { tabOfKey, type ConfigTab, type TableGrouping } from "@atscript/ui-table";
import { forReact, isInside } from "../events";
import { useCore, useCoreState } from "./context";
import { setModels, useView } from "./plain";
import type { AsTableHandle } from "./table-types";
import { useElement } from "./use-element";

export interface UseAsConfirmReturn {
  /** The question. It stays after the answer, until `release`: a dialog that fades out shows it. */
  request: ConfirmRequest | null;
  isOpen: boolean;
  accept: () => void;
  dismiss: () => void;
  /** The dialog is out of the page. */
  release: () => void;
}

/** What the table asks before an action, for a dialog of your own. */
export function useAsConfirm(table?: AsTableHandle): UseAsConfirmReturn {
  const state = useCoreState("useAsConfirm", table);
  return {
    request: useTracked(state.confirmDisplay),
    isOpen: useTracked(() => state.confirmRequest.value !== null),
    accept: state.acceptPrompt,
    dismiss: state.dismissPrompt,
    release: state.releaseConfirm,
  };
}

export interface AsActionFormState extends Omit<ActionFormState, "data"> {
  /** What `<AsForm>` gets as its `formData`, with the defaults. */
  formData: ActionFormState["data"];
}

export interface UseAsActionFormReturn {
  /** The form and what it is for, loaded. It stays after the answer, until `release`. */
  form: AsActionFormState | null;
  isOpen: boolean;
  submit: (input: unknown) => void;
  dismiss: () => void;
  /** The dialog is out of the page. */
  release: () => void;
}

/** The form an action asks for before it runs (`@InputForm`), for a dialog of your own. */
export function useAsActionForm(table?: AsTableHandle): UseAsActionFormReturn {
  const state = useCoreState("useAsActionForm", table);
  const loaded = useTracked(state.actionForm);
  const form = useMemo(() => {
    if (!loaded) return null;
    const { data, ...rest } = loaded;
    return { ...rest, formData: data };
  }, [loaded]);
  return {
    form,
    isOpen: useTracked(() => state.actionFormRequest.value !== null),
    submit: state.acceptActionForm,
    dismiss: state.dismissActionForm,
    release: state.releaseActionForm,
  };
}

export interface UseAsChipRowReturn {
  /** For the line. */
  rowRef: (element: HTMLElement | null) => void;
  /** For a hidden copy of it with the texts of `measured`. */
  measureRef: (element: HTMLElement | null) => void;
  measured: readonly string[];
  /** The texts that fit, and how many do not. */
  visible: readonly string[];
  hiddenCount: number;
}

/** As many of `texts` as fit on one line. */
export function useAsChipRow(texts: readonly string[]): UseAsChipRowReturn {
  const row = useElement();
  const measure = useElement();
  const chips = useUnit(
    (live) => createChipRow({ texts: () => live.texts, row: row.el, measure: measure.el }),
    { texts: useSame(texts) },
  );
  return { ...useView(chips), rowRef: row.ref, measureRef: measure.ref };
}

/**
 * Tells the app that the code of a dialog did not load: `onError` of the table, with the kind
 * `"dialog"`; without it, the console. For one of your own that is loaded when it is needed first.
 */
export function useAsNotLoaded(table?: AsTableHandle): (error: Error) => void {
  const core = useCore("useAsNotLoaded", table);
  return useCallback((error) => core.reportError(error, "dialog"), [core]);
}

/** The tabs of the table's settings, in order, but for the one of a table with groups. */
export const CONFIG_TABS: readonly ConfigTab[] = ["columns", "filters", "sorters"];
const GROUPED_TABS: readonly ConfigTab[] = ["groups", ...CONFIG_TABS];

/** The tabs of the settings of this table, in order: with a `grouping` the first one is `"groups"`. */
export function useAsConfigTabs(table?: AsTableHandle): readonly ConfigTab[] {
  const state = useCoreState("useAsConfigTabs", table);
  return useTracked(() => (state.grouping.value ? GROUPED_TABS : CONFIG_TABS));
}

export interface UseAsConfigDialogReturn {
  tab: ConfigTab;
  setTab: (tab: ConfigTab) => void;
  /** The paths of the columns to show, in order. */
  columns: string[];
  /** The paths of the columns with an input in the filter bar. */
  filters: string[];
  sorters: SortControl[];
  /** The groups and totals; `null` for a table without them. For `useAsGroupingConfig`. */
  grouping: TableGrouping | null;
  /** Which of its two lists the tab "groups" shows; `summary` goes by it. */
  groupingPart: "by" | "totals";
  /** The columns a filter can be for. */
  filterableColumns: ColumnDef[];
  /** Paths of the app's own columns, which are sorted on the page and not by the server. */
  localPaths: ReadonlySet<string>;
  /** What the open tab says below its list. */
  summary: ConfigSummary;
  /** Writes the copy and closes the dialog. */
  apply: () => void;
  cancel: () => void;
  set: (values: {
    columns?: string[] | undefined;
    filters?: string[] | undefined;
    sorters?: SortControl[] | undefined;
    grouping?: TableGrouping | undefined;
    groupingPart?: "by" | "totals" | undefined;
  }) => void;
}

/**
 * The settings of the table being edited: columns, filter fields, sorters and groups. A copy, taken when
 * the component is mounted, so render it while the dialog is open. `apply` writes it.
 */
export function useAsConfigDialog(table?: AsTableHandle): UseAsConfigDialogReturn {
  const state = useCoreState("useAsConfigDialog", table);
  const draft = useView(useUnit(() => createConfigDraft(state), {}, [state]));
  const tab = useTracked(state.configTab);
  return {
    ...draft,
    tab,
    localPaths: useTracked(state.localColumnPaths),
    setTab: (configTab: ConfigTab) => setModels(state, { configTab }),
  };
}

/**
 * Goes to the tab a key names, Ctrl or Cmd with its number; `false`: it names none, or was pressed
 * in another dialog above this one.
 */
export function goToTab<T extends string>(
  event: KeyboardEvent,
  tabs: readonly T[],
  setTab: (tab: T) => void,
  isAvailable?: (tab: T) => boolean,
): boolean {
  if (!isInside(event)) return false;
  const tab = tabOfKey(event as unknown as globalThis.KeyboardEvent, tabs, isAvailable);
  if (tab === undefined) return false;
  event.preventDefault();
  setTab(tab);
  return true;
}

export interface UseAsOrderableListOptions<T> {
  items: readonly T[];
  getValue: (item: T) => string;
  getLabel: (item: T) => string;
  /** The selected values, in order. */
  value: string[];
  onChange: (value: string[]) => void;
  /** Values that can neither be moved by dragging nor deselected. */
  disabled?: readonly string[] | undefined;
  /** Those not selected stand as `items` has them. Default: by their labels. */
  keepOrder?: boolean | undefined;
}

export interface UseAsOrderableListReturn<T> {
  search: string;
  /** The items that match `search`. */
  shown: OrderableItem<T>[];
  /** The selected values, in order. */
  selected: string[];
  disabled: readonly string[];
  isDisabled: (value: string) => boolean;
  /** Selects the shown items, or takes them out. */
  selectAll: () => void;
  deselectAll: () => void;
  /** Tells the app what is `selected`: after `set({ selected })`. */
  commit: () => void;
  /** Moves an item to a place in the whole list. */
  moveTo: (index: number, target: number) => void;
  /** Moves an item past the next shown one: `-1` up, `1` down. */
  moveBy: (index: number, step: number) => void;
  /** Place of the item being dragged, and the one it would be dropped before; `-1`: none. */
  dragIndex: number;
  dropIndex: number;
  /**
   * `onPointerDown` of an item's grip: the mouse, a pen or a finger drags the item from there. The
   * items are the elements with the role `option`, in the order of `shown`, inside of the one with
   * the role `listbox`, which scrolls. The grip needs `touch-action: none`.
   */
  onGripDown: (index: number, event: PointerEvent) => void;
  /** The drag and drop of the browser, for the items themselves. A finger cannot use it. */
  onDragStart: (index: number, event: DragEvent) => void;
  onDragOver: (index: number, event: DragEvent) => void;
  onDrop: () => void;
  /** The end of a drag, also of one that was cancelled. */
  onDragEnd: () => void;
  set: (values: { search?: string | undefined; selected?: string[] | undefined }) => void;
}

/** A list to choose from and to put in order: search, selection, moving by buttons and by drag. */
export function useAsOrderableList<T>(
  options: UseAsOrderableListOptions<T>,
): UseAsOrderableListReturn<T> {
  const items = useSame(options.items);
  const value = useSame(options.value);
  const disabled = useSame(options.disabled);
  const list = useUnit(
    (live: UseAsOrderableListOptions<T>) => ({
      ...createOrderableList<T>({
        items: () => live.items,
        valueOf: (item) => live.getValue(item),
        labelOf: (item) => live.getLabel(item),
        model: modelOf(live),
        disabled: () => live.disabled,
        keepOrder: () => live.keepOrder,
      }),
      disabled: computed(() => live.disabled ?? []),
    }),
    { ...options, items, value, disabled },
  );
  return forReact(useView(list, ["isDisabled"]));
}

/** `value` and `onChange` of a component as a ref of the core. */
export const modelOf = <T>(live: { value: T; onChange: (value: T) => void }): Ref<T> =>
  computed({ get: () => live.value, set: (value) => live.onChange(value) });

export interface UseAsSorterListOptions {
  value: SortControl[];
  onChange: (sorters: SortControl[]) => void;
  /** The app's sorters, locked. */
  forceSorters?: SortControl[] | undefined;
}

/** A field of the list of {@link useAsSorterList}. */
export interface AsSorterEntry {
  field: string;
  direction: "asc" | "desc";
  /** Its place, from 1. */
  priority: number;
  /** The app's: the user cannot change it. */
  forced: boolean;
}

export interface UseAsSorterListReturn {
  /** The fields sorted by, the app's first. */
  sorters: AsSorterEntry[];
  setFields: (fields: string[]) => void;
  setDirection: (field: string, direction: "asc" | "desc") => void;
}

/** The sorters being edited: which fields, in which order and direction. */
export function useAsSorterList(options: UseAsSorterListOptions): UseAsSorterListReturn {
  const value = useSame(options.value);
  const forceSorters = useSame(options.forceSorters);
  const list = useUnit(
    (live: UseAsSorterListOptions) => {
      const own = createSorterList({ model: modelOf(live), forceSorters: () => live.forceSorters });
      const sorters = computed(() =>
        own.selected.value.map((field, index) => ({
          field,
          direction: own.directionOf(field),
          priority: index + 1,
          forced: own.isForced(field),
        })),
      );
      return { ...own, sorters, start: () => () => {} };
    },
    { ...options, value, forceSorters },
  );
  return {
    sorters: useTracked(list.sorters),
    setFields: list.setSelected,
    setDirection: list.setDirection,
  };
}
