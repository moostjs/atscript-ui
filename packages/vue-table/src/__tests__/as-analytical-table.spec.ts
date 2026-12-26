// @vitest-environment happy-dom
import { enableAutoUnmount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";
import { createColumnHandlers } from "@atscript/ui-core/table";
import AsAnalyticalTable from "../components/as-analytical-table.vue";
import AsNumbers from "../components/as-numbers.vue";
import AsTableRoot from "../components/as-table-root.vue";
import type { ReactiveTableState, TAsTableControls } from "../types";
import {
  cleanUp,
  hideMarks,
  mountSales,
  openSalesClient,
  saleRowsOfTest,
  settle,
  type SalesClient,
} from "./totals-helpers";

afterEach(cleanUp);
enableAutoUnmount(afterEach);
let sales: SalesClient;
beforeEach(async () => {
  sales = await openSalesClient();
});

const COUNT = { fn: "count" as const, field: "*" };
const REVENUE = { fn: "sum" as const, field: "revenue" };
const SCORE = { fn: "sum" as const, field: "score" };
const byCountry = { by: ["country", "channel"], totals: [COUNT] };

interface Given {
  root?: Record<string, unknown>;
  props?: Record<string, unknown>;
  slots?: Record<string, unknown>;
}
async function setup(grouping: object, { root, props, slots }: Given = {}) {
  const table = mountSales(sales, { grouping, ...root }, () =>
    h(AsAnalyticalTable as never, props as never, slots as never),
  );
  await settle();
  return table;
}

const trimmed = (el: Element) => el.textContent!.replace(/\s+/g, " ").trim();
/** Each row of the body: its cells, `|` between them. */
const lines = (wrapper: VueWrapper) =>
  wrapper.findAll("tbody tr").map((tr) => [...tr.element.children].map(trimmed).join("|"));
const button = (root: ParentNode, name: string) =>
  [...root.querySelectorAll<HTMLElement>("button, [role^=menuitem], [role=option]")].find(
    (el) => el.getAttribute("aria-label") === name || trimmed(el) === name,
  )!;
async function press(root: ParentNode, name: string) {
  const el = button(root, name);
  el.focus();
  el.click();
  await settle();
}
const focused = () => trimmed(document.activeElement!);
const count = (fits: (row: Record<string, any>) => boolean) => saleRowsOfTest.filter(fits).length;

describe("the groups", () => {
  it("open level by level; the row header says the path, the last level opens its rows", async () => {
    const { wrapper } = await setup(byCountry);
    expect(lines(wrapper)).toEqual(["empty|24", "(empty text)|24", "DE|24", "FR|24", "NL|24"]);
    expect(wrapper.get("tfoot").text()).toBe("Total120");
    expect(wrapper.get("table").attributes("aria-label")).toBe("Groups");
    expect(wrapper.get("table").attributes("aria-busy")).toBeUndefined();
    const first = wrapper.get("tbody tr");
    expect(first.classes()).toEqual(["as-analytical-table-row-top"]);
    expect(first.find(".as-analytical-table-group-empty").exists()).toBe(true);
    expect(first.get("th").attributes("scope")).toBe("row");

    const de = button(wrapper.element, "DE");
    expect(de.getAttribute("aria-expanded")).toBe("false");
    sales.gate.close();
    await press(wrapper.element, "DE");
    expect(de.getAttribute("aria-expanded")).toBe("true");
    expect(de.getAttribute("aria-busy")).toBe("true");
    expect(de.querySelector(".i-as-loading")).not.toBeNull();
    expect(lines(wrapper)).toHaveLength(5);
    sales.gate.open();
    await settle();
    const web = count((r) => r.country === "DE" && r.channel === "web");
    expect(lines(wrapper).slice(2, 5)).toEqual([
      "DE|24",
      `DE / shop, show rows|${24 - web}`,
      `DE / web, show rows|${web}`,
    ]);
    const shop = wrapper.findAll("tbody tr")[3]!;
    expect(shop.attributes("style")).toContain("--as-group-level: 1");
    expect(shop.classes()).toEqual([]);
    expect(shop.get("button").attributes()).toMatchObject({ "aria-haspopup": "dialog" });
    expect(shop.get("button").attributes("aria-expanded")).toBeUndefined();
    expect(wrapper.get("[role=status]").text()).toBe("DE: 2 groups");
    await press(wrapper.element, "DE");
    expect(lines(wrapper)).toHaveLength(5);
  });

  it("each cell has a line per currency; a number without one has one line", async () => {
    const { wrapper } = await setup({ by: ["isPaid"], totals: [REVENUE, COUNT] });
    const cells = wrapper
      .findAll("tbody tr")
      .map((tr) =>
        tr.findAll("td").map((td) => td.findAll(".as-analytical-table-line").map((l) => l.text())),
      );
    expect(cells).toEqual([
      [[expect.stringContaining("€"), expect.stringContaining("¥")], ["60"]],
      [[expect.stringContaining("€"), expect.stringContaining("$")], ["60"]],
    ]);
    expect(wrapper.get("tfoot").attributes("data-tall")).toBeUndefined();
    expect(wrapper.findAll("tfoot td")[0]!.findAll("span")).toHaveLength(3);
  });

  it("more groups: the first new one takes the focus, unless the user has moved on", async () => {
    const { wrapper } = await setup(
      { by: ["customerId"], totals: [COUNT] },
      { props: { pageSize: 5 } },
    );
    expect(lines(wrapper).slice(5)).toEqual(["More groups"]);
    await press(wrapper.element, "More groups");
    expect(lines(wrapper)).toHaveLength(11);
    expect(document.activeElement).toBe(wrapper.findAll("tbody button")[5]!.element);
    sales.gate.close();
    await press(wrapper.element, "More groups");
    expect(button(wrapper.element, "More groups").getAttribute("aria-busy")).toBe("true");
    wrapper.get<HTMLElement>("thead button").element.focus();
    sales.gate.open();
    await settle();
    expect(lines(wrapper)).toHaveLength(13);
    expect(focused()).toBe("Group");
  });

  it("a level that failed says so in its place; Try again goes to the group", async () => {
    const { wrapper } = await setup(byCountry);
    sales.gate.fail(new Error("down"));
    await press(wrapper.element, "FR");
    const alert = wrapper.get("[role=alert]");
    expect(alert.text()).toContain("These groups could not be loaded.");
    expect(alert.get("span[title]").attributes("title")).toBe("down");
    sales.gate.fail(null);
    sales.gate.close();
    await press(wrapper.element, "Try again");
    expect(focused()).toBe("FR");
    sales.gate.open();
    await settle();
    expect(lines(wrapper)).toHaveLength(7);
  });

  it("open all, close all, and the note when it stops at its limit", async () => {
    const by = ["customerId", { field: "soldAt", period: "day" }, "channel"];
    const { wrapper } = await setup({ by, totals: [COUNT] }, { props: { pageSize: 100 } });
    await press(wrapper.element, "Open all");
    const text = "Opened the first 100 groups. Press Open all again for more.";
    expect(wrapper.get(".as-grouping-bar-note").text()).toBe(text);
    expect(wrapper.get("[role=status]").text()).toBe(text);
    await press(wrapper.element, "Open all");
    expect(wrapper.find(".as-grouping-bar-note").exists()).toBe(false);
    expect(wrapper.findAll("[aria-expanded=false].as-analytical-table-group-label")).toEqual([]);
    await press(wrapper.element, "Close all");
    expect(lines(wrapper)).toHaveLength(13);
  });
});

describe("the states", () => {
  it("skeleton rows first; the old ones below an overlay while new numbers come", async () => {
    sales.gate.close();
    const { wrapper, state } = await setup(byCountry);
    const skeleton = wrapper.findAll("tbody tr.as-window-skeleton-row[aria-hidden=true]");
    expect(skeleton).toHaveLength(5);
    expect(skeleton[0]!.findAll("td")).toHaveLength(2);
    expect((skeleton[0]!.element as HTMLElement).style.animationDelay).toMatch(/^-\d/);
    expect(wrapper.find("tfoot").exists()).toBe(false);
    expect(wrapper.find(".as-table-query-overlay").exists()).toBe(false);
    sales.gate.open();
    await settle();
    expect(wrapper.find(".as-window-skeleton-row").exists()).toBe(false);

    sales.gate.close();
    state.query();
    await settle();
    expect(wrapper.get("table").attributes("aria-busy")).toBe("true");
    expect(wrapper.find(".as-table-query-overlay").exists()).toBe(true);
    expect(lines(wrapper)).toHaveLength(5);
    sales.gate.open();
    await settle();
    expect(wrapper.find(".as-table-query-overlay").exists()).toBe(false);
  });

  it("failed: the block with the error, and Retry goes to the first group", async () => {
    sales.gate.fail(new Error("down"));
    const { wrapper } = await setup(byCountry);
    expect(wrapper.get(".as-table-error").text()).toContain("down");
    expect(lines(wrapper)).toEqual([]);
    expect(wrapper.find("tfoot").exists()).toBe(false);
    sales.gate.fail(null);
    await press(wrapper.element, "Retry");
    expect(wrapper.find(".as-table-error").exists()).toBe(false);
    expect(focused()).toBe("empty");
  });

  it("no data: the empty block, whose button clears the filters", async () => {
    const { wrapper, state } = await setup(byCountry, {
      root: { filters: { country: [{ type: "eq", value: ["XX"] }] } },
    });
    expect(lines(wrapper)).toEqual([]);
    expect(wrapper.find("tfoot").exists()).toBe(false);
    await press(wrapper.get(".as-table-empty").element, "Clear filters");
    state.query();
    await settle();
    expect(lines(wrapper)).toHaveLength(5);
  });

  it("no group chosen: only the line of totals; nothing chosen at all: nothing", async () => {
    const { wrapper, state } = await setup({ by: [], totals: [COUNT] });
    expect(lines(wrapper)).toEqual([]);
    expect(wrapper.get("tfoot").text()).toBe("Total120");
    expect(wrapper.find(".as-table-empty").exists()).toBe(false);
    state.grouping.value = { by: [], totals: [] };
    await settle();
    expect(wrapper.find("tfoot").exists()).toBe(false);
    expect(wrapper.find(".as-table-empty").exists()).toBe(false);
  });

  it("a /meta that fails is told in the table", async () => {
    sales.meta.mockRejectedValueOnce(new Error("no meta"));
    const { wrapper } = await setup(byCountry);
    expect(wrapper.get(".as-table-error").text()).toContain("no meta");
    expect(wrapper.find(".as-window-skeleton-row").exists()).toBe(false);
  });

  it("goes away and comes back", async () => {
    const isShown = ref(true);
    const { wrapper, state } = mountSales(sales, { grouping: byCountry }, () =>
      isShown.value ? h(AsAnalyticalTable) : h("i"),
    );
    await settle();
    const asked = sales.aggregate.mock.calls.length;
    isShown.value = false;
    await settle();
    state.query();
    await settle();
    expect(sales.aggregate).toHaveBeenCalledTimes(asked);
    isShown.value = true;
    await settle();
    expect(lines(wrapper)).toHaveLength(5);
  });
});

describe("sorting", () => {
  it("a total the largest first, then the other way; the group by its name", async () => {
    const { wrapper } = await setup({ by: ["currency"], totals: [SCORE, COUNT] });
    const sorts = () => wrapper.findAll("thead th").map((th) => th.attributes("aria-sort"));
    expect(sorts()).toEqual(["ascending", undefined, undefined]);
    await press(wrapper.get("thead").element, "Rows");
    expect(sorts()).toEqual([undefined, undefined, "descending"]);
    expect(lines(wrapper)[0]).toContain("EUR");
    await press(wrapper.get("thead").element, "Rows");
    expect(sorts()).toEqual([undefined, undefined, "ascending"]);
    await press(wrapper.get("thead").element, "Group");
    expect(sorts()).toEqual(["ascending", undefined, undefined]);
    await press(wrapper.get("thead").element, "Group");
    expect(sorts()[0]).toBe("descending");
    expect(wrapper.findAll("thead .as-th-sort-idle")).toHaveLength(2);
  });

  it("an amount in several currencies tells why not, until there is one", async () => {
    const { wrapper, state } = await setup({ by: ["country"], totals: [REVENUE] });
    const header = () => wrapper.findAll<HTMLElement>("thead button")[1]!;
    expect(header().attributes()).toMatchObject({
      "aria-disabled": "true",
      "aria-label": "Revenue, Filter by one currency first",
      "aria-haspopup": "menu",
      "aria-expanded": "false",
    });
    header().element.focus();
    header().element.click();
    await settle();
    expect(header().attributes("aria-expanded")).toBe("true");
    const item = document.querySelector(".as-row-actions-menu [role=menuitem]")!;
    expect(trimmed(item)).toBe("Sort by RevenueFilter by one currency first");
    expect(state.grouping.value!.sort).toBeUndefined();
    state.filters.value = { currency: [{ type: "eq", value: ["EUR"] }] };
    state.query();
    await settle();
    expect(header().attributes("aria-disabled")).toBeUndefined();
    header().element.click();
    await settle();
    expect(wrapper.findAll("thead th")[1]!.attributes("aria-sort")).toBe("descending");
  });
});

describe("the rows of a group", () => {
  const open = async (wrapper: VueWrapper, group: string, name: string) => {
    await press(wrapper.element, group);
    await press(wrapper.element, `${group} / ${name}, show rows`);
  };
  const dialog = () => document.querySelector<HTMLElement>("[role=dialog]");

  it("a table of their own, with the search, the columns and the order; as many as the group has", async () => {
    const onOpenRows = vi.fn();
    const { wrapper, state } = await setup(byCountry, {
      root: {
        filters: { score: [{ type: "gt", value: [3] }] },
        columnNames: ["score", "id"],
        sorters: [{ field: "score", direction: "desc" }],
        forceFilters: { currency: { $in: ["EUR", "USD"] } },
      },
      props: { onOpenRows },
    });
    state.searchTerm.value = "tea";
    state.query();
    await settle();
    await open(wrapper, "DE", "web");
    const expected = count(
      (r) => r.country === "DE" && r.channel === "web" && r.score > 3 && r.currency !== "JPY",
    );
    expect(lines(wrapper)).toContain(`DE / web, show rows|${expected}`);
    expect(trimmed(dialog()!.querySelector("h2")!)).toBe("DE / web");
    expect(trimmed(dialog()!.querySelector("p")!)).toBe(`${expected} rows`);
    const [query] = sales.pages.mock.calls.at(-1)! as unknown as [
      { controls: Record<string, unknown> },
    ];
    expect(query.controls).toMatchObject({ $search: "tea", $sort: { score: -1 } });
    const heads = [...dialog()!.querySelectorAll("thead th .as-th-label")].map(trimmed);
    expect(heads).toEqual(["Score", "Id"]);
    // The endpoint is known: nobody asks for its /meta again.
    expect(sales.meta).toHaveBeenCalledTimes(1);
    const [row, filter] = onOpenRows.mock.calls[0]!;
    expect(row).toMatchObject({ pathText: "DE / web" });
    expect(filter).toMatchObject({ search: "tea", filter: expect.anything() });

    dialog()!.querySelector<HTMLElement>(".as-group-rows-dialog-close")!.click();
    await settle();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(dialog()).toBeNull();
    expect(focused()).toBe("DE / web, show rows");
    // The table around it is as it was.
    expect(state.columnNames.value).toEqual(["score", "id"]);
  });

  it("its search stays when its filters are cleared", async () => {
    const { wrapper, state } = await setup(byCountry);
    state.searchTerm.value = "tea";
    state.query();
    await settle();
    await open(wrapper, "DE", "web");
    const inner = wrapper.findAllComponents(AsTableRoot).at(-1)!.vm as unknown as {
      state: ReactiveTableState;
    };
    const { onClearFilters } = createColumnHandlers(inner.state);
    onClearFilters();
    inner.state.query();
    await settle();
    expect(sales.pages.mock.lastCall![0]).toMatchObject({ controls: { $search: "tea" } });
  });

  it("a dialog of the app gets the group; `null` leaves the event alone", async () => {
    const Own = defineComponent({
      props: ["row", "filter", "open"],
      emits: ["update:open", "closeAutoFocus"],
      setup: (props) => () => h("em", `${props.row.pathText} ${props.open}`),
    });
    const controls: TAsTableControls = { groupRowsDialog: Own };
    const own = await setup(byCountry, { root: { controls } });
    await open(own.wrapper, "DE", "web");
    expect(own.wrapper.get("em").text()).toBe("DE / web true");
    own.wrapper.unmount();

    const onOpenRows = vi.fn();
    const root = { controls: { groupRowsDialog: null } };
    const off = await setup(byCountry, { root, props: { onOpenRows } });
    await press(off.wrapper.element, "DE");
    const rowButton = button(off.wrapper.element, "DE / web, show rows");
    expect(rowButton.getAttribute("aria-haspopup")).toBeNull();
    rowButton.click();
    await settle();
    expect(onOpenRows).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeNull();
    off.wrapper.unmount();

    const none = await setup(byCountry, { root });
    await press(none.wrapper.element, "DE");
    const last = none.wrapper.findAll("tbody tr")[3]!;
    expect(last.find("button").exists()).toBe(false);
    expect(last.get("div.as-analytical-table-group-label").text()).toBe("DE / shop");
  });
});

describe("the slots", () => {
  it("group, total, rows and empty", async () => {
    const { wrapper } = await setup(byCountry, {
      slots: {
        group: ({ row, text }: any) => `<${text} ${row.level}>`,
        total: ({ row, total, text, entry }: any) =>
          `${row ? "" : "all "}${total.fn} ${text} ${typeof entry.value}`,
        rows: ({ text, filter, open }: any) =>
          h("button", { onClick: open }, `${text} ${Object.keys(filter).join()}`),
      },
    });
    expect(lines(wrapper)[2]).toBe("<DE 0>|count 24 number");
    expect(wrapper.get("tfoot td").text()).toBe("all count 120 number");
    await press(wrapper.element, "<DE 0>");
    expect(lines(wrapper)[3]).toMatch(/^shop filter\|/);
    await press(wrapper.element, "shop filter");
    expect(document.querySelector("[role=dialog]")).not.toBeNull();
  });

  it("empty in place of the block", async () => {
    const { wrapper } = await setup(byCountry, {
      root: { forceFilters: { country: "XX" } },
      slots: { empty: ({ hasActiveFilters }: any) => `nothing ${hasActiveFilters}` },
    });
    expect(wrapper.get(".as-table-empty").text()).toBe("nothing false");
  });
});

describe("the bar", () => {
  const chips = (wrapper: VueWrapper) =>
    wrapper.findAll(".as-grouping-chip").map((chip) => trimmed(chip.element));

  it("off with `bar: false`", async () => {
    const { wrapper } = await setup(byCountry, { props: { bar: false, label: "Sales" } });
    expect(wrapper.find(".as-grouping-bar").exists()).toBe(false);
    expect(wrapper.get("table").attributes("aria-label")).toBe("Sales");
  });

  it("another period, another place, a level more and less", async () => {
    const { wrapper, state } = await setup({ by: ["country", "soldAt"], totals: [COUNT] });
    const bar = wrapper.get(".as-grouping-bar").element;
    expect(chips(wrapper)).toEqual(["Country", "Sold AtMonth"]);
    await press(bar, "Sold AtMonth");
    const menu = () => document.querySelector(".as-grouping-menu")!;
    const checks = () =>
      [...menu().querySelectorAll("[role=menuitemradio]")].map(
        (el) => `${trimmed(el)} ${el.getAttribute("aria-checked")}`,
      );
    expect(checks()).toEqual(["Day false", "Month true", "Year false"]);
    await press(menu(), "Year");
    expect(state.grouping.value!.by[1]).toEqual({ field: "soldAt", period: "year" });
    await press(bar, "Sold AtYear");
    await press(menu(), "One level up");
    expect(chips(wrapper)).toEqual(["Sold AtYear", "Country"]);
    await press(bar, "Add group");
    await press(menu(), "Channel");
    expect(chips(wrapper)).toEqual(["Sold AtYear", "Country", "Channel"]);

    await press(bar, "Remove Country");
    expect(chips(wrapper)).toEqual(["Sold AtYear", "Channel"]);
    expect(focused()).toBe("Channel");
    await press(bar, "Remove Channel");
    expect(focused()).toBe("Sold AtYear");
    await press(bar, "Remove Sold At");
    expect(document.activeElement!.getAttribute("aria-label")).toBe("Add group");
    expect(wrapper.find(".as-grouping-bar-end").exists()).toBe(false);
  });

  it("a single chip without a period has no menu", async () => {
    const { wrapper } = await setup({ by: ["country"], totals: [COUNT] });
    expect(wrapper.get(".as-grouping-chip-btn").element.tagName).toBe("SPAN");
  });

  it("a chip dragged in front of another one", async () => {
    const { wrapper } = await setup(byCountry);
    const [first, second] = wrapper.findAll(".as-grouping-chip");
    await second!.trigger("dragstart");
    first!.element.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
    await first!.trigger("dragover", { clientX: 10 });
    expect(first!.classes()).toContain("as-th-drop-indicator-before");
    await first!.trigger("drop");
    await settle();
    expect(chips(wrapper)).toEqual(["Channel", "Country"]);
  });

  it("the totals: the menu stays open and its entries where they are", async () => {
    const { wrapper, state } = await setup({ by: ["country"], totals: [COUNT] });
    const bar = wrapper.get(".as-grouping-bar").element;
    await press(bar, "Totals1");
    const items = () => [...document.querySelectorAll("[role=menuitemcheckbox]")];
    const names = items().map(trimmed);
    expect(names.slice(0, 2)).toEqual(["Rows", "Revenue"]);
    expect(items()[0]!.getAttribute("aria-checked")).toBe("true");
    (items()[1] as HTMLElement).click();
    await settle();
    expect(items().map(trimmed)).toEqual(names);
    expect(items()[1]!.getAttribute("aria-checked")).toBe("true");
    expect(state.grouping.value!.totals).toEqual([COUNT, REVENUE]);
    expect(wrapper.findAll("thead th")).toHaveLength(3);
    await press(document.querySelector(".as-grouping-menu")!, "Table Settings");
    expect(state.configDialogOpen.value).toBe(true);
    expect(state.configTab.value).toBe("groups");
  });
});

describe('the tab "Groups" of the settings', () => {
  const dialog = () => document.querySelector<HTMLElement>(".as-config-dialog-content")!;
  const options = () => [...dialog().querySelectorAll<HTMLElement>("[role=option]")];
  const tabs = () => [...dialog().querySelectorAll("[role=tab]")].map(trimmed);
  const option = (text: string) => options().find((el) => trimmed(el).includes(text))!;

  it("stands first, on a table with a grouping alone", async () => {
    const { wrapper, state } = await setup(byCountry);
    state.showConfigDialog("groups");
    await settle();
    expect(tabs()[0]).toBe("Groups 2");
    expect(tabs()).toHaveLength(4);
    wrapper.unmount();
    const plain = mountSales(sales, {}, () => []);
    await settle();
    plain.state.showConfigDialog();
    await settle();
    expect(tabs()).toHaveLength(3);
  });

  it("levels with their period, totals with their function; Apply writes them", async () => {
    const { wrapper, state } = await setup({ by: ["soldAt"], totals: [COUNT] });
    state.showConfigDialog("groups");
    await settle();
    expect(trimmed(options()[0]!)).toContain("1Sold At");
    const select = dialog().querySelector("select")!;
    expect(select.value).toBe("month");
    select.value = "year";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    option("Country").click();
    await settle();
    expect(trimmed(option("Country"))).toContain("2Country");
    expect(trimmed(dialog().querySelector(".as-config-tab-summary")!)).toContain("2 of 10 fields");
    await press(dialog(), "Totals 1");
    expect(trimmed(options()[0]!)).toBe("Rows");
    // As the state offers them, not by their labels: the first total of each field first.
    expect(trimmed(options()[1]!)).toBe("RevenueSum");
    options()[1]!.click();
    await settle();
    expect(state.grouping.value!.by).toEqual([{ field: "soldAt", period: "month" }]);
    await press(dialog(), "Apply");
    expect(state.grouping.value).toEqual({
      by: [{ field: "soldAt", period: "year" }, { field: "country" }],
      totals: [COUNT, REVENUE],
    });
    expect(wrapper.findAll(".as-grouping-chip")).toHaveLength(2);
  });

  it("a component of the app in its place", async () => {
    const Own = defineComponent({
      props: ["modelValue", "part"],
      emits: ["update:modelValue", "update:part"],
      setup: (props) => () => h("em", `${props.modelValue.by.length} ${props.part}`),
    });
    const { state } = await setup(byCountry, { root: { controls: { groupingConfig: Own } } });
    state.showConfigDialog("groups");
    await settle();
    expect(trimmed(dialog().querySelector("em")!)).toBe("2 by");
  });
});

describe("a user who may see nothing to group by or to total", () => {
  it("reads so, and has no bar, no header and no numbers", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    hideMarks(sales);
    const { wrapper, state } = mountSales(sales, { grouping: byCountry }, () => [
      h(AsNumbers),
      h(AsAnalyticalTable),
    ]);
    await settle();
    expect(state.tableDef.value).not.toBeNull();
    expect(wrapper.text()).toBe("There are no totals to show for you here.");
    expect(wrapper.find("table, dl, button").exists()).toBe(false);
  });

  it("one who has taken all away keeps the bar", async () => {
    const { wrapper } = await setup({ by: [], totals: [] });
    expect(wrapper.find(".as-grouping-bar").exists()).toBe(true);
    expect(wrapper.find("table").exists()).toBe(true);
  });
});
