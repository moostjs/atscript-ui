import { createGroupingBar, type GroupingBar, type GroupingChip } from "@atscript/ui-core/table";
import { useTableContext } from "./use-table-state";

/** What {@link useAsGroupingBar} gives. */
export interface UseAsGroupingBarReturn extends Omit<GroupingBar, "drag"> {
  /** For the element of a chip, with `v-bind`: the mouse drags it to another place. */
  getChipProps: (chip: GroupingChip) => {
    draggable: true;
    "data-column-path": string;
    onDragstart: (event: DragEvent) => void;
    onDragover: (event: DragEvent) => void;
    onDrop: (event: DragEvent) => void;
    onDragend: (event: DragEvent) => void;
  };
}

/**
 * What the table around it (`<AsTableRoot>` with a `grouping`) is grouped by and which totals it
 * has, to change, for a bar of your own: `chips` are the levels, from the top, `totals` the entries
 * of a menu. It writes `state.grouping`.
 */
export function useAsGroupingBar(): UseAsGroupingBarReturn {
  const { drag, ...bar } = createGroupingBar(useTableContext().state);
  return {
    ...bar,
    getChipProps: ({ key }) => ({
      draggable: true,
      "data-column-path": key,
      onDragstart: drag.onHeaderDragStart,
      onDragover: drag.onHeaderDragOver,
      onDrop: drag.onHeaderDrop,
      onDragend: drag.onHeaderDragEnd,
    }),
  };
}
