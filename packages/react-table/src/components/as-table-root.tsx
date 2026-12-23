import { useState, type ReactNode } from "react";
import { Start, useLive } from "@atscript/react-form/reactivity";
import { computed } from "@atscript/ui-core/reactivity";
import { TableContext, type TableContextValue } from "../hooks/context";
import { coreOf, type AsTableHandle, type AsTableState } from "../hooks/table-handle";
import { CellLocaleScope, useCellLocaleRefs } from "../hooks/use-cell-locale";
import { useTable, useTableState, type UseTableOptions } from "../hooks/use-table";
import { TableDialogs } from "./internal/table-dialogs";
import type { AsTableMaps } from "./types";

interface RootProps extends AsTableMaps {
  /** What is in the table's place; or a function that gets what the table shows (`useTableState`). */
  children?: ReactNode | ((state: AsTableState) => ReactNode);
}

/** With `table` the options are those of its `useTable`. */
export type AsTableRootProps = RootProps &
  (
    | (UseTableOptions & { table?: undefined })
    | ({
        /** A table made with `useTable`, to call its handle from around it. */
        table: AsTableHandle;
      } & { [K in keyof UseTableOptions]?: undefined })
  );

/**
 * A table without any markup of its own: runs it while it is on the page, and hands it to the
 * components and hooks inside. Its dialogs (filter, settings, presets, confirmation, an action's
 * form) are loaded when they are first needed; `controls` replaces them or leaves them out.
 *
 * ```tsx
 * <AsTableRoot url="/db/tables/products">
 *   <AsFilters />
 *   <AsTable />
 * </AsTableRoot>
 * ```
 */
export function AsTableRoot(props: AsTableRootProps) {
  if (props.table) return <Root key={coreOf(props.table).id} {...props} table={props.table} />;
  return <RootOfOptions {...props} />;
}

function RootOfOptions(props: RootProps & UseTableOptions) {
  const { children, controls, types, components, formTypes, formComponents, ...options } = props;
  const table = useTable(options);
  const root = { children, controls, types, components, formTypes, formComponents };
  return <Root {...root} table={table} />;
}

function Root(props: RootProps & { table: AsTableHandle }) {
  const { table, children, controls, types, components, formTypes, formComponents } = props;
  const { state, unit } = coreOf(table);
  const live = useLive<AsTableMaps>({ controls, types, components, formTypes, formComponents });
  const [context] = useState((): TableContextValue => ({
    table,
    maps: computed(() => ({ ...live })),
  }));
  // The cells of the app read dates in the table's time zone too.
  const { locale } = useCellLocaleRefs();
  const [cellLocale] = useState(() => ({ locale, timezone: state.timeZone }));
  return (
    <TableContext value={context}>
      <CellLocaleScope locale={cellLocale}>
        <Start unit={unit} />
        {typeof children === "function" ? <WithState render={children} /> : children}
        <TableDialogs />
      </CellLocaleScope>
    </TableContext>
  );
}

function WithState({ render }: { render: (state: AsTableState) => ReactNode }) {
  return render(useTableState());
}
