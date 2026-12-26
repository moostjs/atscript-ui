import type { PeriodUnit } from "@atscript/ui";
import {
  defaultPeriod,
  levelKey,
  type GroupingField,
  type TableGrouping,
} from "@atscript/ui-table";
import { computed, type ComputedRef, type Ref } from "../../reactivity";
import type { ReactiveTableState } from "../types";
import {
  createEntries,
  type Entries,
  type EntriesOptions,
  type GroupingList,
  type GroupingListRow,
} from "./entries";
import type { GroupingTexts } from "./texts";

export interface PeriodChoice {
  value: PeriodUnit;
  label: string;
}

/** A level of the groups. */
export interface LevelRow extends GroupingListRow {
  period: PeriodUnit | undefined;
  /** "Month"; empty for a field without a period. */
  periodText: string;
  /** The periods to choose from: its own, and those no other level of this field has. */
  periods: PeriodChoice[];
}

/** What the table is grouped by, from the top. */
export interface LevelList extends GroupingList<LevelRow> {
  setPeriod: (id: string, period: PeriodUnit) => void;
}

export function createLevelList(
  state: ReactiveTableState,
  model: Ref<TableGrouping | null>,
  texts: GroupingTexts,
  last: EntriesOptions<GroupingField>["last"],
): LevelList & Pick<Entries<GroupingField>, "lastChange"> {
  const initialPeriod = (field: string): PeriodUnit | undefined => {
    const column = state.dimensions.value.find((c) => c.path === field);
    return column && defaultPeriod(column);
  };

  function freePeriods(field: string, others: readonly GroupingField[]): PeriodUnit[] {
    if (!initialPeriod(field)) return [];
    const used = new Set(others.map((level) => level.field === field && level.period));
    return (state.tableDef.value?.totals?.periods ?? []).filter((period) => !used.has(period));
  }

  const {
    entries,
    places,
    insert: _,
    change,
    ...list
  } = createEntries<GroupingField>({
    read: () => model.value?.by ?? [],
    write(by) {
      if (model.value) model.value = { ...model.value, by };
    },
    keyOf: levelKey,
    fields: () =>
      state.dimensions.value.map((column) => ({
        field: column.path,
        label: texts.label(column.path),
        column,
      })),
    create(field, others) {
      const initial = initialPeriod(field);
      if (!initial) return others.some((level) => level.field === field) ? undefined : { field };
      const free = freePeriods(field, others);
      const period = free.includes(initial) ? initial : free[0];
      return period && { field, period };
    },
    isGrouped: false,
    textOf(id) {
      const row = rows.value.find((one) => one.id === id);
      return row && levelText(row);
    },
    last,
  });
  const besides = (id: string) => entries.value.filter((level) => level.id !== id);

  const rows: ComputedRef<LevelRow[]> = computed(() =>
    places.value.map((place, i) => {
      const { id, field, period } = entries.value[i]!;
      const periods = freePeriods(field, besides(id));
      return {
        ...place,
        label: texts.label(field),
        period,
        periodText: period ? texts.period(period) : "",
        periods: periods.map((value) => ({ value, label: texts.period(value) })),
      };
    }),
  );

  return {
    ...list,
    rows,
    setPeriod(id, period) {
      const field = entries.value.find((level) => level.id === id)?.field;
      if (field && freePeriods(field, besides(id)).includes(period)) change(id, { field, period });
    },
  };
}

/** "Sold at Month" */
export const levelText = ({ label, periodText }: LevelRow): string =>
  periodText ? `${label} ${periodText}` : label;
