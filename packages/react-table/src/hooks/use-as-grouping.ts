import { useEffect, useMemo, type ComponentPropsWithoutRef } from "react";
import type { PeriodUnit, TotalFn } from "@atscript/ui";
import { useSame } from "@atscript/react-form/internal";
import { useTracked, useUnit } from "@atscript/react-form/reactivity";
import {
  createGroupingLists,
  followFullNames,
  groupingListsOf,
  type AddableField,
  type GroupingList,
  type GroupingListRow,
  type GroupingLists,
  type LevelRow,
  type SortChoice,
  type TotalRow,
} from "@atscript/ui-core/table";
import { computed } from "@atscript/ui-core/reactivity";
import type { ColumnReorderPosition, TableGrouping } from "@atscript/ui-table";
import { asCoreEvent } from "../events";
import { useCoreState } from "./context";
import { useView } from "./plain";
import type { AsTableHandle } from "./table-types";
import { modelOf } from "./use-as-dialogs";

/** The levels or the totals of a table, to change. */
export interface AsGroupingList<Row extends GroupingListRow = GroupingListRow> {
  /** What is chosen, in its order. */
  rows: Row[];
  /** What can be added: fields without a row first. Those that match `search`. */
  addable: AddableField[];
  /** There is something to add, whatever `search` says. */
  canAdd: boolean;
  search: string;
  /** There are so many fields that a search helps. */
  hasSearch: boolean;
  /** Gives the id of the new row; `null`: nothing was added. */
  add: (field: string) => string | null;
  /** Gives the id of the row that takes the focus; `null`: there is none left. */
  remove: (id: string) => string | null;
  /** One place up (`-1`) or down (`1`). */
  move: (id: string, step: -1 | 1) => void;
  /** Moves a row before or after another one. */
  reorder: (id: string, target: string, position: ColumnReorderPosition) => void;
  /**
   * For the grip of a row: mouse, pen and finger drag the row from there, arrow up and down move it.
   * It needs `touch-action: none`, and the row around it the attribute `data-as-row` with its `id`.
   */
  getGripProps: (row: Row) => ComponentPropsWithoutRef<"button">;
  /** For a chip or a header as a whole: the mouse drags it. */
  getDragProps: (row: Row) => ComponentPropsWithoutRef<"li"> & ComponentPropsWithoutRef<"th">;
  set: (values: { search?: string | undefined }) => void;
}

/** What the table is grouped by, from the top. */
export interface AsLevelList extends AsGroupingList<LevelRow> {
  setPeriod: (id: string, period: PeriodUnit) => void;
}

/** What is totalled: a row is a column of the table, so a field can be there several times. */
export interface AsTotalList extends AsGroupingList<TotalRow> {
  /** The words of all functions there are in this table. */
  words: string[];
  /** Gives a total another function. The numbers are asked for at once. */
  setFn: (id: string, fn: TotalFn) => void;
  /** Goes to the next (`1`) or previous (`-1`) function. The numbers wait for the last step. */
  step: (id: string, by: -1 | 1) => void;
  /** One more column of the same field, with its next function. Gives its id. */
  addAnother: (id: string) => string | null;
  /** The totals a table starts with when the app names none. */
  addUsual: () => void;
  /** For the whole control with the function: a finger that swipes over it steps. It needs `touch-action: pan-y`. */
  getStepperProps: (row: TotalRow) => ComponentPropsWithoutRef<"span">;
  /** For the function itself, the button of a menu: arrow left and right step. */
  getWordProps: (row: TotalRow) => ComponentPropsWithoutRef<"button">;
}

/** The order of the groups. */
export interface AsGroupingSort {
  /** `"group"`, or the id of a total. */
  by: string;
  direction: "asc" | "desc";
  choices: SortChoice[];
  /** Without a direction the usual one: a group ascending, a total with the largest first. */
  set: (by: string, direction?: "asc" | "desc") => void;
}

/** The levels and totals of a table and the order of its groups, to change. */
export interface AsGroupingLists {
  levels: AsLevelList;
  totals: AsTotalList;
  sort: AsGroupingSort;
  /** "Category › Month"; empty without groups. */
  pathText: string;
  /** For an element with `role="status"`, what the last change has made: "Revenue Average, 2 of 5". */
  message: string;
}

function withRowProps<Row extends GroupingListRow, L extends GroupingList<Row>>(
  list: L & GroupingList<Row>,
) {
  const { onGripDown, onGripKeydown, onRowDown, ...rest } = list;
  const getGripProps: AsGroupingList<Row>["getGripProps"] = ({ id }) =>
    ({
      "data-as-grip": "",
      onPointerDown: (event) => onGripDown(asCoreEvent(event)),
      onKeyDown: (event) => onGripKeydown(id, asCoreEvent(event)),
    }) as ComponentPropsWithoutRef<"button">;
  const getDragProps = ({ id }: Row) => ({
    "data-as-row": id,
    onPointerDown: (event: React.PointerEvent) => onRowDown(asCoreEvent(event)),
  });
  return { ...rest, getGripProps, getDragProps };
}

function useLists(lists: GroupingLists): AsGroupingLists {
  const parts = useMemo(() => {
    const { onStepperDown, onWordKeydown, ...totals } = lists.totals;
    const getStepperProps: AsTotalList["getStepperProps"] = ({ id }) => ({
      onPointerDown: (event) => onStepperDown(id, asCoreEvent(event)),
    });
    const getWordProps: AsTotalList["getWordProps"] = ({ id, label, fns }) => ({
      "aria-label": `${label}, ${fns.find((fn) => fn.checked)?.label ?? ""}`,
      onKeyDown: (event) => onWordKeydown(id, asCoreEvent(event)),
    });
    const { by, direction, choices, set } = lists.sort;
    return {
      levels: withRowProps(lists.levels),
      totals: { ...withRowProps(totals), getStepperProps, getWordProps },
      sort: computed(() => ({
        by: by.value,
        direction: direction.value,
        choices: choices.value,
        set,
      })),
    };
  }, [lists]);
  return {
    levels: useView(parts.levels),
    totals: useView(parts.totals),
    sort: useTracked(parts.sort),
    pathText: useTracked(lists.pathText),
    message: useTracked(lists.message),
  };
}

/**
 * What a table with totals is grouped by, which totals it has and how its groups are sorted, to
 * change. It writes the table's `grouping`. All who call it for one table have the same lists.
 */
export function useAsGroupingBar(table?: AsTableHandle): AsGroupingLists {
  return useLists(groupingListsOf(useCoreState("useAsGroupingBar", table)));
}

export interface UseAsGroupingConfigOptions {
  value: TableGrouping | null;
  onChange: (grouping: TableGrouping) => void;
}

/** The same over a copy, such as `grouping` of `useAsConfigDialog`. */
export function useAsGroupingConfig(
  options: UseAsGroupingConfigOptions,
  table?: AsTableHandle,
): AsGroupingLists {
  const state = useCoreState("useAsGroupingConfig", table);
  const { lists } = useUnit(
    (live) => ({
      lists: createGroupingLists(state, modelOf<TableGrouping | null>(live as never)),
      start: () => () => {},
    }),
    { ...options, value: useSame(options.value) },
    [state],
  );
  return useLists(lists);
}

/**
 * Shows the whole of a name that is cut off, in a bubble with the class `as-name-bubble`: below a
 * mouse that rests, at the focus of the keyboard and at a long tap. The text has the attribute
 * `data-as-name`, what it belongs to, such as a row, `data-as-name-box`. For the whole page, however
 * many components call it.
 */
export function useAsFullNames(): void {
  useEffect(() => followFullNames(), []);
}
