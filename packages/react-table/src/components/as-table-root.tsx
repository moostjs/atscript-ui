import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Unit } from "@atscript/ui-core/reactivity";
import { MapsContext, TableContext, type TableContextValue } from "../hooks/context";
import { RowsContext } from "../hooks/own-rows";
import { FunctionsContext, useFunctionsOfRender } from "../hooks/row-functions";
import { coreOf, rowsOf, type AsTableCore } from "../hooks/table-handle";
import type { AsRow, AsTableHandle, AsTableState } from "../hooks/table-types";
import { CellLocaleScope, useCellLocaleRefs } from "../hooks/use-cell-locale";
import { useTable, useTableState, type UseTableOptions } from "../hooks/use-table";
import { TableDialogs, type LoadedDialog } from "./internal/table-dialogs";
import type { AsTableMaps } from "./types";

interface RootProps extends AsTableMaps {
  /** What is in the table's place; or a function that gets what the table shows (`useTableState`). */
  children?: ReactNode | ((state: AsTableState) => ReactNode) | undefined;
}

/** With `table` the options are those of its `useTable`. `TRow` is the type of the table's rows. */
export type AsTableRootProps<TRow extends Record<string, any> = AsRow> = RootProps &
  (
    | (UseTableOptions<TRow> & { table?: undefined })
    | ({
        /** A table made with `useTable`, to call its handle from around it. */
        table: AsTableHandle;
      } & { [K in keyof UseTableOptions]?: undefined })
  );

/**
 * A table without any markup of its own: runs it while it is on the page, and hands it to the
 * components and hooks inside. Its dialogs for filters, settings, presets and the form of an
 * action are loaded when they are first needed; `controls` replaces them or leaves them out.
 *
 * ```tsx
 * <AsTableRoot url="/db/tables/products">
 *   <AsFilters />
 *   <AsTable />
 * </AsTableRoot>
 * ```
 */
export function AsTableRoot<TRow extends Record<string, any> = AsRow>(
  props: AsTableRootProps<TRow>,
) {
  if (props.table) return <Root key={coreOf(props.table).id} {...props} table={props.table} />;
  return <RootOfOptions {...(props as RootProps & UseTableOptions)} />;
}

function RootOfOptions(props: RootProps & UseTableOptions) {
  const { children, controls, types, components, formTypes, formComponents, ...options } = props;
  const table = useTable(options);
  const root = { children, controls, types, components, formTypes, formComponents };
  return <Root {...root} table={table} />;
}

function Root(props: RootProps & { table: AsTableHandle }) {
  const { table, children, controls, types, components, formTypes, formComponents } = props;
  const { state, unit, own, functions: rowFunctions } = coreOf(table);
  const functions = useFunctionsOfRender(rowFunctions);
  const maps = useMemo(
    (): AsTableMaps => ({ controls, types, components, formTypes, formComponents }),
    [controls, types, components, formTypes, formComponents],
  );
  const [context] = useState((): TableContextValue => ({ table: coreOf(table).handle }));
  // The cells of the app read dates in the table's time zone too.
  const { locale } = useCellLocaleRefs();
  const [cellLocale] = useState(() => ({ locale, timezone: state.timeZone }));
  const rendered = rowsOf(table);
  const rows = useMemo(() => (own && rendered ? { own, rendered } : null), [own, rendered]);
  return (
    <TableContext value={context}>
      <RowsContext value={rows}>
        <FunctionsContext value={functions}>
          <MapsContext value={maps}>
            <CellLocaleScope locale={cellLocale}>
              <StartTable unit={unit} />
              {typeof children === "function" ? <WithState render={children} /> : children}
              <TableDialogs
                onFailed={(dialog, error) => closeFailed(coreOf(table), dialog, error)}
              />
            </CellLocaleScope>
          </MapsContext>
        </FunctionsContext>
      </RowsContext>
    </TableContext>
  );
}

/**
 * Starts the table with all that is on the page with it: React runs the effects of one commit, in
 * which its components begin to follow the state too, in one task. A `/meta` that is there, and the
 * rows, come in the microtasks after them. So the first render that knows the columns is part of that
 * task, and what it asks for goes out with the rows, as a client that gathers the calls of a task
 * (`$batch` of OData) needs it. A layout effect is too early: a plain `root.render` runs the others
 * in a later task.
 */
function StartTable({ unit }: { unit: Unit }): null {
  useEffect(() => unit.start(), [unit]);
  return null;
}

/** Closes a dialog that could not be loaded, and tells why. */
function closeFailed(core: AsTableCore, dialog: LoadedDialog, error: Error): void {
  const { state } = core;
  if (dialog === "filter") state.filterDialogColumn.value = null;
  else if (dialog === "config") state.configDialogOpen.value = false;
  else if (dialog === "preset") state.preset.dialogOpen.value = false;
  else {
    state.dismissActionForm();
    state.releaseActionForm();
  }
  core.reportError(error, "dialog");
}

function WithState({ render }: { render: (state: AsTableState) => ReactNode }) {
  return render(useTableState());
}
