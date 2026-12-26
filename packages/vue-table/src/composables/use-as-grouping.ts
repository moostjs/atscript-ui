import {
  createGroupingLists,
  groupingListsOf,
  type GroupingList,
  type GroupingListRow,
  type GroupingLists,
  type LevelList,
  type TotalList,
  type TotalRow,
} from "@atscript/ui-core/table";
import type { TableGrouping } from "@atscript/ui-table";
import type { Ref } from "vue";
import { useTableContext } from "./use-table-state";

/** For the elements of the rows of a list, with `v-bind`. */
export interface GroupingRowProps<Row extends GroupingListRow> {
  /**
   * For the grip of a row: mouse, pen and finger drag the row from there, arrow up and down move it.
   * It needs `touch-action: none`, and the row around it the attribute `data-as-row` with its `id`.
   */
  getGripProps: (row: Row) => {
    "data-as-grip": "";
    onPointerdown: (event: PointerEvent) => void;
    onKeydown: (event: KeyboardEvent) => void;
  };
  /** For a chip or a header as a whole: the mouse drags it. */
  getDragProps: (row: Row) => {
    "data-as-row": string;
    onPointerdown: (event: PointerEvent) => void;
  };
}

/** For the control with the function of a total, with `v-bind`. */
export interface TotalFnProps {
  /** For the whole control: a finger that swipes over it steps. It needs `touch-action: pan-y`. */
  getStepperProps: (row: TotalRow) => { onPointerdown: (event: PointerEvent) => void };
  /** For the function itself, the button of a menu: arrow left and right step. */
  getWordProps: (row: TotalRow) => {
    "aria-label": string;
    onKeydown: (event: KeyboardEvent) => void;
  };
}

type RowHandlers = "onGripDown" | "onGripKeydown" | "onRowDown";

/** The levels and totals of a table and the order of its groups, to change. */
export interface AsGroupingLists extends Omit<GroupingLists, "levels" | "totals"> {
  levels: Omit<LevelList, RowHandlers> & GroupingRowProps<LevelList["rows"]["value"][number]>;
  totals: Omit<TotalList, RowHandlers | "onStepperDown" | "onWordKeydown"> &
    GroupingRowProps<TotalRow> &
    TotalFnProps;
}

function withRowProps<Row extends GroupingListRow, L extends GroupingList<Row>>(
  list: L & GroupingList<Row>,
): Omit<L, RowHandlers> & GroupingRowProps<Row> {
  const { onGripDown, onGripKeydown, onRowDown, ...rest } = list;
  return {
    ...rest,
    getGripProps: ({ id }) => ({
      "data-as-grip": "",
      onPointerdown: onGripDown,
      onKeydown: (event) => onGripKeydown(id, event),
    }),
    getDragProps: ({ id }) => ({ "data-as-row": id, onPointerdown: onRowDown }),
  };
}

function forElements({ levels, totals, ...rest }: GroupingLists): AsGroupingLists {
  const { onStepperDown, onWordKeydown, ...list } = totals;
  return {
    ...rest,
    levels: withRowProps(levels),
    totals: {
      ...withRowProps(list),
      getStepperProps: ({ id }) => ({ onPointerdown: (event) => onStepperDown(id, event) }),
      getWordProps: ({ id, label, fns }) => ({
        "aria-label": `${label}, ${fns.find((fn) => fn.checked)?.label ?? ""}`,
        onKeydown: (event) => onWordKeydown(id, event),
      }),
    },
  };
}

/**
 * What the table around it (`<AsTableRoot>` with a `grouping`) is grouped by, which totals it has
 * and how its groups are sorted, to change, for a bar of your own. It writes `state.grouping`. All
 * who call it in one table have the same lists.
 */
export function useAsGroupingBar(): AsGroupingLists {
  return forElements(groupingListsOf(useTableContext().state));
}

/**
 * The same over a copy, for settings of your own: `model` is that of `controls.groupingConfig`, or a
 * ref with `state.grouping` of now.
 */
export function useAsGroupingConfig(model: Ref<TableGrouping | null>): AsGroupingLists {
  return forElements(createGroupingLists(useTableContext().state, model));
}
