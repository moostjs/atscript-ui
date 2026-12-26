// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { computed, defineComponent, h, ref } from "vue";
import type { TableGrouping } from "@atscript/ui-table";
import AsAnalyticalTable from "../components/as-analytical-table.vue";
import AsAddList from "../components/internal/as-add-list.vue";
import { cleanUp, mountSales, openSalesClient, settle, type SalesClient } from "./totals-helpers";

afterEach(cleanUp);
enableAutoUnmount(afterEach);
let sales: SalesClient;
beforeEach(async () => {
  sales = await openSalesClient();
});

const COUNT = { fn: "count" as const, field: "*" };
const REVENUE = { fn: "sum" as const, field: "revenue" };

const trimmed = (el: Element) => el.textContent!.replace(/\s+/g, " ").trim();
const all = (root: ParentNode, selector: string) => [
  ...root.querySelectorAll<HTMLElement>(selector),
];
const dialog = () => document.querySelector<HTMLElement>(".as-config-dialog-content")!;
const menu = () => document.querySelector<HTMLElement>(".as-grouping-menu")!;
const tabs = () => all(dialog(), "[role=tab]").map(trimmed);
/** The halves "Group by" and "Totals". */
const half = (at: 0 | 1) => all(dialog(), ".as-grouping-config-half")[at]!;
const items = (at: 0 | 1) => all(half(at), ".as-chosen-list-item");
const names = (at: 0 | 1) => all(half(at), ".as-chosen-list-name").map(trimmed);
const offers = (at: 0 | 1) => all(half(at), ".as-add-list-btn").map(trimmed);
const word = (item: HTMLElement) => item.querySelector<HTMLElement>(".as-stepper-word")!;
const wordOf = (item: HTMLElement) => trimmed(all(item, ".as-stepper-face")[1]!);
const labelled = (root: ParentNode, name: string) =>
  all(root, "button, [role^=menuitem]").find(
    (el) => el.getAttribute("aria-label") === name || trimmed(el) === name,
  )!;
async function press(root: ParentNode, name: string) {
  const el = labelled(root, name);
  el.focus();
  el.click();
  await settle();
}
async function key(el: HTMLElement, name: string) {
  el.focus();
  el.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
  await settle();
}

async function open(grouping: TableGrouping, root: Record<string, unknown> = {}) {
  const table = mountSales(sales, { grouping, ...root }, () => h(AsAnalyticalTable));
  await settle();
  table.state.showConfigDialog("groups");
  await settle();
  return table;
}

it("has the tabs of a table with groups; one without has those of its rows", async () => {
  const { wrapper, state } = await open({ by: [{ field: "country" }], totals: [COUNT] });
  expect(tabs()[0]).toBe("Groups and totals");
  expect(tabs()).toHaveLength(2);
  expect(tabs()[1]).toContain("Filters");
  expect(dialog().querySelector(".as-config-tab-summary")).toBeNull();
  state.showConfigDialog("columns", ["columns", "sorters"]);
  await settle();
  expect(tabs().map((tab) => tab.replace(/ \d+$/, ""))).toEqual(["Columns", "Sorters"]);
  wrapper.unmount();
  const plain = mountSales(sales, {}, () => []);
  await settle();
  plain.state.showConfigDialog();
  await settle();
  expect(tabs()).toHaveLength(3);
  expect(dialog().querySelector(".as-config-tab-summary")).not.toBeNull();
});

it("a level: its period, its place, another one, away; Apply writes them", async () => {
  const { state } = await open({
    by: [{ field: "soldAt", period: "month" }, { field: "country" }],
    totals: [COUNT],
  });
  expect(names(0)).toEqual(["Sold At", "Country"]);
  expect(all(half(0), ".as-sorter-index").map(trimmed)).toEqual(["1", "2"]);
  await press(half(0), "Sold At, Period: Month");
  expect(menu().getAttribute("aria-label")).toBe("Period");
  await press(menu(), "Year");
  expect(labelled(half(0), "Sold At, Period: Year")).toBeDefined();
  expect(offers(0).at(-1)).toBe("Sold At again");

  const grip = labelled(half(0), "Move Country: arrow up and down");
  await key(grip, "ArrowUp");
  expect(names(0)).toEqual(["Country", "Sold At"]);
  expect(document.activeElement).toBe(grip);
  // The key has moved the row and has not opened the menu, which a press does.
  expect(menu()).toBeNull();
  grip.click();
  await settle();
  const [up, down] = all(menu(), "[role=menuitem]");
  expect(up!.getAttribute("aria-disabled")).toBe("true");
  down!.click();
  await settle();
  expect(names(0)).toEqual(["Sold At", "Country"]);
  expect(up!.getAttribute("aria-disabled")).toBeNull();

  expect(state.grouping.value!.by[0]!.period).toBe("month");
  await press(dialog(), "Apply");
  expect(state.grouping.value!.by).toEqual([
    { field: "soldAt", period: "year" },
    { field: "country" },
  ]);
});

it("a total: added, stepped, chosen from the list, added again below the first", async () => {
  await open({ by: [{ field: "country" }], totals: [COUNT] });
  expect(names(1)).toEqual(["Rows"]);
  const rows = items(1)[0]!;
  expect(wordOf(rows)).toBe("Count");
  // One function: no arrows, no list.
  expect(rows.querySelector("button.as-stepper-arrow")).toBeNull();
  expect((word(rows) as HTMLButtonElement).disabled).toBe(true);
  expect(word(rows).hasAttribute("aria-haspopup")).toBe(false);

  const plus = labelled(half(1), "Revenue");
  await press(half(1), "Revenue");
  expect(names(1)).toEqual(["Rows", "Revenue"]);
  expect(items(1)[1]!.className).toContain("as-chosen-list-item-new");
  expect(items(1)[0]!.className).not.toContain("as-chosen-list-item-new");
  expect(offers(1).at(-1)).toBe("Revenue again");
  expect(document.activeElement).toBe(plus);

  const revenue = items(1)[1]!;
  expect(word(revenue).getAttribute("aria-label")).toBe("Revenue, Sum");
  expect(word(revenue).querySelector(".as-stepper-track")!.getAttribute("aria-hidden")).toBe(
    "true",
  );
  const sizes = all(revenue, ".as-stepper-size > span").map(trimmed);
  expect(sizes).toContain("Different");
  await press(revenue, "Revenue, Next function: Average");
  expect(wordOf(revenue)).toBe("Average");
  await key(word(revenue), "ArrowLeft");
  await key(word(revenue), "ArrowLeft");
  expect(wordOf(revenue)).toBe("Different");
  await key(word(revenue), "ArrowDown");
  expect(menu().getAttribute("aria-label")).toBe("Revenue Different values");
  await press(menu(), "Maximum");
  expect(wordOf(revenue)).toBe("Maximum");

  await press(half(1), "Revenue again");
  expect(names(1)).toEqual(["Rows", "Revenue", "Revenue"]);
  expect(items(1).map(wordOf)).toEqual(["Count", "Maximum", "Sum"]);
  word(items(1)[2]!).click();
  await settle();
  const taken = all(menu(), "[aria-disabled=true]");
  expect(taken.map(trimmed)).toEqual(["Maximumhas a column"]);
  taken[0]!.click();
  await settle();
  expect(menu()).not.toBeNull();
  expect(wordOf(items(1)[2]!)).toBe("Sum");
});

it("the order of the groups, and why one is not to be had", async () => {
  const { state } = await open({ by: [{ field: "country" }], totals: [REVENUE, COUNT] });
  const select = dialog().querySelector("select")!;
  const options = [...select.options];
  expect(select.labels![0]!.textContent).toBe("Sort groups by");
  expect(options.map((el) => `${trimmed(el)} ${el.disabled}`)).toEqual([
    "Group false",
    "Revenue true",
    "Rows false",
  ]);
  expect(options[1]!.title).toBe("Filter by one currency first");
  select.value = options[2]!.value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await settle();
  await press(half(0), "Descending");
  expect(labelled(half(0), "Ascending")).toBeDefined();
  await press(dialog(), "Apply");
  expect(state.grouping.value!.sort).toEqual({ total: COUNT, direction: "asc" });
});

it("empty lists say what to do; the focus follows what is taken out", async () => {
  await open({ by: [{ field: "country" }], totals: [REVENUE, COUNT] });
  await press(half(1), "Remove Revenue");
  expect(document.activeElement!.getAttribute("aria-label")).toBe("Remove Rows");
  expect(trimmed(dialog().querySelector("[role=status]")!)).toBe("Revenue removed");
  await press(half(1), "Remove Rows");
  expect(document.activeElement).toBe(half(1).querySelector(".as-add-list-btn"));
  expect(trimmed(half(1).querySelector(".as-chosen-list-empty")!)).toBe(
    "Choose what to add up.Show the usual totals",
  );
  await press(half(1), "Show the usual totals");
  expect(names(1).length).toBeGreaterThan(0);
  expect(document.activeElement!.className).toContain("as-chosen-list-btn");

  await press(half(0), "Remove Country");
  expect(trimmed(half(0).querySelector(".as-chosen-list-empty")!)).toBe(
    "Choose what to split the totals by.",
  );
  // Without groups there is nothing to sort.
  expect(dialog().querySelector("select")).toBeNull();
});

it("many fields: a search, which Escape empties before anything closes", async () => {
  const search = ref("");
  const fields = ["Price", "Parcels", "Revenue"].map((label) => ({ field: label, label }));
  const list = {
    search,
    hasSearch: ref(true),
    addable: computed(() => fields.filter(({ label }) => label.includes(search.value))),
  };
  const outside = vi.fn();
  const { element } = mount(
    defineComponent({
      setup: () => () =>
        h("div", { onKeydown: outside }, h(AsAddList, { list, label: "Add a total" } as never)),
    }),
    { attachTo: document.body },
  );
  const input = element.querySelector("input")!;
  const type = async (text: string) => {
    input.value = text;
    input.dispatchEvent(new Event("input"));
    await settle();
  };
  await type("P");
  expect(all(element, ".as-add-list-btn").map(trimmed)).toEqual(["Price", "Parcels"]);
  await type("x");
  expect(trimmed(element.querySelector(".as-add-list-none")!)).toBe("Nothing found");
  expect(element.querySelector("ul")).toBeNull();
  await key(input, "Escape");
  expect(input.value).toBe("");
  expect(outside).not.toHaveBeenCalled();
  await key(input, "Escape");
  expect(outside).toHaveBeenCalledTimes(1);
});

it("a component of the app in its place", async () => {
  const Own = defineComponent({
    props: ["modelValue"],
    emits: ["update:modelValue"],
    setup: (props) => () => h("em", props.modelValue.by.length),
  });
  await open(
    { by: [{ field: "country" }], totals: [COUNT] },
    { controls: { groupingConfig: Own } },
  );
  expect(trimmed(dialog().querySelector("em")!)).toBe("1");
});
