import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { StrictMode, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsFacts,
  AsQuickView,
  AsTable,
  AsTableRoot,
  AsWindowTable,
  createDefaultCellTypes,
  useAsQuickView,
  useAsQuickViewName,
  useTableRenderer,
  useTableState,
  type AsRow,
  type ColumnDef,
  type UseAsTableGridOptions,
} from "../index";
import type { QuickViewRenderProps } from "../components/internal/table-quick-view";
import { quickViewParts } from "../components/internal/quick-view-parts";
import { click, render, settle } from "./helpers";
import { openOrders, orders, type Row } from "../../../ui-core/src/__tests__/quick-view-helpers";
import { QvCustomer } from "../../../ui-core/src/__tests__/fixtures/quick-view.as";

afterEach(() => vi.restoreAllMocks());

const TYPES = createDefaultCellTypes();
const PATHS = ["id", "customerId", "productId", "note"];
const keyOf = (row: AsRow) => row.id;

/** The code of the quick view, the dictionaries and the records all come in turns. */
async function settled() {
  for (let i = 0; i < 6; i++) await settle();
}

async function show(children: ReactNode, first: Row = {}) {
  const table = openOrders();
  const columns = PATHS.map((path) => table.def.columns.find((c) => c.path === path)!);
  const page = (inside: ReactNode, root: Row) => (
    <StrictMode>
      <AsTableRoot
        columns={columns}
        rows={orders}
        types={TYPES}
        rowValueFn={keyOf}
        clientFactory={table.clientFactory}
        {...root}
      >
        {inside}
      </AsTableRoot>
    </StrictMode>
  );
  const { container, rerender } = await render(page(children, first));
  await settled();
  const cell = (i: number, j: number) =>
    container.querySelectorAll("tbody tr")[i]!.children[j] as HTMLElement;
  const again = async (inside: ReactNode, root: Row = {}) => {
    await rerender(page(inside, root));
    await settled();
  };
  const press = async (i: number, j: number) => {
    await click(cell(i, j).querySelector("button")!);
    await settled();
  };
  return { ...table, container, cell, again, press };
}
const dialog = () => document.querySelector<HTMLElement>(".as-quick-view");
const facts = () =>
  [...document.querySelectorAll("dt")].map(
    (dt) => `${dt.textContent}: ${dt.nextElementSibling!.textContent!.trim()}`,
  );

// First: the code stays once it is loaded.
it("a table without a quick view loads none of its code", async () => {
  const ask = vi.spyOn(quickViewParts, "ask");
  const { cell } = await show(<AsTable cellStatus={{ customerId: () => "good" }} />);
  expect(cell(0, 1).querySelector("button")).toBeNull();
  expect(ask).not.toHaveBeenCalled();
  expect(quickViewParts.parts.value).toBeUndefined();
});

type GridProps = UseAsTableGridOptions & QuickViewRenderProps;
describe.each([
  ["page", (props: GridProps) => <AsTable {...props} />],
  ["window", (props: GridProps) => <AsWindowTable {...props} rows={6} />],
] as const)("in a %s table", (_, grid) => {
  it("a name opens the facts of its record; other cells are as before", async () => {
    const onRowClick = vi.fn();
    const { cell, press } = await show(grid({ quickView: { customerId: true }, onRowClick }));
    const name = cell(0, 1).firstElementChild as HTMLElement;
    expect([name.tagName, name.className, name.getAttribute("aria-haspopup")]).toEqual([
      "BUTTON",
      "as-cell-ref-btn",
      "dialog",
    ]);
    expect(name.textContent).toBe("Harbour Lane (1)");
    expect(cell(0, 1).getAttribute("role")).toBe("gridcell");
    expect(cell(0, 1).hasAttribute("data-as-name-box")).toBe(true);
    expect(name.querySelector("[data-as-name]")).not.toBeNull();
    // Its product is a key, too, but the page did not ask.
    expect(cell(0, 2).querySelector("button")).toBeNull();

    await press(0, 1);
    expect(name.getAttribute("aria-expanded")).toBe("true");
    const title = document.getElementById(dialog()!.getAttribute("aria-labelledby")!)!;
    expect(title.textContent).toBe("Harbour Lane");
    expect(dialog()!.querySelector(".as-quick-view-description")!.textContent).toBe("Design");
    expect(facts()).toEqual(["City: Hamburg", "Open amount: €312.00"]);
    expect(dialog()!.querySelector("a")).toBeNull();
    expect(document.activeElement).toBe(dialog());
    expect(onRowClick).not.toHaveBeenCalled();

    await click(dialog()!.querySelector<HTMLElement>(".as-quick-view-close")!);
    expect(dialog()).toBeNull();
    expect(name.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(name);
    await click(cell(0, 1));
    expect(onRowClick).toHaveBeenCalledOnce();
  });

  it("another name changes it; an empty value and a missing record", async () => {
    const { cell, press } = await show(
      grid({ quickView: { customerId: true, productId: ["stock"] } }),
    );
    await press(0, 1);
    const first = dialog();
    await press(1, 1);
    expect(document.querySelectorAll(".as-quick-view")).toHaveLength(1);
    expect(dialog()).not.toBe(first);
    expect(facts()[0]).toBe("City: –");
    await press(2, 1);
    expect(dialog()!.querySelector("[role=status]")!.textContent).toBe(
      "There is nothing to show here.",
    );
    expect(document.querySelector("dl")).toBeNull();
    // No product: nothing to press.
    expect(cell(2, 2).querySelector("button")).toBeNull();
  });

  it("shows the status of the cell in the name", async () => {
    const { cell } = await show(
      grid({
        quickView: { customerId: true },
        cellStatus: { customerId: () => ({ status: "error", text: "Owes" }), id: () => "good" },
      }),
    );
    const text = cell(0, 1).querySelector<HTMLElement>("button > span")!;
    expect([text.className, text.dataset.asStatus, text.title]).toEqual([
      "as-cell-ref-text as-cell-status",
      "error",
      "Harbour Lane (1): Owes",
    ]);
    // The title has the whole name: no bubble beside it.
    expect(text.hasAttribute("data-as-name")).toBe(false);
    expect(text.querySelector("[role=img]")!.getAttribute("aria-label")).toBe("Owes");
    expect(cell(0, 0).querySelector("[data-as-status=good]")).not.toBeNull();
  });

  it("a name that is a link has a button beside it", async () => {
    const onRowClick = vi.fn();
    const quickView = { customerId: { href: "/customers/$1", name: "link" } } as const;
    const { cell, press } = await show(grid({ quickView, onRowClick }), {
      resolveHref: (path: string) => `/app${path}`,
    });
    const link = cell(0, 1).querySelector("a")!;
    expect([link.getAttribute("href"), link.textContent]).toEqual([
      "/app/customers/1",
      "Harbour Lane (1)",
    ]);
    expect(cell(0, 1).querySelector("[data-as-name]")).toBeNull();
    link.addEventListener("click", (event) => event.preventDefault());
    link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }));
    expect(onRowClick).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
    expect(cell(0, 1).querySelector("button")!.getAttribute("aria-label")).toBe(
      "Quick view of Harbour Lane (1)",
    );
    await press(0, 1);
    const open = dialog()!.querySelector("a")!;
    expect([open.getAttribute("href"), open.textContent]).toEqual([
      "/app/customers/1",
      "Open customer",
    ]);
  });

  it("the page can add to it, and show something else in place of the facts", async () => {
    const { server, press } = await show(
      grid({
        quickView: { customerId: { href: "/customers/$1" } },
        renderQuickViewContent: ({ record }) => <b>{record?.name as string}</b>,
        renderQuickViewFooter: ({ record, row }) => (
          <i>{`${String(record!.id)} of ${String(row.id)}`}</i>
        ),
      }),
    );
    server.close();
    await press(0, 1);
    // The link works while it loads; what needs the record waits for it.
    expect(dialog()!.querySelector("a")).not.toBeNull();
    expect(dialog()!.querySelector("i")).toBeNull();
    server.open();
    await settled();
    expect(dialog()!.querySelector("b")!.textContent).toBe("Harbour Lane");
    expect(dialog()!.querySelector("i")!.textContent).toBe("1 of 10");
    expect(document.querySelector("dl")).toBeNull();
  });

  it("closes with the row it stands beside, not with a new version of it", async () => {
    const table = grid({ quickView: { customerId: true } });
    const { press, again } = await show(table);
    await press(0, 1);
    await again(table, { rows: orders.map((row) => ({ ...row })) });
    expect(dialog()).not.toBeNull();
    await again(table, { rows: orders.slice(1) });
    expect(dialog()).toBeNull();
  });

  it("follows the prop: off, and on again", async () => {
    const { cell, again } = await show(grid({ quickView: { customerId: true } }));
    expect(cell(0, 1).querySelector("button")).not.toBeNull();
    await again(grid({ quickView: { customerId: null } }));
    expect(cell(0, 1).innerHTML).toBe("Harbour Lane (1)");
    await again(grid({ quickView: { customerId: true } }));
    expect(cell(0, 1).querySelector("button")).not.toBeNull();
  });

  it("an own window in place of ours", async () => {
    function Own() {
      const { content, close } = useAsQuickView();
      return content && <aside onClick={close}>{content.title}</aside>;
    }
    const { press } = await show(grid({ quickView: { customerId: true } }), {
      controls: { quickView: Own },
    });
    await press(0, 1);
    const own = document.querySelector("aside")!;
    expect(own.textContent).toBe("Harbour Lane");
    expect(dialog()).toBeNull();
    await click(own);
    expect(document.querySelector("aside")).toBeNull();
  });
});

it("says that a record could not be loaded, and asks again", async () => {
  const { server, press } = await show(<AsTable quickView={{ customerId: true }} />);
  server.status = 503;
  await press(0, 1);
  const status = dialog()!.querySelector("[role=status]")!;
  expect(status.textContent).toContain("This could not be loaded.");
  server.status = 200;
  const again = status.querySelector("button")!;
  again.focus();
  await click(again);
  await settled();
  expect(facts()).toHaveLength(2);
  expect(document.activeElement).toBe(dialog());
});

it("a table of one's own: the cells ask by a hook, the window stands where the page says", async () => {
  function Name({ row, column }: { row: AsRow; column: ColumnDef }) {
    const { isOffered, buttonProps } = useAsQuickViewName(row, column);
    return <li>{isOffered ? <button {...buttonProps}>facts</button> : "none"}</li>;
  }
  const quickView = { customerId: ["phone"] };
  function Own() {
    const columns = useTableRenderer({ select: "none", quickView });
    const rows = useTableState((state) => state.results);
    return (
      <>
        <ul>
          {rows.flatMap((row) =>
            columns
              .slice(1, 3)
              .map((column) => <Name key={row.id + column.path} row={row} column={column} />),
          )}
        </ul>
        <AsQuickView />
      </>
    );
  }
  await show(<Own />);
  const items = [...document.querySelectorAll("li")];
  expect(items.map((item) => item.textContent).slice(0, 2)).toEqual(["facts", "none"]);
  await click(items[0]!.querySelector("button")!);
  await settled();
  expect(facts()).toEqual(["Phone: 118"]);
});

describe("AsFacts", () => {
  const type = QvCustomer as unknown as TAtscriptAnnotatedType;

  it("works without a table: the marked fields, or those named", async () => {
    const row = { city: "Hamburg", currency: "EUR", openAmount: "5", phone: "" };
    const { rerender } = await render(<AsFacts type={type} row={row} />);
    expect(facts()).toEqual(["City: Hamburg", "Open amount: €5.00"]);
    await rerender(<AsFacts type={type} row={row} fields={["phone"]} />);
    expect(facts()).toEqual(["Phone: –"]);
  });

  it("shows the names while the record is on its way", async () => {
    const { container } = await render(<AsFacts type={type} row={null} loading className="own" />);
    const list = container.querySelector("dl")!;
    expect([list.className, list.getAttribute("aria-busy")]).toEqual(["as-facts own", "true"]);
    expect(list.querySelectorAll(".as-facts-bar")).toHaveLength(2);
  });
});
