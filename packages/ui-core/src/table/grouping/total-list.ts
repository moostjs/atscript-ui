import type { TotalFn } from "@atscript/ui";
import {
  totalKey,
  type GroupingSort,
  type GroupingTotal,
  type TableGrouping,
} from "@atscript/ui-table";
import { computed, type ComputedRef, type Ref } from "../../reactivity";
import { stepTowards } from "../direction";
import { followSwipe } from "../pointer-swipe";
import type { ReactiveTableState } from "../types";
import {
  createEntries,
  stepOfKey,
  type Entries,
  type EntriesOptions,
  type GroupingList,
  type GroupingListRow,
} from "./entries";
import { FN_ORDER, type GroupingTexts, type TotalInfo } from "./texts";

/** A function a total can have. */
export interface FnChoice {
  value: TotalFn;
  /** "Different values" */
  label: string;
  /** "Different", where all have one width. */
  word: string;
  /** The total has it. */
  checked: boolean;
  /** Another total of the field has it. */
  taken: boolean;
}

/** A total: one column of the table. */
export interface TotalRow extends GroupingListRow, TotalInfo {
  /** Its function, short; that of the number of rows too. */
  word: string;
  /** All functions of its field. */
  fns: FnChoice[];
  /** Where a step goes: past those that are taken, round and round. `undefined`: nowhere. */
  previous: FnChoice | undefined;
  next: FnChoice | undefined;
  /** The field can have one more column. */
  canAddAnother: boolean;
}

/** What is totalled: a row is a column of the table, so a field can be there several times. */
export interface TotalList extends GroupingList<TotalRow> {
  /** The words of all functions there are in this table. */
  words: ComputedRef<string[]>;
  /** Gives a total another function. The numbers are asked for at once. */
  setFn: (id: string, fn: TotalFn) => void;
  /** Goes to the next (`1`) or previous (`-1`) function. The numbers wait for the last step. */
  step: (id: string, by: -1 | 1) => void;
  /** One more column of the same field, with its next function. Gives its id. */
  addAnother: (id: string) => string | null;
  /** The totals a table starts with when the app names none. */
  addUsual: () => void;
  /** The `pointerdown` of the control with the function: a finger that swipes steps. */
  onStepperDown: (id: string, event: PointerEvent) => void;
  /** The `keydown` of the function: arrow left and right step. */
  onWordKeydown: (id: string, event: KeyboardEvent) => void;
}

/** `finished`: tells that the change just made is a decision, not one step of several. */
export function createTotalList(
  state: ReactiveTableState,
  model: Ref<TableGrouping | null>,
  texts: GroupingTexts,
  last: EntriesOptions<GroupingTotal>["last"],
  finished: () => void,
): TotalList & Pick<Entries<GroupingTotal>, "lastChange"> {
  const { offered } = state.grouped;

  /** The functions of each field, in the order of the fields. */
  const fnsByField = computed(() => {
    const fields = new Map<string, TotalFn[]>();
    for (const { field, fn } of offered.value.all) {
      fields.set(field, [...(fields.get(field) ?? []), fn]);
    }
    for (const fns of fields.values()) {
      fns.sort((a, b) => FN_ORDER.indexOf(a) - FN_ORDER.indexOf(b));
    }
    return fields;
  });
  const fnsOf = (field: string): readonly TotalFn[] => fnsByField.value.get(field) ?? [];

  /** The functions of a field that no total has. */
  function freeFns(field: string, totals: readonly GroupingTotal[]): TotalFn[] {
    const used = new Set(totals.map((total) => total.field === field && total.fn));
    return fnsOf(field).filter((fn) => !used.has(fn));
  }

  /** The free function next to that of `total`, round and round. */
  function besides(
    { field, fn }: GroupingTotal,
    by: -1 | 1,
    totals: readonly GroupingTotal[],
  ): TotalFn | undefined {
    const free = freeFns(field, totals);
    const ring = fnsOf(field).filter((one) => one === fn || free.includes(one));
    return ring.length > 1 ? ring.at((ring.indexOf(fn) + by) % ring.length) : undefined;
  }

  /** The sort that goes along with the total being changed. */
  let sortOfChange: GroupingSort | undefined;
  function write(totals: GroupingTotal[]): void {
    const { value } = model;
    if (!value) return;
    model.value = withTotals(sortOfChange ? { ...value, sort: sortOfChange } : value, totals);
  }

  const { entries, places, insert, change, ...list } = createEntries<GroupingTotal>({
    read: () => model.value?.totals ?? [],
    write,
    keyOf: totalKey,
    fields: () =>
      texts
        .totals([...fnsByField.value.keys()].map((field) => ({ fn: "sum", field })))
        .map(({ total: { field }, label, column }) => ({ field, label, column })),
    create(field, others) {
      const free = freeFns(field, others);
      const usual = offered.value.defaults.find((total) => total.field === field)?.fn;
      if (usual && free.includes(usual)) return { fn: usual, field };
      const mate = others.findLast((total) => total.field === field);
      const fn = (mate && besides(mate, 1, others)) ?? free[0];
      return fn && { fn, field };
    },
    isGrouped: true,
    textOf: (id) => rows.value.find((row) => row.id === id)?.text,
    last,
  });

  function setFn(total: (typeof entries.value)[number], fn: TotalFn): void {
    const { id, field } = total;
    const sort = model.value?.sort;
    const isSorted = sort?.total && totalKey(sort.total) === totalKey(total);
    sortOfChange = isSorted ? { ...sort, total: { fn, field } } : undefined;
    change(id, { fn, field });
    sortOfChange = undefined;
  }
  function withTotal<T>(id: string, act: (total: (typeof entries.value)[number]) => T) {
    const total = entries.value.find((entry) => entry.id === id);
    return total && act(total);
  }
  const step = (id: string, by: -1 | 1) =>
    void withTotal(id, (total) => {
      const fn = besides(total, by, entries.value);
      if (fn) setFn(total, fn);
    });

  const rows: ComputedRef<TotalRow[]> = computed(() => {
    const all = entries.value;
    const infos = texts.totals(all.map(({ fn, field }) => ({ fn, field })));
    return all.map((total, i) => {
      const free = freeFns(total.field, all);
      const fns = fnsOf(total.field).map((value) => ({
        value,
        label: texts.fn(value),
        word: texts.fn(value, true),
        checked: value === total.fn,
        taken: value !== total.fn && !free.includes(value),
      }));
      const choice = (by: -1 | 1) => {
        const fn = besides(total, by, all);
        return fns.find(({ value }) => value === fn);
      };
      return {
        ...places.value[i]!,
        ...infos[i]!,
        word: texts.fn(total.fn, true),
        fns,
        previous: choice(-1),
        next: choice(1),
        canAddAnother: free.length > 0,
      };
    });
  });

  return {
    ...list,
    rows,
    words: computed(() => {
      const used = new Set([...fnsByField.value.values()].flat());
      return FN_ORDER.filter((fn) => used.has(fn)).map((fn) => texts.fn(fn, true));
    }),
    setFn(id, fn) {
      withTotal(id, (total) => {
        // The one it has may be where the user has stepped to a moment ago.
        if (fn !== total.fn) {
          if (!freeFns(total.field, entries.value).includes(fn)) return;
          setFn(total, fn);
        }
        finished();
      });
    },
    step,
    addAnother(id) {
      const added = withTotal(id, (total) => {
        const fn = besides(total, 1, entries.value);
        return insert(fn && { fn, field: total.field });
      });
      return added ?? null;
    },
    addUsual: () => write(offered.value.defaults.map((total) => ({ ...total }))),
    onStepperDown(id, event) {
      withTotal(id, (total) => {
        if (besides(total, 1, entries.value)) followSwipe(event, (by) => step(id, by));
      });
    },
    onWordKeydown(id, event) {
      const word = event.currentTarget as Element;
      const by = stepOfKey(event, {
        ArrowLeft: stepTowards("left", word),
        ArrowRight: stepTowards("right", word),
      });
      if (by) step(id, by);
    },
  };
}

/** `grouping` with other totals; without its sort, if that was by one of those that are gone. */
function withTotals(grouping: TableGrouping, totals: GroupingTotal[]): TableGrouping {
  const { sort, ...rest } = grouping;
  const by = sort?.total && totalKey(sort.total);
  const isLeft = !by || totals.some((total) => totalKey(total) === by);
  return { ...rest, totals, ...(sort && isLeft && { sort }) };
}
