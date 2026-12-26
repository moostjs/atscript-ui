import { measureRefs, totalKey, totalSortIssue, type TableGrouping } from "@atscript/ui-table";
import { computed, shallowRef, type ComputedRef, type Ref } from "../../reactivity";
import type { ReactiveTableState } from "../types";
import type { LastChange } from "./entries";
import { createLevelList, levelText, type LevelList } from "./levels";
import { requestShareOf } from "./request-share";
import { epochOf, roundOf } from "./rounds";
import { createGroupingTexts } from "./texts";
import { createTotalList, type TotalList, type TotalRow } from "./total-list";

/** What the groups can be sorted by. */
export interface SortChoice {
  /** `"group"`, or the id of a total. */
  value: string;
  label: string;
  /** Why it cannot be chosen now: "Filter by one currency first". */
  reason: string | undefined;
}

/** The order of the groups. */
export interface GroupingSortPart {
  /** `"group"`, or the id of a total. */
  by: ComputedRef<string>;
  direction: ComputedRef<"asc" | "desc">;
  choices: ComputedRef<SortChoice[]>;
  /** Without a direction the usual one: a group ascending, a total with the largest first. */
  set: (by: string, direction?: "asc" | "desc") => void;
}

/** What a table is grouped by, what it totals and how it is sorted, to change. */
export interface GroupingLists {
  levels: LevelList;
  totals: TotalList;
  sort: GroupingSortPart;
  /** "Category › Month"; empty without groups. */
  pathText: ComputedRef<string>;
  /** For a screen reader, what the last change has made: "Revenue Average, 2 of 5". */
  message: ComputedRef<string>;
}

const GROUP = "group";

/**
 * Over `model` alone: the grouping of the table (see {@link groupingListsOf}), or a copy of it such
 * as that of the settings (`ConfigDraft.grouping`).
 */
export function createGroupingLists(
  state: ReactiveTableState,
  model: Ref<TableGrouping | null>,
): GroupingLists {
  const texts = createGroupingTexts(state);
  const last = shallowRef<LastChange>();
  const { lastChange: levelChange, ...levels } = createLevelList(state, model, texts, last);
  const { lastChange: totalChange, ...totals } = createTotalList(state, model, texts, last, () => {
    if (model === state.grouping) state.grouped.settle();
  });

  /** As far as the numbers loaded so far tell: of several currencies there may be one alone. */
  function reasonOf({ total, column }: TotalRow): string | undefined {
    const def = state.tableDef.value;
    if (!def || !column) return undefined;
    const { grouped } = state;
    const scope = grouped.scope();
    const share = requestShareOf(state);
    const refs = measureRefs(column);
    const known = share.refs.get(roundOf(scope, epochOf(grouped, share)), refs);
    const parent = levels.rows.value
      .slice(0, -1)
      .map(({ field, period }) => ({ field, period, value: null }));
    const place = { scope, parent, settled: known?.length === 1 ? refs : undefined };
    return texts.sortIssue(totalSortIssue(def, total, place));
  }

  const sortedBy = computed(() => {
    const total = model.value?.sort?.total;
    const key = total && totalKey(total);
    return totals.rows.value.find((row) => row.key === key)?.id ?? GROUP;
  });

  return {
    levels,
    totals,
    sort: {
      by: sortedBy,
      direction: computed(() => model.value?.sort?.direction ?? "asc"),
      choices: computed(() => [
        { value: GROUP, label: texts.t("UI_GROUP_COLUMN"), reason: undefined },
        ...totals.rows.value.map((row) => ({
          value: row.id,
          label: row.text,
          reason: reasonOf(row),
        })),
      ]),
      set(by, direction) {
        const { value } = model;
        const total = totals.rows.value.find(({ id }) => id === by)?.total;
        if (!value || (!total && by !== GROUP)) return;
        const sort = { total, direction: direction ?? (total ? "desc" : "asc") };
        model.value = { ...value, sort };
      },
    },
    pathText: computed(() =>
      levels.rows.value.map(({ label, periodText }) => periodText || label).join(" › "),
    ),
    message: computed(() => {
      const change = levelChange.value ?? totalChange.value;
      if (change?.removed) return texts.t("UI_GROUP_REMOVED", { name: change.removed });
      const say = (name: string, n: number, count: number) =>
        texts.t("UI_GROUP_PLACE", { name, n, count });
      const level = levels.rows.value.find(({ id }) => id === levelChange.value?.id);
      if (level) return say(levelText(level), level.index, levels.rows.value.length);
      const total = totals.rows.value.find(({ id }) => id === totalChange.value?.id);
      return total ? say(total.text, total.index, totals.rows.value.length) : "";
    }),
  };
}

const live = new WeakMap<ReactiveTableState, GroupingLists>();

/** Those over the grouping of the table itself, one for the bar, its panels and the headers. */
export function groupingListsOf(state: ReactiveTableState): GroupingLists {
  let lists = live.get(state);
  if (!lists) live.set(state, (lists = createGroupingLists(state, state.grouping)));
  return lists;
}
