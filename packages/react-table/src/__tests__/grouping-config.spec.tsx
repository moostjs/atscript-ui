import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AsGroupingConfigProps, UseTableOptions } from "../index";
import { AddList } from "../components/internal/add-list";
import { button, choose, click, press, render, settle, type } from "./helpers";
import { salesServer } from "./sales";
import {
  all,
  COUNT,
  dialog,
  entries,
  item,
  menu,
  page,
  pick,
  SUM,
  textOf,
  type SalesApi,
} from "./sales-page";

afterEach(() => vi.restoreAllMocks());

const settings = () => document.querySelector<HTMLElement>("[role=dialog]")!;
const tabs = () => all(settings(), "[role=tab]").map(textOf);
/** The halves "Group by" and "Totals". */
const half = (at: 0 | 1) => all(settings(), ".as-grouping-config-half")[at]!;
const rows = (at: 0 | 1) => all(half(at), ".as-chosen-list-item");
const names = (at: 0 | 1) => all(half(at), ".as-chosen-list-name").map(textOf);
const offers = (at: 0 | 1) => all(half(at), ".as-add-list-btn").map(textOf);
const word = (row: HTMLElement) => row.querySelector<HTMLButtonElement>(".as-stepper-word")!;
const wordOf = (row: HTMLElement) => textOf(all(row, ".as-stepper-face")[1]!);
const focused = () => document.activeElement!;
const pressOn = async (element: HTMLElement, key: string) => {
  element.focus();
  press(element, key);
  await settle();
};

async function open(
  grouping: UseTableOptions["defaultGrouping"],
  { api, ...options }: { api?: SalesApi } & Parameters<typeof page>[1] = {},
) {
  const { table } = await page(api ?? (await salesServer()), {
    table: { defaultGrouping: grouping },
    ...options,
  });
  table.showConfigDialog("groups");
  await dialog();
  await vi.waitFor(() => expect(settings().querySelector("[role=tabpanel] *")).not.toBeNull());
  await settle();
  return table;
}

describe("the tabs", () => {
  it("are those of a table with groups, or the ones asked for", async () => {
    const table = await open({ by: ["country"], totals: [COUNT] });
    expect(tabs()).toEqual(["Groups and totals", "Filters 0"]);
    expect(settings().querySelector(".as-config-tab-summary")).toBeNull();
    // Not in the search, which stands below what is chosen.
    expect(focused()).toBe(settings());
    press(settings(), "2", { ctrlKey: true });
    await settle();
    const active = () => textOf(settings().querySelector("[role=tab][aria-selected=true]")!);
    expect(active()).toBe("Filters 0");
    press(settings(), "1", { ctrlKey: true });
    await settle();
    expect(active()).toBe("Groups and totals");
    table.showConfigDialog("columns", ["columns", "sorters"]);
    await settle();
    expect(tabs().map((tab) => tab.replace(/ \d+$/, ""))).toEqual(["Columns", "Sorters"]);
  });

  it("have a component of the app in place of the groups; without a grouping there is none", async () => {
    function Own({ value, onChange }: AsGroupingConfigProps): ReactNode {
      return (
        <button type="button" id="less" onClick={() => onChange({ ...value, by: [] })}>
          {value.by.length}
        </button>
      );
    }
    const api = await salesServer();
    const table = await open(
      { by: ["country"], totals: [COUNT] },
      { api, controls: { groupingConfig: Own } },
    );
    expect(settings().querySelector("#less")!.textContent).toBe("1");
    await click(settings().querySelector("#less"));
    await click(button(settings(), "Apply"));
    expect(table.getState().grouping!.by).toEqual([]);
    await vi.waitFor(() => expect(settings()).toBeNull());

    vi.spyOn(console, "warn").mockImplementation(() => {});
    const plain = await page(api, { table: { defaultGrouping: undefined, queryRows: true } });
    plain.table.showConfigDialog("columns");
    await dialog();
    expect(tabs()).toHaveLength(3);
  });
});

describe("the levels", () => {
  it("have a period and a place, and Apply alone writes them", async () => {
    const table = await open({
      by: [{ field: "soldAt", period: "month" }, "country"],
      totals: [COUNT],
    });
    expect(names(0)).toEqual(["Sold at", "Country"]);
    expect(all(half(0), ".as-sorter-index").map(textOf)).toEqual(["1", "2"]);
    await click(button(half(0), "Sold at, Period: Month"));
    expect(menu().getAttribute("aria-label")).toBe("Period");
    await pick("Year");
    const period = button(half(0), "Sold at, Period: Year");
    expect(focused()).toBe(period);
    expect(offers(0).at(-1)).toBe("Sold at again");

    const grip = button(half(0), "Move Country: arrow up and down");
    await pressOn(grip, "ArrowUp");
    expect(names(0)).toEqual(["Country", "Sold at"]);
    expect(focused()).toBe(grip);
    // The key has moved the row and has not opened the menu, which a press does.
    expect(menu()).toBeNull();
    await click(grip);
    expect(entries()).toEqual(["-Move up", "Move down"]);
    await click(item("Move down"));
    expect(names(0)).toEqual(["Sold at", "Country"]);
    expect(entries()).toEqual(["Move up", "-Move down"]);
    press(menu(), "Escape");
    await settle();
    // Only the menu.
    expect(settings()).not.toBeNull();

    expect(table.getState().grouping!.by[0]!.period).toBe("month");
    await click(button(settings(), "Apply"));
    expect(table.getState().grouping!.by).toEqual([
      { field: "soldAt", period: "year" },
      { field: "country" },
    ]);
  });

  it("are sorted by one of the totals, and an order that is not to be had says why", async () => {
    const table = await open({ by: ["country"], totals: [SUM, COUNT] });
    const select = settings().querySelector("select")!;
    expect(select.labels![0]!.textContent).toBe("Sort groups by");
    const options = [...select.options];
    expect(options.map((one) => `${one.text} ${one.disabled}`)).toEqual([
      "Group false",
      "Revenue true",
      "Rows false",
    ]);
    expect(options[1]!.title).toBe("Filter by one currency first");
    await choose(select, options[2]!.value);
    await click(button(half(0), "Descending"));
    expect(button(half(0), "Ascending")).toBeDefined();
    await click(button(settings(), "Apply"));
    expect(table.getState().grouping!.sort).toEqual({ total: COUNT, direction: "asc" });
  });
});

describe("the totals", () => {
  it("are added, stepped, chosen from the list, and added again", async () => {
    await open({ by: ["country"], totals: [COUNT] });
    expect(names(1)).toEqual(["Rows"]);
    const first = rows(1)[0]!;
    expect(wordOf(first)).toBe("Count");
    // One function: no arrows, no list.
    expect(first.querySelector("button.as-stepper-arrow")).toBeNull();
    expect(word(first).disabled).toBe(true);
    expect(word(first).hasAttribute("aria-haspopup")).toBe(false);

    const plus = button(half(1), "Revenue");
    plus.focus();
    await click(plus);
    expect(names(1)).toEqual(["Rows", "Revenue"]);
    expect(rows(1).map((row) => row.className.includes("as-chosen-list-item-new"))).toEqual([
      false,
      true,
    ]);
    expect(offers(1).at(-1)).toBe("Revenue again");
    expect(focused()).toBe(plus);

    const revenue = rows(1)[1]!;
    expect(word(revenue).getAttribute("aria-label")).toBe("Revenue, Sum");
    expect(all(revenue, ".as-stepper-size > span").map(textOf)).toContain("Different");
    await click(button(revenue, "Revenue, Next function: Average"));
    expect(wordOf(revenue)).toBe("Average");
    await pressOn(word(revenue), "ArrowLeft");
    await pressOn(word(revenue), "ArrowLeft");
    expect(wordOf(revenue)).toBe("Different");
    await pressOn(word(revenue), "ArrowDown");
    expect(menu().getAttribute("aria-label")).toBe("Revenue Different values");
    await pick("Maximum");
    expect(wordOf(revenue)).toBe("Maximum");
    expect(focused()).toBe(word(revenue));

    await click(button(half(1), "Revenue again"));
    expect(names(1)).toEqual(["Rows", "Revenue", "Revenue"]);
    expect(rows(1).map(wordOf)).toEqual(["Count", "Maximum", "Sum"]);
    await click(word(rows(1)[2]!));
    expect(entries().filter((text) => text.startsWith("-"))).toEqual(["-Maximumhas a column"]);
    await click(item("Maximumhas a column"));
    expect(menu()).not.toBeNull();
    expect(wordOf(rows(1)[2]!)).toBe("Sum");
  });

  it("say what to do when there are none, and the focus follows what is taken out", async () => {
    await open({ by: ["country"], totals: [SUM, COUNT] });
    await click(button(half(1), "Remove Revenue"));
    expect(focused()).toBe(button(half(1), "Remove Rows"));
    expect(settings().querySelector("[role=status]")!.textContent).toBe("Revenue removed");
    await click(button(half(1), "Remove Rows"));
    expect(focused()).toBe(half(1).querySelector(".as-add-list-btn"));
    expect(half(1).querySelector(".as-chosen-list-empty")!.textContent).toBe(
      "Choose what to add up.Show the usual totals",
    );
    await click(button(half(1), "Show the usual totals"));
    expect(names(1).length).toBeGreaterThan(0);
    expect(focused().className).toContain("as-chosen-list-btn");

    await click(button(half(0), "Remove Country"));
    expect(half(0).querySelector(".as-chosen-list-empty")!.textContent).toBe(
      "Choose what to split the totals by.",
    );
    // Without groups there is nothing to sort.
    expect(settings().querySelector("select")).toBeNull();
  });
});

it("many fields have a search, which Escape empties before anything closes", async () => {
  const fields = ["Price", "Parcels", "Revenue"].map((label) => ({
    field: label,
    label,
    column: undefined,
    again: false,
  }));
  const outside = vi.fn();
  document.addEventListener("keydown", outside, true);
  function Fields() {
    const [search, setSearch] = useState("");
    return (
      <AddList
        list={{
          search,
          hasSearch: true,
          addable: fields.filter(({ label }) => label.includes(search)),
          set: (next) => setSearch(next.search!),
        }}
        label="Add a total"
        onAdd={() => {}}
      />
    );
  }
  const { container } = await render(<Fields />);
  const input = container.querySelector("input")!;
  await type(input, "P");
  expect(all(container, ".as-add-list-btn").map(textOf)).toEqual(["Price", "Parcels"]);
  await type(input, "Px");
  expect(container.querySelector(".as-add-list-none")!.textContent).toBe("Nothing found");
  expect(container.querySelector("ul")).toBeNull();
  await pressOn(input, "Escape");
  expect(input.value).toBe("");
  expect(outside).not.toHaveBeenCalled();
  await pressOn(input, "Escape");
  expect(outside).toHaveBeenCalledTimes(1);
  document.removeEventListener("keydown", outside, true);
});
