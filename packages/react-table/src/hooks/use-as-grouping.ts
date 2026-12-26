import { useMemo, type ComponentPropsWithoutRef, type DragEvent } from "react";
import type { ColumnDef, PeriodUnit } from "@atscript/ui";
import { useSame } from "@atscript/react-form/internal";
import { useUnit } from "@atscript/react-form/reactivity";
import {
  createColumnDrag,
  createGroupingBar,
  createGroupingLists,
  type GroupingChip,
  type LevelItem,
  type PeriodChoice,
  type TotalChoice,
  type TotalItem,
} from "@atscript/ui-core/table";
import { computed } from "@atscript/ui-core/reactivity";
import type { ColumnReorderPosition, TableGrouping } from "@atscript/ui-table";
import { asCoreEvent } from "../events";
import { useCoreState } from "./context";
import { useView } from "./plain";
import type { AsTableHandle } from "./table-types";
import { modelOf } from "./use-as-dialogs";

/** A level of the groups as a chip. */
export interface AsGroupingChipView extends GroupingChip {
  /** It is being dragged to another place. */
  dragging: boolean;
  /** Where the dragged chip goes when it is dropped here. */
  drop: ColumnReorderPosition | undefined;
}

export interface UseAsGroupingBarReturn {
  /** The levels, from the top. */
  chips: AsGroupingChipView[];
  /** For the element of a chip: the mouse drags it to another place. */
  getChipProps: (chip: AsGroupingChipView) => ComponentPropsWithoutRef<"li">;
  setPeriod: (key: string, period: PeriodUnit) => void;
  /** One level up (`-1`) or down (`1`). */
  move: (key: string, step: -1 | 1) => void;
  /** Moves a chip before or after another one, by their keys. */
  reorder: (key: string, target: string, position: ColumnReorderPosition) => void;
  /** Gives the key of the chip that takes the focus; `null`: there is none left. */
  remove: (key: string) => string | null;
  /** The fields that can become the next level. */
  addable: ColumnDef[];
  add: (field: string) => void;
  /** The chosen totals in their order, then the first total of each other field. */
  totals: TotalChoice[];
  /** How many are chosen. */
  totalCount: number;
  toggleTotal: (key: string) => void;
  /** Tell it of a menu with the totals: while it is open, its entries stay where they are. */
  setTotalsOpen: (open: boolean) => void;
}

/** What a table with totals is grouped by and which totals it has, to change. It writes the table's `grouping`. */
export function useAsGroupingBar(table?: AsTableHandle): UseAsGroupingBarReturn {
  const state = useCoreState("useAsGroupingBar", table);
  const bar = useMemo(() => {
    const unit = createGroupingBar(state);
    const drag = createColumnDrag({
      reorderable: () => true,
      resizable: () => false,
      columnMinWidth: () => 0,
      columnWidths: () => ({}),
      onReorder: unit.reorder,
      onResize: () => {},
    });
    return {
      ...unit,
      chips: computed(() => {
        const target = drag.dropTarget.value;
        const source = drag.dragSourcePath.value;
        return unit.chips.value.map((chip) => ({
          ...chip,
          dragging: source === chip.key,
          drop: target?.path === chip.key ? target.position : undefined,
        }));
      }),
      getChipProps: ({ key }: AsGroupingChipView) => ({
        draggable: true,
        "data-column-path": key,
        onDragStart: (event: DragEvent) => drag.onHeaderDragStart(asCoreEvent(event)),
        onDragOver: (event: DragEvent) => drag.onHeaderDragOver(asCoreEvent(event)),
        onDrop: (event: DragEvent) => drag.onHeaderDrop(asCoreEvent(event)),
        onDragEnd: drag.onHeaderDragEnd,
      }),
    };
  }, [state]);
  return useView(bar);
}

export interface UseAsGroupingConfigOptions {
  value: TableGrouping | null;
  onChange: (grouping: TableGrouping) => void;
}

/**
 * The two lists of the settings of a table with totals, each for `useAsOrderableList`. That of the
 * totals takes `keepOrder`: the first total of each field stands before its others.
 */
export interface UseAsGroupingConfigReturn {
  /** The fields to group by; one that is chosen with two periods is there twice. */
  levels: LevelItem[];
  /** The values of the chosen ones, from the top. */
  selectedLevels: string[];
  /** The number of a chosen level, from 1; `null`: not chosen. */
  levelOf: (value: string) => number | null;
  /** The periods to choose from; empty for a level without one and for one that is not chosen. */
  periodsOf: (value: string) => PeriodChoice[];
  periodOf: (value: string) => PeriodUnit | undefined;
  setPeriod: (value: string, period: PeriodUnit) => void;
  /** Every function over every field there can be. */
  totals: TotalItem[];
  selectedTotals: string[];
  set: (values: {
    selectedLevels?: string[] | undefined;
    selectedTotals?: string[] | undefined;
  }) => void;
}

/** The groups and totals being edited, over a copy such as `grouping` of `useAsConfigDialog`. */
export function useAsGroupingConfig(
  options: UseAsGroupingConfigOptions,
  table?: AsTableHandle,
): UseAsGroupingConfigReturn {
  const state = useCoreState("useAsGroupingConfig", table);
  const lists = useUnit(
    (live) => ({
      ...createGroupingLists(state, modelOf<TableGrouping | null>(live as never)),
      // What `periodOf` reads: it is another one when this is.
      grouping: computed(() => live.value),
      start: () => () => {},
    }),
    { ...options, value: useSame(options.value) },
    [state],
  );
  return useView(lists, ["levelOf", "periodsOf", "periodOf"]);
}
