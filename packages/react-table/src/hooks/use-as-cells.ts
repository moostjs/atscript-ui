import { use, useMemo, type ComponentPropsWithoutRef } from "react";
import { resolveComponent, type ColumnDef } from "@atscript/ui";
import { saysSame } from "@atscript/react-form/internal";
import { useTracked } from "@atscript/react-form/reactivity";
import { hasCellBindings, ROW_ACTIONS_TYPE } from "@atscript/ui-core/table";
import { computed } from "@atscript/ui-core/reactivity";
import type { AsCellComponent, AsTableControls, AsTableMaps } from "../components/types";
import { AsRowActions } from "../components/defaults/as-row-actions";
import { AsTableCellValue } from "../components/defaults/as-table-cell-value";
import { CellStatus, WITH_ONE_VALUE } from "../components/internal/cell-status";
import { useQuickViewParts } from "../components/internal/quick-view-parts";
import { MapsContext, useRequiredContext } from "./context";
import { createKeepSame } from "./keep-same";
import { reactAttributes } from "./react-attributes";
import { coreOf } from "./table-handle";
import type { AsRow } from "./table-types";
import { gridOf, type AsGrid } from "./use-as-grid";

const NO_PATHS = () => EMPTY;
const EMPTY: readonly string[] = [];
const NO_CONTROLS: AsTableControls = {};

/** The maps of the table around, or empty ones. */
export function useAsTableMaps(): AsTableMaps {
  return use(MapsContext);
}

/** A component for each of the parts `K`. */
export type AsControlsOf<K extends keyof AsTableControls> = {
  readonly [N in K]: NonNullable<AsTableControls[N]>;
};

/**
 * The components for parts of the table: the app's (`controls` of `<AsTableRoot>`), else those
 * given: `const { filterField: Field } = useAsControls({ filterField: AsFilterField })`.
 */
export function useAsControls<K extends keyof AsTableControls>(
  defaults: AsControlsOf<K>,
): AsControlsOf<K> {
  const controls = useAsTableMaps().controls ?? NO_CONTROLS;
  const own = Object.keys(defaults).map((name) => [
    name,
    controls[name as K] ?? defaults[name as K],
  ]);
  return Object.fromEntries(own) as AsControlsOf<K>;
}

/** The component of each column's cells, by path. */
export type UseAsCellComponentsReturn = Readonly<Record<string, AsCellComponent>>;

/**
 * The component of each column's cells, by path: the one `@ui.table.component` names, else the one
 * of the cell type, else the one that shows the cell's text. With the `grid`, a cell of ours whose
 * column has a function in its `cellStatus` shows the status, too, and one with a `quickView` opens it.
 */
export function useAsCellComponents(
  columns: readonly ColumnDef[],
  grid?: AsGrid,
): UseAsCellComponentsReturn {
  const { types, components, controls } = useAsTableMaps();
  const withStatus = useTracked(grid ? gridOf(grid).statusPaths : NO_PATHS);
  const withQuickView = useTracked(grid ? gridOf(grid).quickViewPaths : NO_PATHS);
  const quickView = useQuickViewParts(withQuickView.length > 0);
  return useMemo(() => {
    const found: Record<string, AsCellComponent> = {};
    for (const column of columns) {
      const cell =
        column.type === ROW_ACTIONS_TYPE
          ? ((controls?.rowActions ?? types?.[ROW_ACTIONS_TYPE] ?? AsRowActions) as AsCellComponent)
          : (resolveComponent(column, { components, types }) ?? AsTableCellValue);
      const has = (paths: readonly string[]) =>
        paths.includes(column.path) && WITH_ONE_VALUE.has(cell);
      found[column.path] =
        quickView && column.valueHelpInfo && has(withQuickView)
          ? quickView.cell
          : has(withStatus)
            ? CellStatus
            : cell;
    }
    return found;
  }, [columns, types, components, controls, withStatus, withQuickView, quickView]);
}

/** What a row has to know of one of its cells. */
export interface AsCellView {
  path: string;
  /** What the table shows for it; `undefined` for a column with a component of its own. */
  text: string | undefined;
  /** The class, the style and the attributes of `@ui.table.classes`, `styles` and `attr`. */
  attributes: ComponentPropsWithoutRef<"td"> | undefined;
}

/**
 * The cells of one row: its texts, for the columns `withText` says, and their attributes. It
 * renders again when one of them changes, such as a name that arrives from its dictionary.
 */
export function useAsRowCells(
  row: AsRow,
  index: number,
  columns: readonly ColumnDef[],
  withText: (column: ColumnDef) => boolean,
): AsCellView[] {
  const { state } = coreOf(useRequiredContext("useAsRowCells").table);
  const cells = useMemo(() => {
    const keep = createKeepSame<AsCellView>((cell) => cell.path, {
      same: { attributes: saysSame },
    });
    return computed(() => {
      const bound = hasCellBindings(state.tableDef.value);
      return keep(
        columns.map((column) => ({
          path: column.path,
          text: withText(column) ? state.cellText(row, column) : undefined,
          attributes: bound ? attributesOf(state.cellBindings(row, column, index)) : undefined,
        })),
      );
    });
  }, [state, row, index, columns, withText]);
  return useTracked(cells);
}

function attributesOf(bindings: Record<string, unknown>) {
  for (const _ in bindings) return reactAttributes(bindings);
  return undefined;
}
