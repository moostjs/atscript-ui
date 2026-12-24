// Type-level checks, enforced by the typecheck of the package.
import { describe, expect, expectTypeOf, it } from "vitest";
import type { LocalRowAction, RowActionsConfig } from "../index";

interface Order {
  id: number;
  customer: string;
}
/** What the `row-actions` prop takes. */
type RowActions = RowActionsConfig<any>;

describe("the rows of an app's own actions", () => {
  it("have the type the app says, and go into the table", () => {
    const opened: number[] = [];
    const extra: LocalRowAction<Order>[] = [
      {
        name: "open",
        label: "Open",
        href: (row) => `/orders/${row.id.toFixed()}`,
        onInvoke: (row) => void opened.push(row.id),
        enabled: (row) => row.customer !== "",
      },
    ];
    const typed: RowActions = { extra };
    void typed.extra![0]!.onInvoke!({ id: 7, customer: "Ann" });
    expect(opened).toEqual([7]);
  });

  it("are records without it", () => {
    const extra: LocalRowAction[] = [
      {
        name: "open",
        label: "Open",
        onInvoke: (row) => void expectTypeOf(row).toEqualTypeOf<Record<string, unknown>>(),
      },
    ];
    const config: RowActionsConfig = { extra };
    const plain: RowActions = config;
    expect(plain).toBe(config);
  });
});
