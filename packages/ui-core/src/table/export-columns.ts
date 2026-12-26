import type { ColumnDef } from "@atscript/ui";
import {
  getCellValue,
  measureRefs,
  withRefs,
  type ExportValue,
  type XlsxCell,
} from "@atscript/ui-table";
import type { ExportRowsOptions } from "./table-export";
import type { ReactiveTableState } from "./types";

// Which columns an export has. The file, its preview and the settings read them here.

/** The columns the app or the table asks for. */
export function askedColumns(
  state: ReactiveTableState,
  { columns: asked, formatters }: Pick<ExportRowsOptions, "columns" | "formatters">,
): ColumnDef[] {
  if (asked && asked !== "visible") {
    const byPath = new Map(state.allColumns.value.map((c) => [c.path, c]));
    // A path that is no column is read from the rows as it is, under its own name: they have it
    // when `alwaysSelected` asks for it, or when they are the app's own.
    return asked.map((path) => byPath.get(path) ?? { ...TEXT_COLUMN, path, label: path });
  }
  // A client-owned column has no server field behind it, so the default set
  // leaves it out: it would be an always-empty column. An explicit
  // `formatters` entry means the app can fill it, so it stays.
  const local = state.localColumnPaths.value;
  const visible = state.columns.value;
  if (local.size === 0) return visible;
  return visible.filter((c) => !local.has(c.path) || formatters?.[c.path]);
}

/** `columns` with the currency or the unit beside each amount that has it in another field. */
export function columnsWithRefs(
  state: ReactiveTableState,
  columns: readonly ColumnDef[],
): ColumnDef[] {
  return withRefs(columns, {
    path: ({ path }) => path,
    refs: measureRefs,
    create: (path, column) => refColumn(state, path, isCurrencyOf(column, path)),
  });
}

/** The app's formatters for a column, which is written as `value`; `undefined`: as usual. */
export function formatterOf(
  state: ReactiveTableState,
  column: ColumnDef,
  value: ExportValue,
  opts: Pick<ExportRowsOptions, "formatters" | "formatCell" | "values">,
): (row: Record<string, unknown>) => XlsxCell {
  const { formatCell, values } = opts;
  const own = opts.formatters?.[column.path];
  // Asked for by name: as it is stored. A column that the server does not know stores nothing.
  const isStored =
    value === "raw" && typeof values === "object" && !state.localColumnPaths.value.has(column.path);
  if (isStored || (!own && !formatCell)) return () => undefined;
  return (row) => {
    const stored = getCellValue(row, column.path);
    const out = own?.(stored, column, row);
    return out === undefined ? formatCell?.(stored, column, row) : out;
  };
}

/** The column of the field at `path`, which holds the currency or the unit of amounts. */
export function refColumn(state: ReactiveTableState, path: string, isCurrency: boolean): ColumnDef {
  const label = state.textOptions.value.t!(isCurrency ? "UI_EXPORT_CURRENCY" : "UI_EXPORT_UNIT");
  const own = state.allColumns.value.find((column) => column.path === path);
  return own ?? { ...TEXT_COLUMN, path, label };
}

/** Whether the field at `path`, one of `measureRefs(column)`, holds the currency; else the unit. */
export const isCurrencyOf = (column: ColumnDef, path: string): boolean =>
  column.currencyRefField !== undefined && measureRefs(column)[0] === path;

/** For a path that is no column of the table. */
const TEXT_COLUMN = {
  type: "text",
  sortable: false,
  filterable: false,
  nullable: true,
  order: 0,
} satisfies Omit<ColumnDef, "path" | "label">;
