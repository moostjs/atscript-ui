import { useMemo, useState } from "react";
import type { ColumnDef } from "@atscript/ui";
import { useSame } from "@atscript/react-form/internal";
import { useAsLocale } from "@atscript/react-form/locale";
import { useAsUnitTexts, useTracked, useUnit } from "@atscript/react-form/reactivity";
import {
  createConditionKeys,
  createDragScroll,
  createFilterBar,
  createFilterDialog,
  createFilterField,
  createFilterFold,
  createFilterInput,
  createFilterSummary,
  type FilterChip,
  type FilterDialogChip,
  type FilterDialogTab,
  type FilterPasteResult,
  type FilterSummaryItem,
} from "@atscript/ui-core/table";
import {
  formatColumnValue,
  formatFilterExpr,
  temporalInputValue,
  temporalKind,
  type ColumnFilterType,
  type FilterCondition,
  type TemporalShortcut,
} from "@atscript/ui-table";
import { computed } from "@atscript/ui-core/reactivity";
import type { FilterExpr } from "@uniqu/core";
import { useCoreState } from "./context";
import { useView } from "./plain";
import { useTableEnv } from "./table-env";
import type { AsRow, AsTableHandle } from "./table-types";
import { useElement } from "./use-element";
import { useConditionFormat, type UseTableFilterReturn } from "./use-table-tools";

export interface UseAsFilterBarOptions {
  /** The fields to show. Default: the table's `filterFields`. */
  fields?: string[] | undefined;
  /** Fields shown in the bar itself; default all. */
  maxVisible?: number | undefined;
  /** Shows a field that filters the table and is none of them too, for as long as it does. */
  withActive?: boolean | undefined;
}

export interface UseAsFilterBarReturn {
  visible: ColumnDef[];
  /** The fields past `maxVisible`. */
  overflow: ColumnDef[];
  /** How many of those filter the table. */
  activeOverflowCount: number;
  /** Conditions no field can hold, such as those of a link. */
  residualFilters: FilterExpr[];
}

/** The fields of a filter bar. */
export function useAsFilterBar(
  options: UseAsFilterBarOptions = {},
  table?: AsTableHandle,
): UseAsFilterBarReturn {
  const state = useCoreState("useAsFilterBar", table);
  const { fields, maxVisible, withActive = false } = options;
  const bar = useMemo(
    () =>
      createFilterBar(state, {
        fields: () => fields,
        maxVisible: () => maxVisible,
        withActive: () => withActive,
      }),
    [state, fields, maxVisible, withActive],
  );
  return {
    visible: useTracked(bar.visible),
    overflow: useTracked(bar.overflow),
    activeOverflowCount: useTracked(bar.activeOverflowCount),
    residualFilters: useTracked(state.residualFilters),
  };
}

export interface UseFilterSummaryReturn {
  /** One for each field, in the order they were set; custom filters last. */
  items: FilterSummaryItem[];
  count: number;
  /** `2 filters`, or `No filters`; empty until the fields are known. */
  text: string;
  /** All in one line, for a screen reader: `2 filters: Country DE; Sold at this year`. */
  label: string;
}

/**
 * What filters the table, in words: what the line of `<AsFilters fold>` says, for markup of your own.
 * Each filter has a `clear()`. The search text and `forceFilters` are not in it.
 */
export function useFilterSummary(table?: AsTableHandle): UseFilterSummaryReturn {
  const state = useCoreState("useFilterSummary", table);
  const summary = useMemo(() => createFilterSummary(state), [state]);
  return {
    items: useTracked(summary.items),
    count: useTracked(summary.count),
    text: useTracked(summary.text),
    label: useTracked(summary.label),
  };
}

export interface UseAsFilterFoldOptions {
  /** Given: the page decides, and `toggle` only calls `onChange`. */
  folded?: boolean | undefined;
  onChange?: ((folded: boolean) => void) | undefined;
}

export interface UseAsFilterFoldReturn {
  /** `"auto"` until the page runs in the browser: the styles decide by the width. */
  fold: "folded" | "open" | "auto";
  toggle: () => void;
  /** For the button, which gets the focus of a field that is folded away. */
  buttonRef: (element: HTMLElement | null) => void;
  /** For the element around the fields. Hide it and keep it, so that a typed text stays. */
  fieldsRef: (element: HTMLElement | null) => void;
}

/** Whether a filter bar is folded to one line, as in `<AsFilters fold>`: it starts folded below 640 px. */
export function useAsFilterFold(options: UseAsFilterFoldOptions = {}): UseAsFilterFoldReturn {
  const button = useElement();
  const fields = useElement();
  const unit = useUnit(
    (live: UseAsFilterFoldOptions) =>
      createFilterFold({
        folded: () => live.folded,
        onChange: (folded) => live.onChange?.(folded),
        button: button.el,
        fields: fields.el,
      }),
    options,
  );
  return {
    fold: useTracked(unit.fold),
    toggle: unit.toggle,
    buttonRef: button.ref,
    fieldsRef: fields.ref,
  };
}

export interface UseAsResidualFilterReturn {
  text: string;
  /** Takes the condition away. */
  remove: () => void;
}

/** A condition no field can hold, in words. */
export function useAsResidualFilter(
  expr: FilterExpr,
  index: number,
  table?: AsTableHandle,
): UseAsResidualFilterReturn {
  const state = useCoreState("useAsResidualFilter", table);
  const { t } = useAsLocale();
  const { labelOf, formatValue } = useConditionFormat({}, table);
  // Followed: the text of a code may arrive later.
  const text = useTracked(() => formatFilterExpr(expr, labelOf, formatValue, t));
  return {
    text,
    remove: () => state.removeResidualFilter(index),
  };
}

type KeyModifiers = Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "shiftKey" | "altKey">;

export interface UseAsFilterFieldReturn {
  /** The conditions, as chips. */
  chips: FilterChip[];
  removeChip: (chip: FilterChip) => void;
  /** Backspace in the empty input: takes the last chip, or `all` of them. */
  removeLast: (all?: boolean) => void;
  clear: () => void;
  /** Opens the filter dialog for the column. */
  openDialog: () => void;

  /** The typed text. */
  search: string;
  setSearch: (text: string) => void;
  /**
   * Adds the typed text as a condition (`!=Active`, `<empty>`, `>5`), or each value of a list that
   * is no condition (`1, 2, 3` in a number column); `false`: it is neither.
   */
  commitTyped: () => boolean;
  /**
   * Adds each value of a pasted text (cells of a spreadsheet, a list) as an "equals", in place of
   * the text in the input; what does not fit is left there. `false`: it is one value, for the
   * browser to paste. For the input:
   * `onPaste={(e) => paste(e.clipboardData.getData("text")) && e.preventDefault()}`.
   */
  paste: (text: string) => boolean;
  /** What the last paste did, until the filter or the text is changed. */
  pasteResult: FilterPasteResult | undefined;
  /** Takes the pasted values away again; `false`: there are none. */
  undoPaste: () => boolean;
  /** Filters by the pasted text as one value; `false`: it cannot be one. */
  pasteAsOne: () => boolean;
  /** For the `onKeyDown` of the input: Ctrl+Z right after a paste undoes it. `true`: it was that. */
  onPasteKey: (event: Pick<KeyboardEvent, "key" | "preventDefault"> & KeyModifiers) => boolean;
  /** Why a link to the page lacks this filter: it is too long. */
  linkNote: string | undefined;
  /**
   * What to do before the column takes a value: amounts stored in the smallest unit of a currency
   * per row (`@db.amount.minor.ref`) need rows in one currency. For the placeholder of the input.
   */
  hint: string | undefined;
  /** The column takes no condition now, as `hint` says. */
  locked: boolean;

  /** There is a dropdown with the values of the column. */
  hasPicker: boolean;
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  /** Opens it, and asks for the values the first time. */
  openPicker: () => void;
  /** The columns of its rows. */
  columns: ColumnDef[];
  /** The rows of the dropdown that match the typed text. */
  shown: AsRow[];
  /** The value a row stands for. */
  rowValueFn: (row: AsRow) => unknown;
  /** The picked values. */
  selected: unknown[];
  isPicked: (row: AsRow) => boolean;
  /** Picks the row's value, or takes it out. */
  toggle: (row: AsRow) => void;
  /** The typed text is searched for by the server, not in the loaded rows. */
  serverSearch: boolean;
  /** Whether `shown` are not those of the typed text yet: it waits to be searched for, or is. */
  pending: boolean;
  /** It is open, and nothing matches. */
  noMatches: boolean;
  loadingMetadata: boolean;
  querying: boolean;
  queryError: Error | null;
  /** Values there are, as far as is known. */
  count: number;
  /** The same in words: `100+` when there are more. */
  countLabel: string;
  /** "See All (1,082)": for a button to all of them. */
  seeAllText: string;
  set: (values: { search?: string | undefined; selected?: unknown[] | undefined }) => void;
}

/**
 * The inline filter of one column: its chips, the text being typed, and the dropdown with the
 * column's values when it has them (`hasPicker`).
 */
export function useAsFilterField(given: ColumnDef, table?: AsTableHandle): UseAsFilterFieldReturn {
  const column = useSame(given);
  const state = useCoreState("useAsFilterField", table);
  const env = useTableEnv();
  // Its values are asked for again in another language, and from another source when the user may
  // not read the first.
  const { locale } = useAsLocale();
  const mode = useTracked(() => state.valuePickers.mode(column));
  const field = useUnit(
    (live) => {
      const own = createFilterField(() => live.column, state, env);
      return { ...own, shown: computed(() => own.matching(own.rows.value)) };
    },
    { column },
    [state, env, locale, mode, column.path],
  );
  const { open, ...view } = useView(field);
  const { selected, rowValueFn } = view;
  return {
    ...view,
    isOpen: open,
    setOpen: (next: boolean) => view.set({ open: next }),
    isPicked: (row: AsRow) => selected.includes(rowValueFn(row)),
    toggle: (row: AsRow) => {
      const value = rowValueFn(row);
      view.set({
        selected: selected.includes(value)
          ? selected.filter((one) => one !== value)
          : [...selected, value],
      });
    },
  };
}

export interface UseAsDragScrollReturn {
  /** For the row of chips. */
  ref: (element: HTMLElement | null) => void;
  scrollToEnd: () => void;
}

/** Lets a row of chips be dragged sideways. */
export function useAsDragScroll(): UseAsDragScrollReturn {
  const { ref, el } = useElement();
  useUnit(() => createDragScroll(el));
  const [scrollToEnd] = useState(() => () => {
    if (el.value) el.value.scrollLeft = el.value.scrollWidth;
  });
  return { ref, scrollToEnd };
}

/** Keys for the conditions of a filter: one keeps its input when another is removed. */
export interface AsConditionKeys {
  keyOf: (index: number) => number;
  /** Removes a condition. */
  remove: (index: number) => void;
  applyShortcut: (shortcut: TemporalShortcut) => void;
}

export interface UseAsFilterDialogReturn {
  /** The column the dialog is open for. */
  column: ColumnDef | null;
  filter: UseTableFilterReturn;
  /** For the list of the conditions. */
  keys: AsConditionKeys;
  /** There are values to pick from. */
  hasPicker: boolean;
  activeTab: FilterDialogTab;
  /** The copy in words. */
  chips: FilterDialogChip[];
  /** The first ones of them, and how many are left out. */
  visibleChips: FilterDialogChip[];
  hiddenChipCount: number;
  /** Shows 100 more. */
  showMoreChips: () => void;
  /** Writes the copy and closes the dialog. */
  apply: () => void;
  cancel: () => void;
  set: (values: { activeTab?: FilterDialogTab | undefined }) => void;
}

/**
 * The filter of one column being edited in a dialog: a copy of the applied one, taken when the
 * component is mounted. `apply` writes it and closes the dialog.
 */
export function useAsFilterDialog(table?: AsTableHandle): UseAsFilterDialogReturn {
  const state = useCoreState("useAsFilterDialog", table);
  const dialog = useUnit(() => createFilterDialog(state), {}, [state]);
  const { filter, ...view } = useView(dialog);
  const [keys] = useState(() => createConditionKeys(filter));
  return {
    ...view,
    column: useTracked(state.filterDialogColumn),
    filter: useView(filter),
    keys,
  };
}

export interface UseAsFilterInputOptions {
  column: ColumnDef;
  condition: FilterCondition;
  filterType: ColumnFilterType;
  onChange: (condition: FilterCondition) => void;
}

export interface UseAsFilterInputReturn {
  /** `false`: the condition takes no value (`is empty`). */
  needsInput: boolean;
  /** Two values: from and to. */
  isBetween: boolean;
  /** What the two boxes show: a number half typed is no value yet, but stays in its box. */
  texts: readonly [string, string];
  /** Text typed into a box. */
  type: (index: number, text: string) => void;
  /** `type` and `step` of a text or number box. */
  inputAttrs: { type: string; step?: string };

  /** The value is a date. */
  isTemporal: boolean;
  temporalInputType: "date" | "datetime-local";
  /** A date picked for a box. */
  setValue: (index: number, value: string | number | boolean) => void;
  /** The time of day is part of the value. */
  timeOn: boolean;
  /** Pads the values to midnight, or cuts them back to their day. */
  toggleTime: () => void;

  /** For a column of yes and no: the choices, and what picks one. */
  boolOptions: { key: string; label: string }[];
  selectBool: (key: string) => void;
}

/** The value of one condition: one or two boxes, a choice of yes and no, or dates. */
export function useAsFilterInput(options: UseAsFilterInputOptions): UseAsFilterInputReturn {
  const { t } = useAsUnitTexts();
  const column = useSame(options.column);
  const condition = useSame(options.condition);
  const input = useUnit(
    (live: UseAsFilterInputOptions) => {
      const own = createFilterInput({
        column: () => live.column,
        condition: () => live.condition,
        filterType: () => live.filterType,
        onChange: (next) => live.onChange(next),
        t,
      });
      return {
        ...own,
        texts: computed(() => [own.boxText(0), own.boxText(1)] as const),
        start: () => () => {},
      };
    },
    { ...options, column, condition },
  );
  return useView(input);
}

export interface UseAsTemporalValueReturn {
  text: string;
  /** A date input can show it; else it is worded: `label`. */
  editable: boolean;
  label: string;
  /** The day or the minute it stands for now, to go on from. */
  resolve: () => string;
}

/** One date of a condition, which may be a relative one (`today-6`). */
export function useAsTemporalValue(
  column: ColumnDef,
  value: string | number | boolean | undefined,
  inputType: "date" | "datetime-local",
  table?: AsTableHandle,
): UseAsTemporalValueReturn {
  const state = useCoreState("useAsTemporalValue", table);
  const textOptions = useTracked(state.textOptions);
  const text = value === undefined ? "" : String(value);
  const kind = typeof value === "string" ? temporalKind(value) : undefined;
  const withTime = inputType === "datetime-local";
  return {
    text,
    editable: text === "" || kind === "day" || (kind === "minute" && withTime),
    label: formatColumnValue(column, value, textOptions) ?? text,
    resolve() {
      if (typeof value !== "string" && typeof value !== "number") return "";
      const timeZone = state.timeZone.value;
      return temporalInputValue(value, withTime ? "minute" : "day", { timeZone }) ?? "";
    },
  };
}
