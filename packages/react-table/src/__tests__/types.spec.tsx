import type { ComponentProps } from "react";
import { describe, expectTypeOf, it } from "vitest";
import {
  AsTable,
  AsTableRoot,
  AsWindowTable,
  useAsTableGrid,
  useTable,
  type AsExportDialogProps,
  type AsRow,
  type AsTableProps,
  type CellStatusMap,
  type LocalRowAction,
  type RowActionsConfig,
  type UiStatus,
  type ExportResult,
  type ExportRowsOptions,
  type UseTableExportReturn,
  type UseTableOptions,
} from "../index";
import type { Sale } from "./fixtures/sales.as";

interface Order {
  id: number;
  customer: string;
}
const open = (_id: number) => {};
const STATUS: Record<string, UiStatus> = { new: "info" };
const cellStatus: CellStatusMap<Order> = { customer: (row) => STATUS[row.customer] };
// With a column of the page (`displayColumns`).
const withMargin: CellStatusMap<Sale, "margin"> = {
  margin: (row) => (row.score > 1 ? "good" : "error"),
};

// Checked by the typecheck of the package; nothing here runs.
/* eslint-disable react-hooks-js/rules-of-hooks */
function check() {
  // The type of the rows, as the app says it.
  const extra: LocalRowAction<Order>[] = [
    {
      name: "open",
      label: "Open",
      href: (row) => `/orders/${row.id.toFixed()}`,
      onInvoke: (row) => open(row.id),
      enabled: (row) => row.customer !== "",
    },
  ];
  useTable<Order>({ url: "/orders", rowActions: { extra }, onMainAction: (row) => open(row.id) });
  useTable({ url: "/orders", onMainAction: (row: Order) => open(row.id) });
  useTable({ url: "/orders", rowActions: { extra } });
  const orders: Order[] = [];
  useTable<Order>({ rows: orders, onMainAction: (row) => open(row.id) });
  void (
    <>
      <AsTableRoot<Order> url="/orders" onMainAction={(row) => open(row.id)} />
      <AsTableRoot url="/orders" onMainAction={(row: Order) => open(row.id)} />
    </>
  );
  // The functions of a row in the tables too, said by the table or by one of them.
  useAsTableGrid<Order>({ rows: orders, onRowClick: (row) => open(row.id) });
  void (
    <>
      <AsTable<Order>
        rows={orders}
        onRowClick={(row) => open(row.id)}
        onRowDoubleClick={(row) => open(row.id)}
        rowClass={(row) => row.customer}
        rowAttrs={(row) => ({ title: row.customer })}
        rowSelectable={(row) => row.customer !== "" || "Nobody ordered it"}
        rowStatus={(row) => (row.customer === "" ? "error" : undefined)}
        cellStatus={{
          customer: (row) => (row.customer === "" ? { status: "warning", text: "Nobody" } : null),
          id: null,
        }}
      />
      <AsTable onRowClick={(row: Order) => open(row.id)} />
      <AsWindowTable<Order> onRowClick={(row) => open(row.id)} />
      <AsWindowTable onRowClick={(row: Order, event) => open(row.id + event.detail)} />
      <AsTable onRowClick={(row) => void expectTypeOf(row).toEqualTypeOf<AsRow>()} />
      {/* @ts-expect-error -- another row */}
      <AsTable<Order> rowClass={(row: { code: string }) => row.code} />
      <AsTable<Order> cellStatus={cellStatus} />
      <AsTable cellStatus={cellStatus} />
      <AsTable<Sale>
        cellStatus={{ channel: (row) => (row.channel === "web" ? "info" : null), score: null }}
      />
      {/* @ts-expect-error -- the model has no such field */}
      <AsTable<Sale> cellStatus={{ chanel: null }} />
      <AsTable<Sale> cellStatus={withMargin} />
      {/* @ts-expect-error -- no such status */}
      <AsTable rowStatus={() => "urgent"} />
      {/* @ts-expect-error -- another row */}
      <AsTable<Order> cellStatus={{ code: (row: { code: string }) => STATUS[row.code] }} />
    </>
  );
  const gridProps: AsTableProps = { rowClass: (row) => String(row.id) };
  void (<AsTable {...gridProps} />);
  // @ts-expect-error -- another row than that of the actions
  useTable<{ code: string }>({ url: "/orders", rowActions: { extra } });

  // Without it the rows are what they were.
  useTable({
    rows: [],
    rowActions: {
      extra: [
        { name: "a", label: "A", onInvoke: (row) => void expectTypeOf(row).toEqualTypeOf<AsRow>() },
      ],
    },
    onMainAction: (row) => void expectTypeOf(row).toEqualTypeOf<AsRow>(),
  });
  const plain: LocalRowAction[] = [
    { name: "a", label: "A", onInvoke: (row) => void expectTypeOf(row).toEqualTypeOf<AsRow>() },
  ];
  const config: RowActionsConfig = { extra: plain };
  const options: UseTableOptions = { url: "/orders", rowActions: config };
  useTable(options);
  const props: ComponentProps<typeof AsTableRoot> = {
    ...options,
    onMainAction: (row: AsRow) => void row.id,
  };
  void (<AsTableRoot {...props} />);
}

type Exported<F> = Extract<ExportResult, { format: F }>;
/** What an export has goes by the `format` that is written there. */
async function exported({ exportRows }: UseTableExportReturn, options: ExportRowsOptions) {
  expectTypeOf(await exportRows({ format: "rows" })).toEqualTypeOf<Exported<"rows">>();
  expectTypeOf(await exportRows({ format: "xlsx", totals: true })).toEqualTypeOf<
    Exported<"xlsx">
  >();
  expectTypeOf(await exportRows()).toEqualTypeOf<ExportResult>();
  expectTypeOf(await exportRows(options)).toEqualTypeOf<ExportResult>();
}

describe("types", () => {
  it("are checked by the typecheck of the package", () => void [check, exported]);
  it("a dialog of the app gets what its type says", () => {
    expectTypeOf<keyof AsExportDialogProps>().toEqualTypeOf<
      "exporter" | "choice" | "onChoiceChange"
    >();
  });
});
