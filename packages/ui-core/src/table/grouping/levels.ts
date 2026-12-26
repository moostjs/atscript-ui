import type { PeriodUnit } from "@atscript/ui";
import {
  defaultPeriod,
  reorderColumnNames,
  totalKey,
  type ColumnReorderPosition,
  type GroupingField,
  type GroupingTotal,
  type TableGrouping,
} from "@atscript/ui-table";
import { computed, type ComputedRef, type Ref } from "../../reactivity";
import type { ReactiveTableState } from "../types";
import { levelKey } from "./texts";

/** A level with a name it keeps while its place and its period change: `soldAt`, `soldAt#2`. */
export interface LevelEntry extends GroupingField {
  id: string;
}

/** The levels of a grouping to edit: `model` alone is written. */
export interface LevelList {
  entries: ComputedRef<LevelEntry[]>;
  /** The periods a level of `field` can have: those the others of this field do not use. */
  freePeriods: (field: string, id?: string) => PeriodUnit[];
  canAdd: (field: string) => boolean;
  add: (field: string) => void;
  remove: (id: string) => void;
  setPeriod: (id: string, period: PeriodUnit) => void;
  reorder: (id: string, target: string, position: ColumnReorderPosition) => void;
  /** Makes these the levels, `fieldOf` tells the field of a new one. */
  set: (ids: readonly string[], fieldOf: (id: string) => string | undefined) => void;
}

const nameOf = (by: readonly GroupingField[]): string => by.map(levelKey).join();

export function createLevelList(
  state: ReactiveTableState,
  model: Ref<TableGrouping | null>,
): LevelList {
  /** The names of what was written here; what others write is matched by its content. */
  let named: { by: string; ids: string[] } | undefined;
  /** The periods of levels taken out: chosen again, they have them again. */
  const last = new Map<string, PeriodUnit>();

  const entries = computed<LevelEntry[]>((before = []) => {
    const by = model.value?.by ?? [];
    let ids: (string | undefined)[] = [];
    if (named?.by === nameOf(by)) ids = named.ids;
    else {
      const left = [...before];
      const take = (fits: (entry: LevelEntry) => boolean) => {
        const at = left.findIndex(fits);
        return at < 0 ? undefined : left.splice(at, 1)[0]!.id;
      };
      ids = by.map((level) => take((entry) => levelKey(entry) === levelKey(level)));
      for (const [i, { field }] of by.entries()) {
        ids[i] ??= take((entry) => entry.field === field) ?? newId(field, ids);
      }
    }
    return by.map((level, i) => ({ ...level, id: ids[i]! }));
  });

  function newId(field: string, taken: readonly (string | undefined)[]): string {
    let id = field;
    for (let n = 2; taken.includes(id); n++) id = `${field}#${n}`;
    return id;
  }

  function write(next: readonly LevelEntry[]): void {
    if (!model.value) return;
    const by = next.map(({ field, period }) => (period ? { field, period } : { field }));
    named = { by: nameOf(by), ids: next.map(({ id }) => id) };
    for (const { id, period } of entries.value) if (period) last.set(id, period);
    model.value = { ...model.value, by };
  }

  const initialPeriod = (field: string): PeriodUnit | undefined => {
    const column = state.dimensions.value.find((c) => c.path === field);
    return column && defaultPeriod(column);
  };

  function freePeriods(field: string, id?: string, others = entries.value): PeriodUnit[] {
    if (!initialPeriod(field)) return [];
    const used = new Set(
      others.flatMap((e) => (e.field === field && e.id !== id ? [e.period] : [])),
    );
    return (state.tableDef.value?.totals?.periods ?? []).filter((period) => !used.has(period));
  }

  /** A new level next to `others`; `undefined` when each period of the field is taken. */
  function createEntry(field: string, id: string, others: LevelEntry[]): LevelEntry | undefined {
    const initial = initialPeriod(field);
    if (!initial) return others.some((e) => e.field === field) ? undefined : { id, field };
    const free = freePeriods(field, id, others);
    const period = [last.get(id), initial].find((p) => p && free.includes(p)) ?? free[0];
    return period && { id, field, period };
  }

  const canAdd = (field: string) =>
    initialPeriod(field)
      ? freePeriods(field).length > 0
      : !entries.value.some((entry) => entry.field === field);

  return {
    entries,
    freePeriods: (field, id) => freePeriods(field, id),
    canAdd,
    add(field) {
      const { value } = entries;
      const ids = value.map((entry) => entry.id);
      const entry = createEntry(field, newId(field, ids), value);
      if (entry) write([...value, entry]);
    },
    remove(id) {
      write(entries.value.filter((entry) => entry.id !== id));
    },
    setPeriod(id, period) {
      write(entries.value.map((entry) => (entry.id === id ? { ...entry, period } : entry)));
    },
    reorder(id, target, position) {
      const { value } = entries;
      const byId = new Map(value.map((entry) => [entry.id, entry]));
      const ids = reorderColumnNames([...byId.keys()], id, target, position);
      write(ids.map((one) => byId.get(one)!));
    },
    set(ids, fieldOf) {
      const kept = entries.value.filter((entry) => ids.includes(entry.id));
      const byId = new Map(kept.map((entry) => [entry.id, entry]));
      for (const id of ids) {
        const field = byId.has(id) ? undefined : fieldOf(id);
        const entry = field && createEntry(field, id, [...byId.values()]);
        if (entry) byId.set(id, entry);
      }
      write(ids.flatMap((id) => byId.get(id) ?? []));
    },
  };
}

/** `grouping` with other totals; without its sort, if that was by one of those that are gone. */
export function withTotals(grouping: TableGrouping, totals: GroupingTotal[]): TableGrouping {
  const { sort, ...rest } = grouping;
  const by = sort?.total && totalKey(sort.total);
  const isLeft = !by || totals.some((total) => totalKey(total) === by);
  return { ...rest, totals, ...(sort && isLeft && { sort }) };
}
