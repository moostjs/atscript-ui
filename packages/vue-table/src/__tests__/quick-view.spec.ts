// @vitest-environment happy-dom
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp, defineComponent, h, ref, shallowRef, type App } from "vue";
import {
  AsFacts,
  AsQuickView,
  AsTable,
  AsTableRoot,
  AsWindowTable,
  createDefaultCellTypes,
  useAsQuickView,
  useAsQuickViewName,
  useTableContext,
  useTableRenderer,
  type QuickViewContent,
  type QuickViewMap,
} from "../index";
import { quickViewParts } from "../composables/quick-view-parts";
import { rendered } from "./helpers";
import { openOrders, orders, type Row } from "../../../ui-core/src/__tests__/quick-view-helpers";
import { QvCustomer } from "../../../ui-core/src/__tests__/fixtures/quick-view.as";

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

/** The code of the quick view, the dictionaries and the records all come in turns. */
async function settle() {
  for (let i = 0; i < 6; i++) await rendered();
}

const PATHS = ["id", "customerId", "productId", "note"];

async function mount(Grid: unknown, grid: () => Row, root: () => Row = () => ({}), slots = {}) {
  const table = openOrders();
  const columns = PATHS.map((path) => table.def.columns.find((c) => c.path === path)!);
  app = createApp({
    render: () =>
      h(
        AsTableRoot as never,
        {
          columns,
          rows: orders,
          types: createDefaultCellTypes(),
          rowValueFn: (row: Row) => row.id,
          clientFactory: table.clientFactory,
          ...root(),
        },
        { default: () => h(Grid as never, grid(), slots) },
      ),
  });
  const element = document.body.appendChild(document.createElement("div"));
  app.mount(element);
  await settle();
  const cell = (i: number, j: number) =>
    element.querySelectorAll("tbody tr")[i]!.children[j] as HTMLElement;
  return { ...table, element, cell };
}
const dialog = () => document.querySelector<HTMLElement>(".as-quick-view");
const facts = () =>
  [...document.querySelectorAll("dt")].map(
    (dt) => `${dt.textContent}: ${dt.nextElementSibling!.textContent!.trim()}`,
  );

// First: the code stays once it is loaded.
it("a table without a quick view loads none of its code", async () => {
  const ask = vi.spyOn(quickViewParts, "ask");
  const { cell } = await mount(AsTable, () => ({ cellStatus: { customerId: () => "good" } }));
  expect(cell(0, 1).querySelector("button")).toBeNull();
  expect(ask).not.toHaveBeenCalled();
  expect(quickViewParts.parts.value).toBeUndefined();
});

describe.each([
  ["page", AsTable, {}],
  ["window", AsWindowTable, { rows: 6 }],
])("in a %s table", (_, Grid, size) => {
  const show = async (
    quickView: QuickViewMap,
    more: Row = {},
    slots = {},
    root: () => Row = () => ({}),
  ) => {
    const table = await mount(Grid, () => ({ ...size, quickView, ...more }), root, slots);
    // The first one loads the code, which takes as long as the machine needs.
    await vi.waitFor(() => expect(quickViewParts.parts.value).toBeDefined(), 10_000);
    await settle();
    return table;
  };

  it("a name opens the facts of its record; other cells are as before", async () => {
    const onRowClick = vi.fn();
    const { cell } = await show({ customerId: true }, { onRowClick });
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

    name.click();
    await rendered();
    expect(name.getAttribute("aria-expanded")).toBe("true");
    const title = document.getElementById(dialog()!.getAttribute("aria-labelledby")!)!;
    expect(title.textContent).toBe("Harbour Lane");
    await settle();
    expect(dialog()!.querySelector(".as-quick-view-description")!.textContent).toBe("Design");
    expect(facts()).toEqual(["City: Hamburg", "Open amount: €312.00"]);
    expect(dialog()!.querySelector("a")).toBeNull();
    expect(onRowClick).not.toHaveBeenCalled();

    dialog()!.querySelector<HTMLElement>(".as-quick-view-close")!.click();
    await rendered();
    expect(dialog()).toBeNull();
    expect(name.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(name);
    cell(0, 1).click();
    expect(onRowClick).toHaveBeenCalledOnce();
  });

  it("another name changes it; an empty value and a missing record", async () => {
    const { cell } = await show({ customerId: true, productId: ["stock"] });
    cell(0, 1).querySelector("button")!.click();
    await rendered();
    const first = dialog();
    cell(1, 1).querySelector("button")!.click();
    await settle();
    expect(document.querySelectorAll(".as-quick-view")).toHaveLength(1);
    expect(dialog()).not.toBe(first);
    expect(facts()[0]).toBe("City: –");
    cell(2, 1).querySelector("button")!.click();
    await settle();
    expect(dialog()!.querySelector("[role=status]")!.textContent!.trim()).toBe(
      "There is nothing to show here.",
    );
    expect(document.querySelector("dl")).toBeNull();
    // No product: nothing to press.
    expect(cell(2, 2).querySelector("button")).toBeNull();
  });

  it("shows the status of the cell in the name", async () => {
    const { cell } = await show(
      { customerId: true },
      { cellStatus: { customerId: () => ({ status: "error", text: "Owes" }), id: () => "good" } },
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
    const { cell } = await show(
      { customerId: { href: "/customers/$1", name: "link" } },
      { onRowClick },
      {},
      () => ({ resolveHref: (path: string) => `/app${path}` }),
    );
    const link = cell(0, 1).querySelector("a")!;
    expect([link.getAttribute("href"), link.textContent]).toEqual([
      "/app/customers/1",
      "Harbour Lane (1)",
    ]);
    expect(cell(0, 1).querySelector("[data-as-name]")).toBeNull();
    const newTab = new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true });
    link.addEventListener("click", (event) => event.preventDefault());
    link.dispatchEvent(newTab);
    expect(onRowClick).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
    const info = cell(0, 1).querySelector("button")!;
    expect(info.getAttribute("aria-label")).toBe("Quick view of Harbour Lane (1)");
    info.click();
    await settle();
    const open = dialog()!.querySelector("a")!;
    expect([open.getAttribute("href"), open.textContent]).toEqual([
      "/app/customers/1",
      "Open customer",
    ]);
  });

  it("the page can add to it, and show something else in place of the facts", async () => {
    const { cell, server } = await show(
      { customerId: { href: "/customers/$1" } },
      {},
      {
        "quick-view-content": ({ record }: QuickViewContent) => h("b", String(record?.name)),
        "quick-view-footer": ({ record, row }: QuickViewContent) =>
          h("i", `${String(record!.id)} of ${String(row.id)}`),
      },
    );
    server.close();
    cell(0, 1).querySelector("button")!.click();
    await settle();
    // The link works while it loads; what needs the record waits for it.
    expect(dialog()!.querySelector("a")).not.toBeNull();
    expect(dialog()!.querySelector("i")).toBeNull();
    server.open();
    await settle();
    expect(dialog()!.querySelector("b")!.textContent).toBe("Harbour Lane");
    expect(dialog()!.querySelector("i")!.textContent).toBe("1 of 10");
    expect(document.querySelector("dl")).toBeNull();
  });

  it("closes with the row it stands beside, not with a new version of it", async () => {
    const rows = shallowRef<Row[]>(orders);
    const { cell } = await show({ customerId: true }, {}, {}, () => ({ rows: rows.value }));
    cell(0, 1).querySelector("button")!.click();
    await settle();
    rows.value = orders.map((row) => ({ ...row }));
    await settle();
    expect(dialog()).not.toBeNull();
    rows.value = orders.slice(1);
    await settle();
    expect(dialog()).toBeNull();
  });

  it("follows the prop: off, and on again", async () => {
    const entry = ref<true | null>(true);
    const { cell } = await mount(Grid, () => ({
      ...size,
      quickView: { customerId: entry.value },
    }));
    expect(cell(0, 1).querySelector("button")).not.toBeNull();
    entry.value = null;
    await settle();
    expect(cell(0, 1).innerHTML.trim()).toBe("Harbour Lane (1)");
    entry.value = true;
    await settle();
    expect(cell(0, 1).querySelector("button")).not.toBeNull();
  });

  it("an own window, or none", async () => {
    const Own = defineComponent({
      setup() {
        const { content, close } = useAsQuickView();
        return () => content.value && h("aside", { onClick: close }, content.value.title);
      },
    });
    const controls = shallowRef<Row>({ quickView: Own });
    const { cell } = await show({ customerId: true }, {}, {}, () => ({ controls: controls.value }));
    cell(0, 1).querySelector("button")!.click();
    await settle();
    expect(document.querySelector("aside")!.textContent).toBe("Harbour Lane");
    expect(dialog()).toBeNull();
    document.querySelector<HTMLElement>("aside")!.click();
    await rendered();
    expect(document.querySelector("aside")).toBeNull();
  });
});

it("says that a record could not be loaded, and asks again", async () => {
  const { cell, server } = await mount(AsTable, () => ({ quickView: { customerId: true } }));
  server.status = 503;
  cell(0, 1).querySelector("button")!.click();
  await settle();
  const status = dialog()!.querySelector("[role=status]")!;
  expect(status.textContent).toContain("This could not be loaded.");
  server.status = 200;
  const again = status.querySelector("button")!;
  again.focus();
  again.click();
  await settle();
  expect(facts()).toHaveLength(2);
  expect(document.activeElement).toBe(dialog());
});

it("a table of one's own: the cells ask by a composable, the window stands where the page says", async () => {
  const Name = defineComponent({
    props: ["row", "column"],
    setup(props) {
      const { isOffered, buttonProps } = useAsQuickViewName(
        () => props.row,
        () => props.column,
      );
      return () => h("li", isOffered.value ? h("button", buttonProps.value, "facts") : "none");
    },
  });
  const Own = defineComponent({
    setup() {
      const { state } = useTableContext();
      useTableRenderer({ select: () => "none", quickView: () => ({ customerId: ["phone"] }) });
      return () => [
        h(
          "ul",
          state.results.value.flatMap((row) =>
            state.columns.value.slice(1, 3).map((column) => h(Name, { row, column })),
          ),
        ),
        h(AsQuickView),
      ];
    },
  });
  await mount(Own, () => ({}));
  const items = [...document.querySelectorAll("li")];
  expect(items.map((item) => item.textContent).slice(0, 2)).toEqual(["facts", "none"]);
  items[0]!.querySelector("button")!.click();
  await settle();
  expect(facts()).toEqual(["Phone: 118"]);
});

it("only the names that open or close render again", async () => {
  const renders: number[] = [];
  const Name = defineComponent({
    props: ["row", "column"],
    setup(props) {
      const { isOffered, buttonProps, linkProps } = useAsQuickViewName(
        () => props.row,
        () => props.column,
      );
      return () => {
        renders.push(props.row.id);
        const { href } = linkProps.value ?? {};
        return h("li", isOffered.value ? h("button", buttonProps.value, href) : "none");
      };
    },
  });
  const Own = defineComponent({
    setup() {
      const { state } = useTableContext();
      useTableRenderer({
        select: () => "none",
        quickView: () => ({ customerId: { name: "link" as const, href: "/customers/$1" } }),
      });
      return () =>
        state.results.value.map((row) => h(Name, { row, column: state.columns.value[1] }));
    },
  });
  await mount(Own, () => ({}));
  const buttons = [...document.querySelectorAll("li button")] as HTMLElement[];
  expect(buttons.map((button) => button.textContent)).toEqual(
    orders.map(({ customerId }) => `/customers/${customerId}`),
  );
  const pressed = async (button: HTMLElement) => {
    renders.length = 0;
    button.click();
    await settle();
    return [...renders];
  };
  const [first, second] = orders.map(({ id }) => id);
  expect(await pressed(buttons[0]!)).toEqual([first]);
  expect(buttons[0]!.getAttribute("aria-expanded")).toBe("true");
  expect(await pressed(buttons[1]!)).toEqual([first, second]);
  expect(await pressed(buttons[1]!)).toEqual([second]);
});

async function showFacts(props: Row) {
  app = createApp({ render: () => h(AsFacts, props) });
  app.mount(document.body.appendChild(document.createElement("div")));
  await rendered();
  return document.querySelector("dl")!;
}

describe("AsFacts", () => {
  const type = QvCustomer as unknown as TAtscriptAnnotatedType;

  it("works without a table: the marked fields, or those named", async () => {
    const row = { city: "Hamburg", currency: "EUR", openAmount: "5", phone: "" };
    await showFacts({ type, row });
    expect(facts()).toEqual(["City: Hamburg", "Open amount: €5.00"]);
    app!.unmount();
    await showFacts({ type, row, fields: ["phone"] });
    expect(facts()).toEqual(["Phone: –"]);
  });

  it("shows the names while the record is on its way", async () => {
    const list = await showFacts({ type, row: null, loading: true });
    expect(list.getAttribute("aria-busy")).toBe("true");
    expect(list.querySelectorAll(".as-facts-bar")).toHaveLength(2);
    expect(facts()).toEqual(["City:", "Open amount:"].map((name) => `${name} `));
  });
});
