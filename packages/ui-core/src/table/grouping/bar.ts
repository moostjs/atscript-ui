import type { ColumnDef, PeriodUnit } from "@atscript/ui";
import { totalKey, type ColumnReorderPosition, type GroupingTotal } from "@atscript/ui-table";
import { computed, shallowRef, type ComputedRef } from "../../reactivity";
import { createColumnDrag } from "../column-drag";
import type { ReactiveTableState } from "../types";
import { createLevelList, withTotals } from "./levels";
import { createGroupingTexts, type TotalInfo } from "./texts";

export interface PeriodChoice {
  value: PeriodUnit;
  label: string;
}

/** A level as a chip. */
export interface GroupingChip {
  /** Stays with the level when it is moved or gets another period: `soldAt`, `soldAt#2`. */
  key: string;
  field: string;
  label: string;
  period: PeriodUnit | undefined;
  /** "Month"; empty for a field without a period. */
  periodText: string;
  /** What its menu has: the periods to choose from (none without a period), and the ways to go. */
  periods: PeriodChoice[];
  canMoveUp: boolean;
  canMoveDown: boolean;
  /** One of these is there. */
  hasMenu: boolean;
  /** It is being dragged to another place. */
  dragging: boolean;
  /** Where the dragged chip goes when it is dropped here. */
  drop: ColumnReorderPosition | undefined;
}

/** For the element of a chip, whose key it has as `data-column-path`: the mouse drags it. */
export type ChipDrag = Pick<
  ReturnType<typeof createColumnDrag>,
  "onHeaderDragStart" | "onHeaderDragOver" | "onHeaderDrop" | "onHeaderDragEnd"
>;

/** An entry of the menu of totals. */
export interface TotalChoice extends TotalInfo {
  checked: boolean;
}

/** The bar above a table with totals: its levels and totals to change. Only `state.grouping` is written. */
export interface GroupingBar {
  chips: ComputedRef<GroupingChip[]>;
  setPeriod: (key: string, period: PeriodUnit) => void;
  /** One level up (`-1`) or down (`1`). */
  move: (key: string, step: -1 | 1) => void;
  /** Moves a chip before or after another one, by their keys. */
  reorder: (key: string, target: string, position: ColumnReorderPosition) => void;
  drag: ChipDrag;
  /** Gives the key of the chip that takes the focus; `null`: there is none left. */
  remove: (key: string) => string | null;
  /** The fields that can become the next level. */
  addable: ComputedRef<ColumnDef[]>;
  add: (field: string) => void;
  /** The chosen totals in their order, then the first total of each other field. */
  totals: ComputedRef<TotalChoice[]>;
  /** How many are chosen. */
  totalCount: ComputedRef<number>;
  toggleTotal: (key: string) => void;
  /** Tell it of the menu: while it is open, its entries stay where they are. */
  setTotalsOpen: (open: boolean) => void;
}

export function createGroupingBar(state: ReactiveTableState): GroupingBar {
  const texts = createGroupingTexts(state);
  const list = createLevelList(state, state.grouping);
  const { entries } = list;

  const drag = createColumnDrag({
    reorderable: () => true,
    resizable: () => false,
    columnMinWidth: () => 0,
    columnWidths: () => ({}),
    onReorder: list.reorder,
    onResize: () => {},
  });

  const levels = computed(() =>
    entries.value.map(({ id, field, period }, i) => {
      const periods = list
        .freePeriods(field, id)
        .map((value) => ({ value, label: texts.period(value) }));
      const canMoveUp = i > 0;
      const canMoveDown = i < entries.value.length - 1;
      return {
        key: id,
        field,
        label: texts.label(field),
        period,
        periodText: period ? texts.period(period) : "",
        periods,
        canMoveUp,
        canMoveDown,
        hasMenu: periods.length > 0 || canMoveUp || canMoveDown,
      };
    }),
  );
  const chips = computed(() => {
    const source = drag.dragSourcePath.value;
    const target = drag.dropTarget.value;
    return levels.value.map((level): GroupingChip => ({
      ...level,
      dragging: source === level.key,
      drop: target?.path === level.key ? target.position : undefined,
    }));
  });

  const choices = (): GroupingTotal[] => {
    const chosen = state.grouping.value?.totals ?? [];
    const fields = new Set(chosen.map((total) => total.field));
    const others = state.grouped.offered.value.defaults;
    return [...chosen, ...others.filter((total) => !fields.has(total.field))];
  };
  /** The entries of the open menu. */
  const shown = shallowRef<GroupingTotal[] | null>(null);
  const totals = computed(() => {
    const chosen = new Set(state.grouping.value?.totals.map(totalKey));
    return texts
      .totals(shown.value ?? choices())
      .map((info) => ({ ...info, checked: chosen.has(info.key) }));
  });

  return {
    chips,
    setPeriod: list.setPeriod,
    move(key, step) {
      const at = entries.value.findIndex(({ id }) => id === key);
      const target = entries.value[at + step];
      if (at >= 0 && target) list.reorder(key, target.id, step < 0 ? "before" : "after");
    },
    reorder: list.reorder,
    drag,
    remove(key) {
      const at = entries.value.findIndex(({ id }) => id === key);
      list.remove(key);
      const { value } = entries;
      return (value[at] ?? value[at - 1])?.id ?? null;
    },
    addable: computed(() => state.dimensions.value.filter(({ path }) => list.canAdd(path))),
    add: list.add,
    totals,
    totalCount: computed(() => state.grouping.value?.totals.length ?? 0),
    toggleTotal(key) {
      const grouping = state.grouping.value;
      const choice = totals.value.find((one) => one.key === key);
      if (!grouping || !choice) return;
      state.grouping.value = withTotals(
        grouping,
        choice.checked
          ? grouping.totals.filter((total) => totalKey(total) !== key)
          : [...grouping.totals, choice.total],
      );
    },
    setTotalsOpen(open) {
      shown.value = open ? choices() : null;
    },
  };
}
