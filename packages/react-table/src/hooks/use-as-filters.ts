import { useMemo, useState } from "react";
import type { ColumnDef } from "@atscript/ui";
import { useAsLocale } from "@atscript/react-form/locale";
import { useAsUnitTexts, useTracked, useUnit } from "@atscript/react-form/reactivity";
import {
  createConditionKeys,
  createDragScroll,
  createFilterBar,
  createFilterDialog,
  createFilterField,
  createFilterInput,
} from "@atscript/ui-core/table";
import {
  formatColumnValue,
  formatFilterExpr,
  temporalInputValue,
  temporalKind,
  type ColumnFilterType,
  type FilterCondition,
} from "@atscript/ui-table";
import { computed } from "@atscript/ui-core/reactivity";
import type { FilterExpr } from "@uniqu/core";
import { useCoreState } from "./context";
import { useView } from "./plain";
import { useTableEnv } from "./table-env";
import type { AsRow, AsTableHandle } from "./table-handle";
import { useElement } from "./use-element";
import { useConditionFormat, type TableFilterDraft } from "./use-table-tools";

export interface UseAsFilterBarOptions {
  /** The fields to show. Default: the table's `filterFields`. */
  fields?: string[] | undefined;
  /** Fields shown in the bar itself; default all. */
  maxVisible?: number | undefined;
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
  const { fields, maxVisible } = options;
  const bar = useMemo(
    () => createFilterBar(state, { fields: () => fields, maxVisible: () => maxVisible }),
    [state, fields, maxVisible],
  );
  return {
    visible: useTracked(bar.visible),
    overflow: useTracked(bar.overflow),
    activeOverflowCount: useTracked(bar.activeOverflowCount),
    residualFilters: useTracked(state.residualFilters),
  };
}

/** A condition no field can hold, in words. */
export function useAsResidualFilter(expr: FilterExpr, index: number, table?: AsTableHandle) {
  const state = useCoreState("useAsResidualFilter", table);
  const { t } = useAsLocale();
  const format = useConditionFormat({}, table);
  return {
    text: formatFilterExpr(
      expr,
      (path) => format.labelOf(path),
      (column, value) => format.formatValue(column, value),
      t,
    ),
    remove: () => state.removeResidualFilter(index),
  };
}

/**
 * The inline filter of one column: its chips, the text being typed, and the dropdown with the
 * column's values when it has them (`hasPicker`).
 */
export function useAsFilterField(column: ColumnDef, table?: AsTableHandle) {
  const state = useCoreState("useAsFilterField", table);
  const env = useTableEnv();
  // Its values are asked for again in another language, and from another source when the user may
  // not read the first.
  const { locale } = useAsLocale();
  const mode = useTracked(() => state.valuePickers.mode(column));
  const field = useUnit((live) => createFilterField(() => live.column, state, env), { column }, [
    state,
    env,
    locale,
    mode,
    column.path,
  ]);
  const view = useView(field, ["matching"]);
  const { selected, matching, rows, rowValueFn } = view;
  return {
    ...view,
    /** The rows of the dropdown that match the typed text. */
    shown: matching(rows),
    isPicked: (row: AsRow) => selected.includes(rowValueFn(row)),
    /** Picks the row's value, or takes it out. */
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

/** Lets a row of chips be dragged sideways. Returns the `ref` for it, and what scrolls to its end. */
export function useAsDragScroll() {
  const { ref, el } = useElement();
  useUnit(() => createDragScroll(el));
  const [scrollToEnd] = useState(() => () => {
    if (el.value) el.value.scrollLeft = el.value.scrollWidth;
  });
  return { ref, scrollToEnd };
}

/**
 * The filter of one column being edited in a dialog: a copy of the applied one, taken when the
 * component is mounted. `apply` writes it and closes the dialog.
 */
export function useAsFilterDialog(table?: AsTableHandle) {
  const state = useCoreState("useAsFilterDialog", table);
  const dialog = useUnit(() => createFilterDialog(state), {}, [state]);
  const { filter, ...view } = useView(dialog);
  const [keys] = useState(() => createConditionKeys(filter));
  return {
    ...view,
    column: useTracked(state.filterDialogColumn),
    filter: useView(filter),
    /** Keys for the conditions: one keeps its input when another is removed. */
    keys,
  };
}

export type AsConditionKeys = ReturnType<typeof createConditionKeys>;
export type { TableFilterDraft };

export interface UseAsFilterInputOptions {
  column: ColumnDef;
  condition: FilterCondition;
  filterType: ColumnFilterType;
  onChange: (condition: FilterCondition) => void;
}

/** The value of one condition: one or two boxes, a choice of yes and no, or dates. */
export function useAsFilterInput(options: UseAsFilterInputOptions) {
  const { t } = useAsUnitTexts();
  const input = useUnit((live: UseAsFilterInputOptions) => {
    const own = createFilterInput({
      column: () => live.column,
      condition: () => live.condition,
      filterType: () => live.filterType,
      onChange: (next) => live.onChange(next),
      t,
    });
    return {
      ...own,
      /** What the two boxes show: a number half typed is no value yet, but stays in its box. */
      texts: computed(() => [own.boxText(0), own.boxText(1)] as const),
      start: () => () => {},
    };
  }, options);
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
