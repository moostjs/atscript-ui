import { startTransition, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { Client } from "@atscript/db-client";
import type { ClientFactory, ColumnDef } from "@atscript/ui";
import type { ColumnFilterType, FilterCondition } from "@atscript/ui-table";
import {
  AsFilterInput,
  AsFilters,
  AsTable,
  AsTableActions,
  AsTableRoot,
  AsWindowTable,
  createDefaultCellTypes,
  useTable,
  useTableUrlQuery,
  type AsTableHandle,
  type AsTableRootProps,
  type UseTableOptions,
} from "../index";
import { touch } from "../../../ui-core/src/__tests__/dom-helpers";
import { coreOf } from "../hooks/table-handle";
import { button, click, press, render, settle, type } from "./helpers";
import { products, server } from "./server";
import { Delivery } from "./fixtures/deliveries.as";
import { Maker } from "./fixtures/products.as";

afterEach(() => vi.restoreAllMocks());
const types = createDefaultCellTypes();

/** A page with a table, and the table's handle. */
async function page(
  api: ReturnType<typeof server>,
  children: AsTableRootProps["children"],
  options: UseTableOptions = {},
  controls?: AsTableRootProps["controls"],
) {
  let table!: AsTableHandle;
  function Page() {
    const own = useTable({ url: api.url, clientFactory: api.clientFactory, limit: 5, ...options });
    table = own;
    return (
      <AsTableRoot table={own} types={types} controls={controls}>
        {children}
      </AsTableRoot>
    );
  }
  const view = await render(<Page />);
  return { ...view, table };
}

/** A dialog is loaded when it is needed first. */
const dialog = (role = "dialog") =>
  vi.waitFor(() => {
    const found = document.querySelector<HTMLElement>(`[role=${role}]`);
    if (!found) throw new Error(`There is no ${role}.`);
    return found;
  });

describe("the menu of a column", () => {
  it("is not rendered before it is opened, goes to its first entry by key, and gives the focus back", async () => {
    const { container, table } = await page(server(), <AsTable />);
    expect(document.querySelector("[role=menu]")).toBeNull();
    const header = container.querySelector<HTMLElement>(".as-th-btn")!;
    header.focus();
    press(header, "ArrowDown");
    await settle();
    const items = [...document.querySelectorAll("[role=menuitem]")];
    expect(
      items.map((item) => item.querySelector(".as-column-menu-item-hint")!.textContent),
    ).toEqual(["A", "D", "F", "T", "H"]);
    expect(document.activeElement).toBe(items[0]);
    press(document.activeElement!, "Escape");
    await settle();
    expect(document.querySelector("[role=menu]")).toBeNull();
    expect(document.activeElement).toBe(header);
    // Its first letter does an entry.
    await click(header);
    press(document.activeElement!, "d");
    await settle();
    expect(table.getState().sorters).toEqual([{ field: "name", direction: "desc" }]);
    expect(container.querySelector("th")!.getAttribute("aria-sort")).toBe("descending");
  });
});

describe("the settings", () => {
  it("are loaded when they are opened, and written by Apply alone", async () => {
    const { container, table } = await page(server(), <AsTable />);
    table.showConfigDialog("columns");
    const settings = await dialog();
    await settle();
    const options = [...settings.querySelectorAll("[role=option]")];
    expect(options.map((o) => o.getAttribute("aria-selected"))).toEqual(Array(4).fill("true"));
    await click(options[1]);
    expect(table.getState().columnNames).toHaveLength(4);
    await click(button(settings, "Apply"));
    expect(table.getState().columnNames).toEqual(["name", "status", "tags"]);
    expect(container.querySelectorAll("th[data-column-path]")).toHaveLength(3);
    expect(document.querySelector("[role=dialog]")).toBeNull();
  });
});

it("a pointer drags the rows of the settings by their grips", async () => {
  const { table } = await page(server(), <AsTable />);
  table.showConfigDialog("columns");
  const settings = await dialog();
  await settle();
  const list = settings.querySelector("[role=listbox]")!;
  expect(list.getAttribute("aria-label")).toBe("Columns");
  const rows = () => [...list.querySelectorAll("[role=option]")];
  const order = () => rows().map((row) => row.textContent);
  const before = order();
  const marks = () =>
    [".as-orderable-list-item-dragging", ".as-orderable-list-drop-indicator"].map(
      (mark) => list.querySelectorAll(mark).length,
    );
  list.getBoundingClientRect = () => new DOMRect(0, 0, 100, 80);
  async function send(type: string, y: number, on: EventTarget = window) {
    // The rows change places on the page.
    for (const [at, row] of rows().entries()) {
      row.getBoundingClientRect = () => new DOMRect(0, at * 20, 100, 20);
    }
    const init = { bubbles: true, cancelable: true, isPrimary: true, clientX: 5, clientY: y };
    on.dispatchEvent(new PointerEvent(type, init));
    await settle();
  }
  const grip = (row: number) => rows()[row]!.querySelector(".as-orderable-list-grip")!;
  await send("pointerdown", 10, grip(0));
  await send("pointermove", 45);
  expect(marks()).toEqual([1, 1]);
  await send("pointermove", 75);
  expect(marks()).toEqual([1, 0]);
  expect(list.querySelectorAll(".as-orderable-list-drop-indicator-end")).toHaveLength(1);
  await send("pointermove", 45);
  await send("pointerup", 45);
  expect(marks()).toEqual([0, 0]);
  expect(order()).toEqual([before[1], before[0], before[2], before[3]]);
  await send("pointerdown", 30, grip(1));
  await send("pointermove", 5);
  await send("pointercancel", 5);
  expect(marks()).toEqual([0, 0]);
  expect(order()).toEqual([before[1], before[0], before[2], before[3]]);
  await send("pointerdown", 30, grip(1));
  await send("pointerup", 5);
  await send("pointermove", 5);
  expect(order()).toEqual([before[1], before[0], before[2], before[3]]);
  await send("pointerdown", 30, grip(1));
  await send("pointermove", 5);
  await send("pointerup", 5);
  expect(order()).toEqual(before);

  // The click that ends a drag ticks nothing, wherever it is; every other one on the grip does.
  const ticked = () => rows().map((row) => row.getAttribute("aria-selected") === "true");
  const was = ticked();
  const clickOn = (part: Element) =>
    part.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
  for (const end of ["pointerup", "pointercancel"]) {
    await send("pointerdown", 10, grip(0));
    await send("pointermove", 15);
    window.dispatchEvent(new PointerEvent(end, { isPrimary: true, clientX: 5, clientY: 15 }));
    if (end === "pointerup") clickOn(rows()[1]!);
    await settle();
    expect(ticked(), end).toEqual(was);
    clickOn(grip(0));
    await settle();
    expect(ticked(), end).toEqual(was.with(0, !was[0]));
    clickOn(grip(0));
    await settle();
  }
  expect([order(), ticked()]).toEqual([before, was]);
});

it("Clear all empties the list of the sorters too", async () => {
  const { table } = await page(server(), <AsTable />, {
    defaultSorters: [{ field: "price", direction: "desc" }],
  });
  table.showConfigDialog("sorters");
  const settings = await dialog();
  await settle();
  const chosen = () =>
    [...settings.querySelectorAll("[role=option][aria-selected=true]")].map(
      (option) => option.querySelector(".as-orderable-list-item-label")!.textContent,
    );
  expect(chosen()).toEqual(["Price"]);
  await click(button(settings, "Clear all"));
  expect(chosen()).toEqual([]);
  await click(settings.querySelectorAll("[role=option]")[1]);
  await click(button(settings, "Apply"));
  expect(table.getState().sorters).toEqual([{ field: "name", direction: "asc" }]);
});

describe("a filter field", () => {
  const status = (container: Element) =>
    container.querySelector<HTMLInputElement>(".as-filter-field-search")!;

  it("lists the options of its column, picks with Enter, and takes chips with Backspace", async () => {
    const api = server();
    const { container, table } = await page(api, <AsFilters />, {
      defaultFilterFields: ["status"],
    });
    const input = status(container);
    input.focus();
    await settle();
    const list = container.querySelector("[role=listbox]")!;
    expect(input.getAttribute("aria-controls")).toBe(list.id);
    expect([...list.children].map((o) => o.getAttribute("role"))).toEqual(["option", "option"]);
    press(input, "Enter");
    await settle();
    expect(table.getState().filters).toEqual({ status: [{ type: "eq", value: ["on"] }] });
    expect(container.querySelector(".as-filter-field-chip")!.textContent).toBe("On sale");
    await click(list.children[1]);
    expect(container.querySelectorAll(".as-filter-field-chip")).toHaveLength(2);
    press(input, "Backspace");
    await settle();
    expect(table.getState().filters.status).toHaveLength(1);
    await click(list.children[1]);
    press(input, "Backspace", { ctrlKey: true, repeat: true });
    await settle();
    expect(table.getState().filters.status).toHaveLength(2);
    press(input, "Backspace", { ctrlKey: true });
    await settle();
    expect(table.getState().filters.status).toBeUndefined();
  });

  it.each(["status", "price"])("%s: a press beside the chips is one on the input", async (path) => {
    const { container, table } = await page(server(), <AsFilters />, {
      defaultFilterFields: [path],
      defaultFilters: { [path]: [{ type: "eq", value: [path === "price" ? 5 : "on"] }] },
    });
    const input = status(container);
    const isOpen = () => !!document.querySelector("[role=listbox]");
    const find = (part: string) =>
      container.querySelector<HTMLElement>(`.as-filter-field-${part}`)!;
    for (const part of ["chips", "input"]) {
      await click(find(part));
      expect([document.activeElement === input, isOpen()], part).toEqual([true, path === "status"]);
      press(input, "Escape");
      input.blur();
      await settle();
    }

    // The click that ends a drag of the chips.
    const send = (type: string, clientX: number) =>
      find("chip-text").dispatchEvent(
        new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 1, clientX }),
      );
    send("pointerdown", 50);
    send("pointermove", 20);
    send("pointerup", 20);
    find("chips").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    await settle();
    expect([document.activeElement === input, isOpen()]).toEqual([false, false]);

    // The browser gives the click of a finger to the closest button: it was on the chip beside the ×.
    touch(find("chip-remove"), find("chip-text"));
    find("chip-remove").dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }),
    );
    await settle();
    expect([document.activeElement === input, isOpen()]).toEqual([true, path === "status"]);
    expect(table.getState().filters[path]).toHaveLength(1);
    press(input, "Escape");

    // A press on a chip leaves the focus where it is: nothing moves before the click.
    input.focus();
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    find("chip-remove").dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    await click(find("chip-remove"));
    expect(document.activeElement).toBe(input);
    expect(table.getState().filters[path]).toBeUndefined();
  });

  it("keeps the list after a pick, and empties the input", async () => {
    const { container, table } = await page(server(), <AsFilters />, {
      defaultFilterFields: ["status"],
    });
    const input = status(container);
    const listed = () =>
      [...container.querySelectorAll("[role=option]")].map((o) => o.textContent!.trim());
    input.focus();
    await settle();
    await type(input, "sale");
    expect(listed()).toEqual(["On sale"]);
    press(input, "Enter");
    await settle();
    expect([input.value, listed()]).toEqual(["", ["On sale"]]);
    press(input, "Enter");
    await settle();
    expect(table.getState().filters.status).toBeUndefined();
    // Opened again, it lists all.
    press(input, "Escape");
    await settle();
    await click(input);
    expect(listed()).toHaveLength(2);
  });

  it("takes an operator that is typed", async () => {
    const { container, table } = await page(server(), <AsFilters />, {
      defaultFilterFields: ["price"],
    });
    const input = status(container);
    await type(input, ">5");
    press(input, "Enter");
    await settle();
    expect(table.getState().filters.price).toEqual([{ type: "gt", value: [5] }]);
    expect(input.value).toBe("");
  });

  it("opens the filter dialog with F4, which edits a copy", async () => {
    const { container, table } = await page(server(), <AsFilters />, {
      defaultFilterFields: ["name"],
    });
    const input = status(container);
    input.focus();
    press(input, "F4");
    const filter = await dialog();
    await settle();
    await type(filter.querySelector<HTMLInputElement>("input.as-filter-input")!, "bolt");
    expect(table.getState().filters.name).toBeUndefined();
    expect(filter.querySelector(".as-filter-dialog-chip")!.textContent).toContain("bolt");
    await click(button(filter, "Apply"));
    await settle();
    expect(table.getState().filters.name).toEqual([{ type: "contains", value: ["bolt"] }]);
    expect(document.activeElement).toBe(input);
  });

  it("a day on a server without ranges: 'on' alone, and the shortcuts of one day", async () => {
    const api = server([], [], Delivery as unknown as TAtscriptAnnotatedType);
    const meta = await api.meta();
    Object.assign(meta.fields.due!, { filterOps: ["$eq", "$in"] });
    api.meta.mockResolvedValue(meta);
    const { table } = await page(api, <AsFilters />, { defaultFilterFields: ["due"] });
    table.openFilterDialog(table.getState().allColumns.find((c) => c.path === "due")!);
    const filter = await dialog();
    await settle();
    const texts = (selector: string) =>
      [...filter.querySelectorAll(selector)].map((el) => el.textContent!.trim());
    expect(texts(".as-filter-condition-select option")).toEqual(["on"]);
    expect(filter.querySelector(".as-filter-condition-select + .as-select-caret")).not.toBeNull();
    expect(texts(".as-filter-shortcut-btn")).toEqual(["Today", "Yesterday"]);
    await click(button(filter, "Today"));
    await click(button(filter, "Apply"));
    await settle();
    expect(table.buildQuery().filter).toEqual({
      due: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
    // How a date is written goes once there is a chip, for which it has no room.
    const input = document.querySelector<HTMLInputElement>(".as-filter-field-search")!;
    expect(input.placeholder).toBe("");
    table.removeFieldFilter("due");
    await settle();
    expect(input.placeholder).toBe("YYYY-MM-DD");
  });

  // The next key replaces a number: typed into 403, 405 gave 403405.
  it("selects a number by the focus and the first click, a text and a date not", async () => {
    const boxes = async (
      column: Partial<ColumnDef>,
      condition: FilterCondition,
      filterType: ColumnFilterType,
    ) => {
      const { container } = await page(
        server(),
        <AsFilterInput
          column={{ path: "total", label: "Total", ...column } as ColumnDef}
          condition={condition}
          filterType={filterType}
          onChange={() => {}}
        />,
      );
      return [...container.querySelectorAll("input")].map((input) => {
        const select = vi.spyOn(input, "select");
        input.focus();
        const click = new MouseEvent("mouseup", { bubbles: true, cancelable: true });
        input.dispatchEvent(click);
        // The browser drops the selection after a `mouseup` that is not prevented.
        return select.mock.calls.length > 0 && click.defaultPrevented;
      });
    };
    for (const valueKind of ["number", "integer", "decimal", "long"] as const) {
      const column = { type: "number", valueKind };
      expect(await boxes(column, { type: "eq", value: ["403"] }, "number")).toEqual([true]);
      const range: FilterCondition = { type: "bw", value: ["403", "500"] };
      expect(await boxes(column, range, "number")).toEqual([true, true]);
    }
    expect(await boxes({ type: "text" }, { type: "eq", value: ["403"] }, "text")).toEqual([false]);
    const day: FilterCondition = { type: "eq", value: ["2026-01-01"] };
    expect(await boxes({ type: "text", valueKind: "date" }, day, "date")).toEqual([false]);
  });

  it("lists the values in the dialog as a table to pick from", async () => {
    const { table } = await page(server(), <AsFilters />, { defaultFilterFields: ["status"] });
    table.openFilterDialog(table.getState().allColumns.find((c) => c.path === "status")!);
    const filter = await dialog();
    await settle();
    expect(filter.querySelectorAll("[role=tab]")).toHaveLength(2);
    expect(filter.querySelector("[role=grid]")).not.toBeNull();
  });
});

describe("a window table", () => {
  it("renders and loads the rows in view", async () => {
    const api = server(products(500));
    const { container, table } = await page(api, <AsWindowTable rows={8} />, { blockSize: 100 });
    // Nothing is laid out here, so what would be measured is set.
    table.set({ topIndex: 0 });
    expect(container.querySelector(".as-window-row-pool")).not.toBeNull();
    const rows = container.querySelectorAll("tbody tr");
    expect(rows.length).toBeLessThan(20);
    expect(table.getState().totalCount).toBe(500);
  });
});

describe("actions", () => {
  const actions = [
    {
      name: "retire",
      label: "Retire",
      level: "row",
      processor: "backend",
      value: "retire",
      promptText: "Retire $1?",
    },
  ] as never;

  it("ask before they run, and say nothing to the app when that is refused", async () => {
    const onAction = vi.fn();
    const { container, table } = await page(
      server(undefined, actions),
      <>
        <AsTableActions />
        <AsTable select="multi" rowActionsColumn="last" />
      </>,
      { onAction },
    );
    await click(container.querySelector("tbody tr:nth-child(2)"));
    expect(table.getState().selectedCount).toBe(1);
    await click(container.querySelector(".as-table-actions-btn"));
    const question = await dialog("alertdialog");
    expect(question.textContent).toContain("Retire p1?");
    await click(button(question, "Cancel"));
    await vi.waitFor(() => expect(document.querySelector("[role=alertdialog]")).toBeNull());
    expect(onAction).not.toHaveBeenCalled();
    expect(coreOf(table).state.confirmDisplay.value).toBeNull();
  });

  // WHY: the client puts the seconds into an entry of `errors`, so that list is not empty.
  it("tell above the button of their form when the server asks to come back later, at no field", async () => {
    const api = server(undefined, [
      {
        name: "retire",
        label: "Retire",
        level: "row",
        processor: "backend",
        value: "retire",
        inputForm: "Maker",
      },
    ] as never);
    const fetch = async () =>
      new Response('{"error":"busy"}', { status: 503, headers: { "Retry-After": "5" } });
    const busy = new Client("/", { fetch });
    const { meta, pages } = api;
    const client = { meta, pages, getActionForm: async () => Maker, action: () => busy.query() };
    const clientFactory = (() => client) as unknown as ClientFactory;
    const { table } = await page({ ...api, clientFactory }, <AsTable />);
    const [action] = table.getState().tableDef!.actions.row;
    void table.actions.trigger(action!, { row: table.getState().results[0]! });
    const form = await dialog();
    await vi.waitFor(() => expect(form.querySelector("input")).not.toBeNull());
    for (const input of form.querySelectorAll("input")) await type(input, "a");
    await click(form.querySelector("[type=submit]"));
    await vi.waitFor(() =>
      expect(form.querySelector(".as-form-error")?.textContent).toContain("HTTP 503"),
    );
    expect(form.querySelector("[aria-invalid=true]")).toBeNull();
  });

  it.each(["prompt", "form"])("do not run without a dialog, and say so: %s", async (kind) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const api = server(undefined, [
      {
        name: "retire",
        label: "Retire",
        level: "row",
        processor: "backend",
        value: "retire",
        ...(kind === "form" ? { inputForm: "RetireInput" } : { promptText: "Retire?" }),
      },
    ] as never);
    const onAction = vi.fn();
    const none = { confirmDialog: null, actionFormDialog: null };
    const { table } = await page(api, <AsTable />, { onAction }, none);
    const [action] = table.getState().tableDef!.actions.row;
    const row = table.getState().results[0]!;
    expect(await table.actions.trigger(action!, { row })).toBeUndefined();
    expect(onAction).not.toHaveBeenCalled();
    expect(warn.mock.calls.map(([said]) => String(said).split(",")[0])).toEqual([
      kind === "form"
        ? '[atscript-ui] The form of the action "retire" is not shown'
        : '[atscript-ui] The question "Retire?" is not shown',
    ]);
  });
});

it("the toolbar holds to `rowActions` for several selected rows too", async () => {
  const bulk = (name: string) => ({
    name,
    label: name,
    level: "rows",
    processor: "backend",
    value: name,
  });
  const { container } = await page(
    server(undefined, [bulk("retire"), bulk("archive")] as never),
    <>
      <AsTableActions />
      <AsTable select="multi" />
    </>,
    { rowActions: { exclude: ["archive"], overrides: { retire: { label: "Put away" } } } },
  );
  await click(container.querySelector("tbody tr:nth-child(1)"));
  await click(container.querySelector("tbody tr:nth-child(2)"));
  expect(container.querySelector(".as-table-actions-btn")!.textContent).toBe("Put away");
  expect(container.querySelector(".as-table-actions-more")).toBeNull();
});

describe("an action that is not available", () => {
  const retire = { name: "retire", label: "Retire", processor: "backend", value: "retire" };
  const NO = "On sale";
  const rows = (allowed: boolean) =>
    products(5).map((row) => ({
      ...row,
      $actions: allowed ? ["retire"] : [],
      $disabledReasons: allowed ? {} : { retire: NO },
    }));
  const menu = () => document.querySelector("[role=menu]");

  it("says why in a menu at the button of its row, with the mouse and by key", async () => {
    const given = rows(false);
    const { container, table } = await page(
      server(given, [{ ...retire, level: "row" }] as never),
      <AsTable select="multi" rowActionsColumn="last" />,
    );
    const button = container.querySelector<HTMLElement>("tbody tr .as-row-actions-btn")!;
    expect(button.getAttribute("aria-label")).toBe(`Retire, ${NO}`);
    expect(button.getAttribute("aria-haspopup")).toBe("menu");
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    await settle();
    expect(menu()!.textContent).toBe(`Retire${NO}`);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    await settle();
    expect(menu()).toBeNull();
    expect(table.getState().selectedCount).toBe(0);

    button.focus();
    await click(button);
    expect(document.activeElement).toBe(menu()!.querySelector("[role=menuitem]"));
    press(document.activeElement!, "Escape");
    await settle();
    expect(document.activeElement).toBe(button);

    // Available by now: the same button, with the focus, and the menu does not come back later.
    await click(button);
    given.splice(0, 5, ...rows(true));
    table.query();
    await settle();
    expect(menu()).toBeNull();
    expect(container.querySelector("tbody tr .as-row-actions-btn")).toBe(button);
    expect(button.hasAttribute("aria-haspopup")).toBe(false);
    given.splice(0, 5, ...rows(false));
    table.query();
    await settle();
    expect(menu()).toBeNull();
    expect(button.getAttribute("aria-haspopup")).toBe("menu");
  });

  it("says why at the button of the toolbar", async () => {
    const { container } = await page(
      server(rows(false), [{ ...retire, level: "rows" }] as never),
      <>
        <AsTableActions />
        <AsTable select="multi" />
      </>,
    );
    await click(container.querySelector("tbody tr"));
    await click(container.querySelector(".as-table-actions-btn"));
    expect(menu()!.querySelector(".as-table-actions-menu-item-reason")!.textContent).toBe(NO);
  });
});

// WHY: both stood only in a `title`, which a finger and most screen readers do not get.
describe("what cannot be changed says so", () => {
  it("a sorter of the page is marked as locked in the settings", async () => {
    const { table } = await page(server(), <AsTable />, {
      forceSorters: [{ field: "price", direction: "asc" }],
    });
    table.showConfigDialog("sorters");
    const options = [...(await dialog()).querySelectorAll("[role=option]")];
    const locked = options.filter((option) => option.textContent!.includes("Locked"));
    expect(
      locked.map((o) => o.querySelector(".as-orderable-list-item-label")!.textContent),
    ).toEqual(["Price"]);
  });

  it("a row that cannot be selected has the reason for its cell, and its checkbox takes the focus", async () => {
    const { container } = await page(
      server(),
      <AsTable select="multi" rowSelectable={(_, { index }) => (index ? "On sale" : true)} />,
    );
    const [free, blocked] = [...container.querySelectorAll<HTMLElement>("tbody .as-td-select")];
    const [first, second] = [free!, blocked!].map((td) => td.querySelector("[role=checkbox]")!);
    expect(free!.hasAttribute("data-reason")).toBe(false);
    expect(first!.getAttribute("tabindex")).toBe("0");
    expect(blocked!.dataset.reason).toBe("On sale");
    expect(second!.getAttribute("tabindex")).toBe("-1");
    expect(second!.getAttribute("aria-label")).toBe("Select row, On sale");
  });
});

describe("the address", () => {
  it("restores the table, follows its changes and Back, and keeps the keys of the page", async () => {
    const api = server();
    let go!: (search: string) => void;
    let address = "?tab=2&$sort=-price&name=Product 1";
    function Page() {
      const [search, setSearch] = useState(address);
      address = search;
      go = setSearch;
      const urlQuery = useTableUrlQuery({ search, replace: setSearch });
      return (
        <AsTableRoot url={api.url} clientFactory={api.clientFactory} limit={5} {...urlQuery}>
          {(state) => (
            <>
              <output>{state.sorters.map((s) => `${s.field} ${s.direction}`).join()}</output>
              <AsTable />
            </>
          )}
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    const sorted = () => container.querySelector("output")!.textContent;
    expect(sorted()).toBe("price desc");
    expect(api.pages).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(api.pages.mock.calls[0]![0])).toContain("Product 1");
    await click(container.querySelector(".as-th-btn"));
    await click(document.querySelector("[role=menuitem]"));
    expect(sorted()).toBe("name asc");
    expect(address).toContain("$sort=name");
    expect(address).toContain("tab=2");
    go("?tab=2&$sort=-price&name=Product 1");
    await settle();
    expect(sorted()).toBe("price desc");
  });
});

it("a key of the address that is the page's own is its scope: another one asks once, for page 1", async () => {
  const api = server();
  let setSearch!: (next: string) => void;
  let address = "?maker=a";
  function Page() {
    const [search, set] = useState(address);
    address = search;
    // A router renders the new address in a transition.
    setSearch = (next) => startTransition(() => set(next));
    const maker = new URLSearchParams(search).get("maker");
    const urlQuery = useTableUrlQuery(
      { search, replace: setSearch },
      { preserveKeys: (key) => key === "maker" },
    );
    const table = useTable({
      ...urlQuery,
      url: api.url,
      clientFactory: api.clientFactory,
      limit: 5,
      forceFilters: { maker } as never,
    });
    handle = table;
    return (
      <AsTableRoot table={table}>
        <AsTable />
      </AsTableRoot>
    );
  }
  let handle!: AsTableHandle;
  await render(<Page />);
  handle.set({ pagination: { page: 2, itemsPerPage: 5 } });
  await settle();
  expect(address).toContain("$skip=5");
  api.pages.mockClear();
  const params = new URLSearchParams(address);
  params.set("maker", "b");
  setSearch(`?${params}`);
  await settle();
  await settle();
  expect(api.pages.mock.calls.map(([, page]) => page)).toEqual([1]);
  expect(address).toBe("?maker=b&$snapshot");
});

it("a table of rows the app has asks nobody", async () => {
  const columns = [
    {
      path: "name",
      label: "Name",
      type: "text",
      sortable: true,
      filterable: true,
      nullable: false,
      order: 0,
    },
  ];
  const { container, rerender } = await render(
    <AsTableRoot rows={products(3)} columns={columns}>
      <AsTable />
    </AsTableRoot>,
  );
  expect(container.querySelectorAll("tbody tr")).toHaveLength(3);
  await rerender(
    <AsTableRoot rows={products(4)} columns={columns}>
      <AsTable />
    </AsTableRoot>,
  );
  expect(container.querySelectorAll("tbody tr")).toHaveLength(4);
});
