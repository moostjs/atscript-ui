import { computed, ref, type ComputedRef, type Ref, type Unit } from "../reactivity";
import { isFilled, type FilterCondition } from "@atscript/ui-table";
import { startUnits } from "../units";
import { createConditionFormat } from "./condition-format";
import { createSeedOnOpen } from "./seed-on-open";
import { createTableFilter, type TableFilterModel } from "./table-filter";
import type { ReactiveTableState } from "./types";

export type FilterDialogTab = "value-help" | "conditions";

export interface FilterDialogChip {
  key: string;
  label: string;
  remove: () => void;
}

/** Chips shown before "+N more". */
const CHIP_LIMIT = 10;

/**
 * The dialog that edits one column's filter (`state.filterDialogColumn`): a draft of it, which
 * `apply()` writes. Each opening starts on the values tab when the column has a picker.
 */
export interface FilterDialog extends Unit {
  filter: TableFilterModel;
  hasPicker: ComputedRef<boolean>;
  activeTab: Ref<FilterDialogTab>;
  /** The draft's conditions; an undone edit is not worth a lookup, so known texts only. */
  chips: ComputedRef<FilterDialogChip[]>;
  visibleChips: ComputedRef<FilterDialogChip[]>;
  hiddenChipCount: ComputedRef<number>;
  apply: () => void;
  cancel: () => void;
}

export function createFilterDialog(state: ReactiveTableState): FilterDialog {
  const column = state.filterDialogColumn;
  const format = createConditionFormat(state, { draft: true });
  const draft = createTableFilter(column, state);
  const { filter } = draft;
  const { picked, conditions } = filter;
  const hasPicker = computed(() => !!filter.pickerMode.value);
  const activeTab = ref<FilterDialogTab>("value-help");

  const chips = computed(() => {
    const out: FilterDialogChip[] = [];
    const add = (condition: FilterCondition, key: string, remove: () => void) => {
      if (!isFilled(condition)) return;
      const value = String(condition.value[0] ?? "");
      out.push({
        key: `${key}:${value}`,
        label: format.formatCondition(column.value, condition),
        remove,
      });
    };
    picked.value.forEach((condition, i) =>
      add(condition, `vh:${i}`, () => {
        picked.value = picked.value.filter((_, at) => at !== i);
      }),
    );
    conditions.value.forEach((condition, i) =>
      add(condition, `fc:${i}:${condition.type}`, () => filter.removeCondition(i)),
    );
    return out;
  });

  const units: Unit[] = [
    draft,
    createSeedOnOpen(
      () => column.value,
      () => {
        activeTab.value = hasPicker.value ? "value-help" : "conditions";
      },
    ),
  ];
  return {
    filter,
    hasPicker,
    activeTab,
    chips,
    visibleChips: computed(() => chips.value.slice(0, CHIP_LIMIT)),
    hiddenChipCount: computed(() => Math.max(0, chips.value.length - CHIP_LIMIT)),
    apply() {
      filter.apply();
      state.closeFilterDialog();
    },
    cancel: () => state.closeFilterDialog(),
    start: () => startUnits(units),
  };
}

/**
 * Keys for the rows of the conditions tab: an input keeps its own state (the time toggle) with its
 * condition when one above it is removed. Remove and replace the conditions through these.
 */
export function createConditionKeys(filter: TableFilterModel) {
  let next = 0;
  let keys: number[] = [];
  return {
    keyOf: (index: number): number => (keys[index] ??= next++),
    remove: (index: number): void => {
      keys.splice(index, 1);
      filter.removeCondition(index);
    },
    applyShortcut: (shortcut: Parameters<TableFilterModel["applyShortcut"]>[0]): void => {
      keys = [];
      filter.applyShortcut(shortcut);
    },
  };
}

/** The tab a cmd / ctrl + digit asks for, when it can be shown. */
export function tabOfKey<T extends string>(
  event: KeyboardEvent,
  tabs: readonly T[],
  isAvailable?: (tab: T) => boolean,
): T | undefined {
  if (!event.metaKey && !event.ctrlKey) return undefined;
  const tab = tabs[Number.parseInt(event.key, 10) - 1];
  return tab !== undefined && isAvailable?.(tab) !== false ? tab : undefined;
}
