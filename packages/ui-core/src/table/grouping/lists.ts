import type { ColumnDef, PeriodUnit } from "@atscript/ui";
import { totalKey, type TableGrouping } from "@atscript/ui-table";
import { computed, type ComputedRef, type Ref } from "../../reactivity";
import type { ReactiveTableState } from "../types";
import type { PeriodChoice } from "./bar";
import { createLevelList, withTotals } from "./levels";
import { createGroupingTexts, type TotalInfo } from "./texts";

/** An entry of the list "Group by". */
export interface LevelItem {
  /** `soldAt`; `soldAt#2` for a field that is there with two periods. */
  value: string;
  field: string;
  label: string;
  column: ColumnDef;
}

/** An entry of the list "Totals": a function over a field. */
export interface TotalItem extends TotalInfo {
  value: string;
}

/**
 * The two lists of the settings tab "Groups", over a copy of the grouping (`ConfigDraft.grouping`).
 * Each is for `createOrderableList`: its items, and the values chosen, in order, to read and write.
 * That of the totals takes `keepOrder`: the first total of each field stands before its others.
 */
export interface GroupingLists {
  levels: ComputedRef<LevelItem[]>;
  selectedLevels: Ref<string[]>;
  /** The number of a chosen level, from 1; `null`: not chosen. */
  levelOf: (value: string) => number | null;
  /** The periods to choose from; empty for a level without one and for one that is not chosen. */
  periodsOf: (value: string) => PeriodChoice[];
  periodOf: (value: string) => PeriodUnit | undefined;
  setPeriod: (value: string, period: PeriodUnit) => void;
  totals: ComputedRef<TotalItem[]>;
  selectedTotals: Ref<string[]>;
}

export function createGroupingLists(
  state: ReactiveTableState,
  model: Ref<TableGrouping | null>,
): GroupingLists {
  const texts = createGroupingTexts(state);
  const list = createLevelList(state, model);
  const { entries } = list;
  const entryOf = (value: string) => entries.value.find(({ id }) => id === value);

  // The same array while its items are the same: the list builds itself anew for another one. An
  // item of a second period stays when it is not chosen any more.
  const levels = computed<LevelItem[]>((before) => {
    const fields = new Map(state.dimensions.value.map(({ path }) => [path, path]));
    for (const { value, field } of before ?? []) if (fields.has(field)) fields.set(value, field);
    for (const { id, field } of entries.value) if (fields.has(field)) fields.set(id, field);
    const columns = new Map(state.dimensions.value.map((column) => [column.path, column]));
    const next = [...fields].map(([value, field]) => ({
      value,
      field,
      label: texts.label(field),
      column: columns.get(field)!,
    }));
    const isSame =
      before?.length === next.length &&
      next.every(
        ({ value, column }, i) => before[i]!.value === value && before[i]!.column === column,
      );
    return isSame ? before! : next;
  });

  const totals = computed(() =>
    texts.totals(state.grouped.offered.value.all).map((info) => ({ ...info, value: info.key })),
  );

  return {
    levels,
    selectedLevels: computed({
      get: () => entries.value.map(({ id }) => id),
      set: (ids) => list.set(ids, (id) => levels.value.find((l) => l.value === id)?.field),
    }),
    levelOf(value) {
      const at = entries.value.findIndex(({ id }) => id === value);
      return at < 0 ? null : at + 1;
    },
    periodsOf(value) {
      const entry = entryOf(value);
      if (!entry) return [];
      return list
        .freePeriods(entry.field, value)
        .map((unit) => ({ value: unit, label: texts.period(unit) }));
    },
    periodOf: (value) => entryOf(value)?.period,
    setPeriod: list.setPeriod,
    totals,
    selectedTotals: computed({
      get: () => model.value?.totals.map(totalKey) ?? [],
      set(keys) {
        if (!model.value) return;
        const byKey = new Map(totals.value.map(({ key, total }) => [key, total]));
        model.value = withTotals(
          model.value,
          keys.flatMap((key) => byKey.get(key) ?? []),
        );
      },
    }),
  };
}
