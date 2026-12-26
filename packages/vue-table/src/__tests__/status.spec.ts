// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp, defineComponent, h, ref, shallowRef, type App } from "vue";
import {
  AsStatusBadge,
  AsTable,
  AsTableRoot,
  AsWindowTable,
  createDefaultCellTypes,
  resolveCellComponent,
  useTableContext,
  type CellStatusMap,
} from "../index";
import { mockColumn, rendered } from "./helpers";

type Row = Record<string, any>;
const options = ["paid", "overdue"].map((key) => ({ key, value: key, label: key.toUpperCase() }));
const COLUMNS = [
  mockColumn("id"),
  mockColumn("state", { type: "enum", options }),
  mockColumn("stock", { type: "number" }),
  mockColumn("tags", { type: "union" }),
];
const row = (id: number, more: Row = {}): Row => ({
  id: `r${id}`,
  state: "paid",
  stock: 50,
  tags: "one",
  ...more,
});
const STATUS: CellStatusMap<Row> = {
  state: ({ state }) => (state === "overdue" ? "error" : undefined),
  stock: ({ stock }) => (stock < 10 ? { status: "warning", text: "Running low" } : undefined),
};

let app: App | undefined;
/** The components that rendered again. */
const updates: unknown[] = [];
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const page = (Grid: unknown, root: () => object, grid: () => object, slots = {}) => ({
  render: () =>
    h(
      AsTableRoot as never,
      {
        columns: COLUMNS,
        types: createDefaultCellTypes(),
        rowValueFn: (r: Row) => r.id,
        ...root(),
      },
      { default: () => h(Grid as never, grid(), slots) },
    ),
});
async function mount(...args: Parameters<typeof page>) {
  app = createApp(page(...args));
  app.mixin({
    updated() {
      updates.push((this as { $options: { __name?: string } }).$options.__name);
    },
  });
  const element = document.body.appendChild(document.createElement("div"));
  app.mount(element);
  await rendered();
  const rowAt = (i: number) => element.querySelectorAll<HTMLElement>("tbody tr")[i]!;
  return { element, rowAt, cell: (i: number, j: number) => rowAt(i).children[j] as HTMLElement };
}

describe.each([
  ["page", AsTable, {}],
  ["window", AsWindowTable, { rows: 6 }],
])("the status in a %s table", (_, Grid, size) => {
  it("a choice is a badge, a number has colour and icon, others are as before", async () => {
    const rows = [row(0, { state: "overdue", stock: 3 }), row(1)];
    const { cell } = await mount(
      Grid,
      () => ({ rows }),
      () => ({ ...size, cellStatus: STATUS }),
    );
    const badge = cell(0, 1).firstElementChild as HTMLElement;
    expect(badge.className).toBe("as-status-badge");
    expect(badge.dataset.asStatus).toBe("error");
    expect(badge.textContent).toBe("OVERDUE");
    expect(badge.querySelector(".as-status-icon")!.getAttribute("aria-hidden")).toBe("true");

    const number = cell(0, 2);
    expect(number.classList.contains("as-cell-number")).toBe(true);
    expect(number.getAttribute("role")).toBe("gridcell");
    expect(number.textContent!.trim()).toBe("3");
    const low = number.firstElementChild as HTMLElement;
    expect([low.className, low.dataset.asStatus, low.title]).toEqual([
      "as-cell-status",
      "warning",
      "Running low",
    ]);
    const icon = low.querySelector(".as-status-icon")!;
    expect([icon.getAttribute("role"), icon.getAttribute("aria-label")]).toEqual([
      "img",
      "Running low",
    ]);
    // No answer.
    expect([cell(1, 1).innerHTML, cell(1, 2).textContent!.trim()]).toEqual(["PAID", "50"]);
    expect(cell(1, 2).querySelector("[data-as-status]")).toBeNull();
  });

  it("without a text the icon beside a number says the name; an empty cell shows the icon alone", async () => {
    const { cell } = await mount(
      Grid,
      () => ({ rows: [row(0), row(1, { stock: null, state: null })] }),
      () => ({ ...size, cellStatus: { stock: () => "warning", state: () => "error" } }),
    );
    const said = (i: number, j: number) =>
      cell(i, j).querySelector(".as-status-icon")!.getAttribute("aria-label");
    expect([said(0, 2), said(1, 2), said(1, 1)]).toEqual(["Warning", "Warning", "Error"]);
    expect(cell(1, 1).firstElementChild!.className).toBe("as-cell-status");
  });

  it("a list keeps its chips, an object its button, and a union shows it at a plain value", async () => {
    const rows = [row(0), row(1, { tags: ["a", "b"] }), row(2, { tags: { a: 1 } })];
    const { cell } = await mount(
      Grid,
      () => ({ rows }),
      () => ({ ...size, cellStatus: { tags: () => "info" } }),
    );
    expect(cell(0, 3).querySelector("[data-as-status=info]")!.textContent!.trim()).toBe("one");
    expect(cell(1, 3).querySelectorAll(".as-cell-chip")).toHaveLength(2);
    expect(cell(2, 3).querySelector("button")).not.toBeNull();
    for (const i of [1, 2]) expect(cell(i, 3).querySelector("[data-as-status]")).toBeNull();
  });

  it("does not touch a cell of the app, which asks for itself", async () => {
    const Own = defineComponent({
      props: ["row", "column"],
      setup(props) {
        const { state } = useTableContext();
        return () => h("td", `own ${state.cellStatus(props.row, props.column)?.text}`);
      },
    });
    const { cell } = await mount(
      Grid,
      () => ({
        rows: [row(0, { state: "overdue", stock: 3 })],
        types: { ...createDefaultCellTypes(), number: Own },
      }),
      () => ({ ...size, cellStatus: STATUS }),
      { "cell-state": ({ value }: { value: string }) => `slot ${value}` },
    );
    expect(cell(0, 1).textContent!.trim()).toBe("slot overdue");
    expect(cell(0, 2).textContent).toBe("own Running low");
  });

  it("a row says it in `data-as-status`, which `rowAttrs` cannot take", async () => {
    const { rowAt } = await mount(
      Grid,
      () => ({ rows: [row(0), row(1, { stock: 0 }), row(2, { stock: 1 })] }),
      () => ({
        ...size,
        rowAttrs: () => ({ title: "mine", "data-as-status": "mine" }),
        rowStatus: ({ stock }: Row) =>
          stock === 0 ? { status: "error", text: "Sold out" } : stock === 1 && "warning",
      }),
    );
    const said = (i: number) => [rowAt(i).dataset.asStatus, rowAt(i).title];
    expect([said(1), said(2)]).toEqual([
      ["error", "Sold out"],
      ["warning", "mine"],
    ]);
    expect(rowAt(0).title).toBe("mine");
  });

  it("a function that throws for one row leaves that one plain", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const not1 = ({ id }: Row) => {
      if (id === "r1") throw new Error("nothing of r1");
      return "good";
    };
    const { element, rowAt } = await mount(
      Grid,
      () => ({ rows: [row(0), row(1), row(2)] }),
      () => ({ ...size, cellStatus: { stock: not1 }, rowStatus: not1 }),
    );
    expect([0, 1, 2].map((i) => rowAt(i).dataset.asStatus)).toEqual(["good", undefined, "good"]);
    expect(element.querySelectorAll("td [data-as-status=good]")).toHaveLength(2);
    expect(rowAt(1).textContent).toContain("50");
    expect(logged).toHaveBeenCalledTimes(2);
  });

  it("follows the functions and what they read, and comes and goes", async () => {
    const limit = ref(10);
    const on = ref(true);
    const { element, cell } = await mount(
      Grid,
      () => ({ rows: [row(0, { stock: 20 })] }),
      () => ({
        ...size,
        cellStatus: on.value
          ? { stock: ({ stock }: Row) => (stock < limit.value ? "warning" : undefined) }
          : undefined,
        rowStatus: on.value ? ({ stock }: Row) => stock < limit.value && "error" : undefined,
      }),
    );
    const count = () => element.querySelectorAll("[data-as-status]").length;
    expect(count()).toBe(0);
    limit.value = 30;
    await rendered();
    expect(count()).toBe(2);
    on.value = false;
    await rendered();
    expect(count()).toBe(0);
    expect(cell(0, 2).textContent!.trim()).toBe("20");
  });
});

describe("how often the functions are asked", () => {
  it("each for its own column, for the rows on the page, and again only for a row that changes", async () => {
    const cellAsked = vi.fn<(row: Row) => "good">(() => "good");
    const rowAsked = vi.fn<(row: Row) => "info">(() => "info");
    const cellStatus = { stock: cellAsked };
    const rows = shallowRef(Array.from({ length: 5 }, (_, i) => row(i)));
    const others = ref(0);
    const { rowAt } = await mount(
      AsTable,
      () => ({ rows: rows.value, "data-x": others.value }),
      () => ({ select: "multi", cellStatus, rowStatus: rowAsked }),
    );
    expect([cellAsked, rowAsked].map((fn) => fn.mock.calls.length)).toEqual([5, 5]);
    // Selecting a row renders it again, another prop the table: neither changes a row.
    rowAt(1).click();
    others.value++;
    await rendered();
    expect([cellAsked, rowAsked].map((fn) => fn.mock.calls.length)).toEqual([5, 5]);
    const next = rows.value.with(3, row(3, { stock: 7 }));
    rows.value = next;
    await rendered();
    expect(cellAsked.mock.calls.slice(5).map(([one]) => one.stock)).toEqual([7]);
    expect(rowAsked.mock.calls.slice(5).map(([one]) => one.stock)).toEqual([7]);
  });

  it("a new object at each render asks again, and renders no row for the same answers", async () => {
    const count = ref(0);
    const rows = [row(0), row(1)];
    const { element } = await mount(
      AsTable,
      () => ({ rows }),
      () => ({
        "data-count": count.value,
        cellStatus: { stock: () => ({ status: "good", text: "Fine" }) },
        rowStatus: () => "good",
      }),
    );
    const before = element.querySelector("td [data-as-status]");
    updates.length = 0;
    count.value++;
    await rendered();
    expect(updates).toContain("as-table");
    expect(element.querySelector("td [data-as-status]")).toBe(before);
    expect(updates).not.toContain("as-table-row");
    expect(updates).not.toContain("as-cell-status");
  });
});

it("`resolveCellComponent` gives a cell with the status to a table of the app's own markup", () => {
  const types = createDefaultCellTypes();
  const state = { cellStatusMap: shallowRef(STATUS), quickViewMap: shallowRef() } as never;
  const [id, , stock] = COLUMNS;
  expect(resolveCellComponent(stock!, { types } as never)).toBe(types.number);
  expect(resolveCellComponent(id!, { types, state } as never)).toBe(types.text);
  expect(resolveCellComponent(stock!, { types, state } as never)).not.toBe(types.number);
});

describe("<AsStatusBadge>", () => {
  function show(props: object, word?: string) {
    app = createApp({
      render: () => h(AsStatusBadge as never, props, word && { default: () => word }),
    });
    const element = document.body.appendChild(document.createElement("div"));
    app.mount(element);
    const badge = element.firstElementChild as HTMLElement;
    const icon = badge.querySelector(".as-status-icon")!;
    return { badge, icon };
  }

  it("shows a word with the status, outside a table", () => {
    const { badge, icon } = show({ status: "error", id: "x" }, "Overdue");
    expect([badge.className, badge.dataset.asStatus, badge.id]).toEqual([
      "as-status-badge",
      "error",
      "x",
    ]);
    expect([badge.textContent, badge.title]).toEqual(["Overdue", ""]);
    expect(icon.getAttribute("aria-hidden")).toBe("true");
  });

  it("the text is the tooltip and what a screen reader says", () => {
    const { badge, icon } = show({ status: "warning", text: "Since Monday" }, "Late");
    expect([badge.textContent, badge.title]).toEqual(["Late", "Since Monday"]);
    expect(icon.getAttribute("aria-label")).toBe("Since Monday");
  });

  it.each([
    [{ status: "info", text: "New" }, "New"],
    [{ status: "info" }, "Information"],
  ])("without a word shows the text, else the name: %j", (props, said) => {
    const { badge, icon } = show(props);
    expect(badge.textContent).toBe(said);
    expect(icon.getAttribute("aria-hidden")).toBe("true");
  });
});
