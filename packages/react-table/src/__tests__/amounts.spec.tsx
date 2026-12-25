import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { describe, expect, it, vi } from "vitest";
import { AsFilters, AsTable, AsTableRoot, createDefaultCellTypes, useTable } from "../index";
import type { AsTableHandle, UseTableOptions } from "../index";
import { button, click, press, render, settle, type } from "./helpers";
import { server } from "./server";
import { AmountRow } from "./fixtures/amounts.as";

// Amounts stored in the smallest unit: a table shows and takes the main unit; its filters, and so
// the address and the presets, have the stored number.

const HINT = "Filter by one currency first";
const types = createDefaultCellTypes();
const rows = [
  { id: 1, currency: "EUR", total: 1999, paid: "9007199254740993", fee: 250 },
  { id: 2, currency: "JPY", total: 1999, paid: "5", fee: 1999 },
  { id: 3, total: 1999, fee: 0 },
];

async function page(options: UseTableOptions = {}) {
  const api = server(rows, [], AmountRow as unknown as TAtscriptAnnotatedType);
  let table!: AsTableHandle;
  function Page() {
    const own = useTable({ url: api.url, clientFactory: api.clientFactory, limit: 5, ...options });
    table = own;
    return (
      <AsTableRoot table={own} types={types}>
        <AsFilters />
        <AsTable />
      </AsTableRoot>
    );
  }
  const { container } = await render(<Page />);
  const input = () => container.querySelector<HTMLInputElement>(".as-filter-field-search")!;
  return {
    container,
    table,
    input,
    chips: () => [...container.querySelectorAll(".as-filter-field-chip")].map((c) => c.textContent),
    async typed(text: string) {
      await type(input(), text);
      press(input(), "Enter");
      await settle();
    },
  };
}

it("a cell shows the main unit in the row's currency, without one the stored number", async () => {
  const { container } = await page();
  const cells = [...container.querySelectorAll("tbody tr")].map((row) =>
    [...row.querySelectorAll("td")].map((cell) => cell.textContent!.trim()),
  );
  const column = (text: string) => cells.map((row) => row.includes(text));
  expect(column("€19.99")).toEqual([true, true, false]);
  expect(column("¥1,999")).toEqual([false, true, false]);
  expect(column("1999")).toEqual([false, false, true]);
  expect(column("€90,071,992,547,409.93")).toEqual([true, false, false]);
  expect(column("€2.50")).toEqual([true, false, false]);
});

describe("the filter of an amount", () => {
  it("takes and shows the main unit, the filter has the stored number", async () => {
    const f = await page({ defaultFilterFields: ["fee"] });
    await f.typed(">=19.99");
    expect(f.table.getState().filters.fee).toEqual([{ type: "gte", value: [1999] }]);
    expect(f.chips()).toEqual([">=19.99"]);
    await f.typed("10...20");
    expect(f.table.getState().filters.fee!.at(-1)).toEqual({ type: "bw", value: [1000, 2000] });
    // more digits than a cent has: the text stays
    await f.typed("1.999");
    expect(f.table.getState().filters.fee).toHaveLength(2);
    expect(f.input().value).toBe("1.999");
  });

  it("in several currencies is locked and says so, until the rows have one", async () => {
    const f = await page({ defaultFilterFields: ["total"] });
    expect(f.input().placeholder).toBe(HINT);
    expect(f.input().readOnly).toBe(true);
    f.table.setFieldFilter("currency", [{ type: "eq", value: ["JPY"] }]);
    await settle();
    expect(f.input().placeholder).toBe("");
    expect(f.input().readOnly).toBe(false);
    await f.typed(">20");
    expect(f.table.getState().filters.total).toEqual([{ type: "gt", value: [20] }]);
  });

  it("the dialog: the hint alone, then inputs in the main unit", async () => {
    const f = await page({ defaultFilterFields: ["total"] });
    f.input().focus();
    press(f.input(), "F4");
    const dialog = await vi.waitFor(() => {
      const found = document.querySelector<HTMLElement>("[role=dialog]");
      if (!found) throw new Error("There is no dialog.");
      return found;
    });
    await settle();
    expect(dialog.querySelector(".as-filter-hint")!.textContent).toBe(HINT);
    expect(dialog.querySelector(".as-filter-condition-row")).toBeNull();

    f.table.setFieldFilter("currency", [{ type: "eq", value: ["EUR"] }]);
    await settle();
    expect(dialog.querySelector(".as-filter-hint")).toBeNull();
    await type(dialog.querySelector<HTMLInputElement>(".as-filter-condition-row input")!, "19.99");
    expect(dialog.querySelector(".as-filter-dialog-chip")!.textContent).toContain("19.99");
    await click(button(dialog, "Apply"));
    await settle();
    expect(f.table.getState().filters.total).toEqual([{ type: "eq", value: [1999] }]);
  });
});
