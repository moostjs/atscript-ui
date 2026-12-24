import type { ComponentProps } from "react";
import { describe, expectTypeOf, it } from "vitest";
import {
  AsTableRoot,
  useTable,
  type AsRow,
  type LocalRowAction,
  type RowActionsConfig,
  type UseTableOptions,
} from "../index";

interface Order {
  id: number;
  customer: string;
}
const open = (_id: number) => {};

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

describe("types", () => {
  it("are checked by the typecheck of the package", () => void check);
});
