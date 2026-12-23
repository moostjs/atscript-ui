import type { DragEvent, KeyboardEvent } from "react";
import type { SortControl } from "@atscript/ui";
import { useTracked, useUnit } from "@atscript/react-form/reactivity";
import {
  createChipRow,
  createConfigDraft,
  createOrderableList,
  createSorterList,
  type ActionFormState,
  type ConfirmRequest,
} from "@atscript/ui-core/table";
import { computed, type Ref } from "@atscript/ui-core/reactivity";
import { tabOfKey, type ConfigTab } from "@atscript/ui-table";
import { useCoreState } from "./context";
import { asCoreEvent } from "./native-event";
import { setModels, useView } from "./plain";
import type { AsTableHandle } from "./table-handle";
import { useElement } from "./use-element";

export interface UseAsConfirmReturn {
  /** The question. It stays after the answer, until `release`: a dialog that fades out shows it. */
  request: ConfirmRequest | null;
  open: boolean;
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
    open: useTracked(() => state.confirmRequest.value !== null),
    accept: state.acceptPrompt,
    dismiss: state.dismissPrompt,
    release: state.releaseConfirm,
  };
}

export interface UseAsActionFormReturn {
  /** The form and what it is for, loaded. It stays after the answer, until `release`. */
  form: ActionFormState | null;
  open: boolean;
  submit: (input: unknown) => void;
  dismiss: () => void;
  /** The dialog is out of the page. */
  release: () => void;
}

/** The form an action asks for before it runs (`@InputForm`), for a dialog of your own. */
export function useAsActionForm(table?: AsTableHandle): UseAsActionFormReturn {
  const state = useCoreState("useAsActionForm", table);
  return {
    form: useTracked(state.actionForm),
    open: useTracked(() => state.actionFormRequest.value !== null),
    submit: state.acceptActionForm,
    dismiss: state.dismissActionForm,
    release: state.releaseActionForm,
  };
}

/** As many of `texts` as fit on one line: `rowRef` for the line, `measureRef` for a hidden copy. */
export function useAsChipRow(texts: readonly string[]) {
  const row = useElement();
  const measure = useElement();
  const chips = useUnit(
    (live) => createChipRow({ texts: () => live.texts, row: row.el, measure: measure.el }),
    { texts },
  );
  return { ...useView(chips), rowRef: row.ref, measureRef: measure.ref };
}

/** The tabs of the table's settings, in order. */
export const CONFIG_TABS: readonly ConfigTab[] = ["columns", "filters", "sorters"];

/**
 * The settings of the table being edited: columns, filter fields and sorters. A copy, taken when
 * the component is mounted, so render it while the dialog is open. `apply` writes it.
 */
export function useAsConfigDialog(table?: AsTableHandle) {
  const state = useCoreState("useAsConfigDialog", table);
  const draft = useView(useUnit(() => createConfigDraft(state), {}, [state]));
  const tab = useTracked(state.configTab);
  return {
    ...draft,
    tab,
    setTab: (configTab: ConfigTab) => setModels(state, { configTab }),
  };
}

/** Goes to the tab a key names, Ctrl or Cmd with its number; `false`: it names none. */
export function goToTab<T extends string>(
  event: KeyboardEvent,
  tabs: readonly T[],
  setTab: (tab: T) => void,
  isAvailable?: (tab: T) => boolean,
): boolean {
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
}

/** A list to choose from and to put in order: search, selection, moving by buttons and by drag. */
export function useAsOrderableList<T>(options: UseAsOrderableListOptions<T>) {
  const list = useUnit(
    (live: UseAsOrderableListOptions<T>) => ({
      ...createOrderableList<T>({
        items: () => live.items,
        valueOf: (item) => live.getValue(item),
        labelOf: (item) => live.getLabel(item),
        model: modelOf(live),
        disabled: () => live.disabled,
      }),
      disabled: computed(() => live.disabled ?? []),
    }),
    options,
  );
  return {
    ...useView(list, ["isDisabled"]),
    /** For the handle that is dragged. */
    onDragStart: (index: number, event: DragEvent) => list.onDragStart(index, asCoreEvent(event)),
    /** For every item, on `dragenter` and `dragover`. */
    onDragOver: (index: number, event: DragEvent) => list.onDragOver(index, asCoreEvent(event)),
  };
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
  const list = useUnit((live: UseAsSorterListOptions) => {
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
  }, options);
  return {
    sorters: useTracked(list.sorters),
    setFields: list.setSelected,
    setDirection: list.setDirection,
  };
}
