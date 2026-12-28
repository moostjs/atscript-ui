// @vitest-environment happy-dom
import { enableAutoUnmount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref, shallowRef } from "vue";
import { createColumnHandlers } from "@atscript/ui-core/table";
import AsAnalyticalTable from "../components/as-analytical-table.vue";
import AsKpis from "../components/as-kpis.vue";
import AsGroupLine from "../components/internal/as-group-line.vue";
import AsGroupSingleRow from "../components/internal/as-group-single-row.vue";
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
    expect(wrapper.get("tfoot").attributes("data-tall")).toBe("phone");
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

  it("open all at a server that is busy: the bar and the screen reader say so while it waits", async () => {
    const { wrapper } = await setup({ by: ["country", "channel"], totals: [COUNT] });
    sales.gate.fail(
      Object.assign(new Error("Busy"), { status: 429, errors: [{ params: { retryAfter: 3 } }] }),
    );
    await press(wrapper.element, "Open all");
    expect(wrapper.find(".as-grouping-bar-note").exists()).toBe(false);
    const note = () => wrapper.find(".as-grouping-bar-note");
    await vi.waitFor(() => expect(note().exists()).toBe(true), 2500);
    expect(note().text()).toBe("The server is busy, waiting…");
    expect(wrapper.get("[role=status]").text()).toBe("The server is busy, waiting…");
    sales.gate.fail(null);
    await vi.waitFor(() => expect(note().exists()).toBe(false), 2500);
    expect(wrapper.get("[role=status]").text()).toBe("");
    expect(wrapper.find("[role=alert]").exists()).toBe(false);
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
    expect(lines(wrapper)).toHaveLength(1);
    expect(lines(wrapper)[0]).toContain("Choose what to split the totals by.");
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

const headers = (wrapper: VueWrapper) => wrapper.findAll<HTMLElement>("thead th");
const headerTexts = (wrapper: VueWrapper) => headers(wrapper).map((th) => trimmed(th.element));
const menu = () => document.querySelector<HTMLElement>(".as-grouping-menu")!;
const panel = () => document.querySelector<HTMLElement>(".as-grouping-panel")!;
/** The entries of the open menu: `*` chosen, `-` not available. */
const entries = () =>
  [...menu().querySelectorAll("[role^=menuitem]")].map((el) => {
    const isChosen = el.getAttribute("aria-checked") === "true";
    return `${isChosen ? "*" : ""}${el.getAttribute("aria-disabled") === "true" ? "-" : ""}${trimmed(el)}`;
  });
/** Opens the menu of a header, presses an entry of it, and waits until it has given the focus on. */
async function choose(wrapper: VueWrapper, header: number, name: string) {
  const { element } = headers(wrapper)[header]!;
  element.querySelector("button")!.click();
  await settle();
  await press(menu(), name);
  await new Promise((resolve) => setTimeout(resolve, 5));
  await settle();
}

describe("the menus of the headers", () => {
  it("sort by a total or by the group", async () => {
    const { wrapper } = await setup({ by: ["currency"], totals: [SCORE, COUNT] });
    const sorts = () => headers(wrapper).map((th) => th.attributes("aria-sort"));
    expect(sorts()).toEqual(["ascending", undefined, undefined]);
    await choose(wrapper, 2, "Largest first");
    expect(sorts()).toEqual([undefined, undefined, "descending"]);
    expect(headers(wrapper)[2]!.find(".i-as-arrow-down").exists()).toBe(true);
    expect(lines(wrapper)[0]).toContain("EUR");
    await choose(wrapper, 2, "Smallest first");
    expect(sorts()).toEqual([undefined, undefined, "ascending"]);
    await choose(wrapper, 0, "Last to first");
    expect(sorts()).toEqual(["descending", undefined, undefined]);
    // One level: there is nothing to open.
    headers(wrapper)[0]!.get<HTMLElement>("button").element.click();
    await settle();
    expect(menu().getAttribute("aria-label")).toBe("Group");
    expect(menu().hasAttribute("aria-labelledby")).toBe(false);
    expect(entries()).toEqual(["First to last", "*Last to first"]);
  });

  it("an amount in several currencies tells why not, until there is one", async () => {
    const { wrapper, state } = await setup({ by: ["country"], totals: [REVENUE] });
    await press(headers(wrapper)[1]!.element, "Revenue");
    expect(entries().slice(0, 2)).toEqual([
      "-Largest firstFilter by one currency first",
      "-Smallest first",
    ]);
    const [first, second] = [...menu().querySelectorAll<HTMLElement>("[role=menuitemradio]")];
    expect(second!.getAttribute("aria-describedby")).toBe(first!.querySelector("[id]")!.id);
    first!.click();
    await settle();
    expect(state.grouping.value!.sort).toBeUndefined();
    expect(menu()).not.toBeNull();
    state.filters.value = { currency: [{ type: "eq", value: ["EUR"] }] };
    state.query();
    await settle();
    await press(menu(), "Largest first");
    expect(headers(wrapper)[1]!.attributes("aria-sort")).toBe("descending");
  });

  it("another function, another column, another place, and away with it", async () => {
    const { wrapper, state } = await setup({
      by: ["country", "channel"],
      totals: [REVENUE, COUNT],
    });
    const [, revenue] = headers(wrapper);
    await press(revenue!.element, "Revenue");
    expect(trimmed(menu().querySelector(".as-grouping-menu-title")!)).toBe("Revenue Sum");
    expect(entries().slice(2)).toEqual([
      "*Sum",
      "Average",
      "Minimum",
      "Maximum",
      "Count",
      "Different values",
      "Another column",
      "-Move left",
      "Move right",
      "Remove",
    ]);
    await press(menu(), "Maximum");
    expect(headerTexts(wrapper)).toEqual(["Group", "Revenue Maximum", "Rows"]);
    // The same element: it keeps the focus.
    expect(headers(wrapper)[1]!.element).toBe(revenue!.element);

    await choose(wrapper, 1, "Another column");
    expect(headerTexts(wrapper)).toHaveLength(4);
    expect(document.querySelectorAll(".as-grouping-menu")).toHaveLength(1);
    expect(entries().filter((text) => text.includes("has a column"))).toEqual([
      "-Maximumhas a column",
    ]);
    const second = headerTexts(wrapper)[2]!;
    await press(menu(), "Move right");
    // It stays open for the next step.
    expect(menu()).not.toBeNull();
    expect(headerTexts(wrapper)).toEqual(["Group", "Revenue Maximum", "Rows", second]);
    await press(menu(), "Remove");
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(state.grouping.value!.totals).toHaveLength(2);
    expect(focused()).toBe("Rows");
    expect(wrapper.findAll("[role=status]").at(-1)!.text()).toBe(`${second} removed`);

    // The number of rows has one function.
    await press(headers(wrapper)[2]!.element, "Rows");
    expect(entries().slice(2)).toEqual(["Move left", "-Move right", "Remove"]);
  });

  it("without totals the usual ones can be shown, without groups some are offered", async () => {
    const { wrapper, state } = await setup({ by: ["country"], totals: [] });
    expect(headerTexts(wrapper)).toEqual(["Group", "Show the usual totals"]);
    expect(wrapper.findAll("tbody tr")[0]!.findAll("td")).toHaveLength(1);
    await press(wrapper.element, "Show the usual totals");
    expect(state.grouping.value!.totals.length).toBeGreaterThan(0);
    expect(document.activeElement!.closest("th")).toBe(headers(wrapper)[1]!.element);

    state.grouping.value = { by: [], totals: [COUNT] };
    await settle();
    // Nothing to sort: the header of the groups is a text.
    expect(wrapper.find("thead .as-analytical-table-group button").exists()).toBe(false);
    const note = wrapper.get("tbody .as-analytical-table-note");
    expect(note.text()).toContain("Choose what to split the totals by.");
    const offers = note.findAll("button").map((el) => trimmed(el.element));
    expect(offers).toHaveLength(3);
    await press(note.element, offers[0]!);
    expect(state.grouping.value!.by).toHaveLength(1);
    expect(focused()).toBe("Group");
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
    // As high as its rows from the start.
    expect(dialog()!.className).toContain("as-group-rows-dialog-fits");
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

describe("a page with the rows of a group", () => {
  const byChannel = { by: ["channel"], totals: [COUNT] };
  const page = { open: "page", href: "/orders" };
  const withNavigate = () => {
    const navigate = vi.fn();
    const client = { ...sales.client, action: vi.fn(), _navigate: navigate };
    return { navigate, root: { clientFactory: () => client } };
  };
  const link = (wrapper: VueWrapper, name: string) =>
    wrapper
      .findAll<HTMLAnchorElement>("a[href]")
      .map((a) => a.element)
      .find((a) => trimmed(a).startsWith(name))!;

  it("is a link: a click is the app's, with a key the browser's; the filters are in it", async () => {
    const { navigate, root } = withNavigate();
    const onOpenRows = vi.fn();
    const { wrapper, state } = await setup(byChannel, {
      root,
      props: { groupRows: page, onOpenRows },
    });
    const web = () => link(wrapper, "web");
    expect(web().getAttribute("href")).toMatch(/^\/orders\?channel=web&/);
    expect(web().getAttribute("aria-haspopup")).toBeNull();
    expect(web().querySelector(".i-as-arrow-right")).not.toBeNull();
    expect(wrapper.find("tbody button").exists()).toBe(false);
    state.filters.value = { score: [{ type: "gt", value: [3] }] };
    await nextTick();
    expect(web().getAttribute("href")).toContain("score>3");

    const click = (over: MouseEventInit = {}) => {
      const event = new MouseEvent("click", { bubbles: true, cancelable: true, ...over });
      // The browser would open it.
      document.addEventListener("click", (e) => e.preventDefault(), { once: true });
      web().dispatchEvent(event);
    };
    click({ metaKey: true });
    expect([navigate.mock.calls.length, onOpenRows.mock.calls.length]).toEqual([0, 0]);
    click();
    await settle();
    expect(navigate.mock.calls).toEqual([[web().getAttribute("href")]]);
    expect(onOpenRows.mock.calls[0]![1]).toMatchObject({ filter: expect.anything() });
    expect(document.querySelector("[role=dialog]")).toBeNull();
  });

  it("the dialog in place of a link that would show other rows", async () => {
    const { wrapper } = await setup(
      { by: [{ field: "soldAt", period: "month" }], totals: [COUNT] },
      { props: { groupRows: page } },
    );
    expect(wrapper.findAll("tbody a").length).toBeGreaterThan(2);
    const empty = button(wrapper.element, "empty, show rows");
    expect(empty.getAttribute("aria-haspopup")).toBe("dialog");
    empty.click();
    await settle();
    expect(document.querySelector("[role=dialog]")).not.toBeNull();
  });

  it("the dialog has the link, and a column for the actions of a row", async () => {
    const { navigate, root } = withNavigate();
    const { wrapper } = await setup(byChannel, {
      root: { ...root, rowActions: { extra: [{ name: "print", label: "Print", onClick() {} }] } },
      props: { groupRows: { open: "dialog", href: "/orders", rowActionsColumn: "last" } },
    });
    await press(wrapper.element, "web, show rows");
    const dialog = document.querySelector("[role=dialog]")!;
    const own = dialog.querySelector<HTMLAnchorElement>("a.as-group-rows-dialog-link")!;
    expect([trimmed(own), own.getAttribute("href")]).toEqual([
      "Open as a page",
      expect.stringMatching(/^\/orders\?channel=web&/),
    ]);
    await settle();
    expect(dialog.querySelector("th[aria-label=Actions]")).not.toBeNull();
    own.click();
    await settle();
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it("the slot `rows` has the address, and its `open()` goes there; `null` opens nothing", async () => {
    const { navigate, root } = withNavigate();
    const { wrapper } = await setup(byChannel, {
      root,
      props: { groupRows: { open: "page", href: ({ row }: any) => `/own/${row.value}` } },
      slots: { rows: ({ text, href, open }: any) => h("button", { onClick: open }, text + href) },
    });
    await press(wrapper.element, "web/own/web");
    expect(navigate.mock.calls).toEqual([["/own/web"]]);
    wrapper.unmount();

    const none = await setup(byChannel, { props: { groupRows: null } });
    expect(none.wrapper.find("tbody button, tbody a").exists()).toBe(false);
  });
});

describe("the rows of a group below it", () => {
  const inside = { groupRows: "inside" };
  const byChannel = { by: ["channel"], totals: [REVENUE, COUNT] };
  const singles = (wrapper: VueWrapper) => wrapper.findAll("tr.as-group-row-line th");
  const facts = (wrapper: VueWrapper, at: number) =>
    singles(wrapper)
      [at]!.findAll(".as-group-row-fact")
      .map((fact) => fact.text());
  const dialog = () => document.querySelector<HTMLElement>("[role=dialog]");
  const status = (wrapper: VueWrapper) => wrapper.get("[role=status]").text();

  it("the first five, each number under its total; the rest in the dialog, which gives the focus back", async () => {
    const onOpenRows = vi.fn();
    const { wrapper } = await setup(byChannel, { props: { ...inside, onOpenRows } });
    const web = () => button(wrapper.element, "web");
    expect(web().getAttribute("aria-expanded")).toBe("false");
    await press(wrapper.element, "web");
    expect(web().getAttribute("aria-expanded")).toBe("true");
    const total = count((row) => row.channel === "web");
    expect(status(wrapper)).toBe(`web: 5 of ${total} rows`);
    expect(singles(wrapper)).toHaveLength(5);
    expect(facts(wrapper, 0)).toEqual(["Id: 2", "Country: FR", "Is Paid: Yes", "Customer Id: 7"]);
    // The labels are written once, and not read twice.
    expect(wrapper.findAll(".as-group-row-labels")).toHaveLength(1);
    expect(wrapper.get(".as-group-row-labels").attributes("aria-hidden")).toBe("true");
    const cells = wrapper.get("tr.as-group-row-line").findAll("td");
    expect(cells.map((cell) => cell.text())).toEqual(["$9.25", ""]);
    // Nothing opens a row here: no key stops at one.
    expect(wrapper.find(".as-group-row a, .as-group-row button").exists()).toBe(false);
    expect(onOpenRows).not.toHaveBeenCalled();

    const all = button(wrapper.element, `All ${total} rows, web`);
    expect(all.getAttribute("aria-haspopup")).toBe("dialog");
    all.focus();
    all.click();
    await settle();
    expect(onOpenRows).toHaveBeenCalledTimes(1);
    expect(trimmed(dialog()!.querySelector("p")!)).toBe(`${total} rows`);
    dialog()!.querySelector<HTMLElement>(".as-group-rows-dialog-close")!.click();
    await settle();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(document.activeElement).toBe(all);
    await press(wrapper.element, "web");
    expect(singles(wrapper)).toHaveLength(0);
  });

  it("'All rows' is a link to the page with `href`, and a text where nothing opens them", async () => {
    const root = { controls: { groupRowsDialog: null } };
    const { wrapper } = await setup(byChannel, {
      root,
      props: { groupRows: { open: "inside", href: "/orders", limit: 2, fields: ["branch"] } },
    });
    await press(wrapper.element, "shop");
    expect([singles(wrapper).length, facts(wrapper, 1)]).toEqual([2, ["Branch: Jena"]]);
    const link = wrapper.get<HTMLAnchorElement>("a.as-analytical-table-note-btn");
    expect(link.text()).toBe("All 40 rows, shop");
    expect(link.attributes("href")).toMatch(/^\/orders\?channel=shop&/);
    wrapper.unmount();

    const plain = await setup(byChannel, { root, props: inside });
    await press(plain.wrapper.element, "shop");
    expect(plain.wrapper.find("a.as-analytical-table-note-btn").exists()).toBe(false);
    expect(lines(plain.wrapper).at(-1)).toMatch(/^web/);
    expect(lines(plain.wrapper)).toContain("The first 5 of 40 rows");
  });

  it("the first text opens a row, and so does a double click", async () => {
    const onMainAction = vi.fn();
    const { wrapper } = await setup(byChannel, { root: { onMainAction }, props: inside });
    await press(wrapper.element, "web");
    const name = wrapper.get<HTMLElement>(".as-group-row button");
    expect(name.text()).toBe("Id: 2");
    await name.trigger("click");
    await name.trigger("dblclick");
    expect(onMainAction).toHaveBeenCalledTimes(1);
    expect(onMainAction.mock.calls[0]!.slice(0, 2)).toEqual([
      expect.objectContaining({ id: 2 }),
      0,
    ]);
    await wrapper.findAll("tr.as-group-row-line td")[2]!.trigger("dblclick");
    expect(onMainAction.mock.calls[1]!.slice(0, 2)).toEqual([
      expect.objectContaining({ id: 3 }),
      1,
    ]);
  });

  it("rows that could not be loaded: a line says so, and asks again", async () => {
    const { wrapper } = await setup(byChannel, { props: inside });
    const read = sales.pages.getMockImplementation()!;
    sales.pages.mockRejectedValueOnce(new Error("down"));
    await press(wrapper.element, "web");
    expect(wrapper.get("[role=alert]").text()).toContain("These rows could not be loaded.");
    sales.pages.mockImplementation(read);
    await press(wrapper.element, "Try again");
    expect(singles(wrapper)).toHaveLength(5);
    expect(focused()).toBe("web");
  });

  it("the slot `rows` has the name, and its `open()` opens them there", async () => {
    const { wrapper } = await setup(byChannel, {
      props: inside,
      slots: { rows: ({ text, open }: any) => h("button", { onClick: open }, `my ${text}`) },
    });
    await press(wrapper.element, "my web");
    expect(singles(wrapper)).toHaveLength(5);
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

describe("a row renders alone", () => {
  const inside = { groupRows: "inside" };
  const shownRows = (wrapper: VueWrapper) =>
    wrapper.findAllComponents(AsGroupSingleRow).map((one) => (one.props() as { row: object }).row);
  /** What stands in the rows is what they would render now. */
  async function expectFresh(wrapper: VueWrapper) {
    const before = wrapper.get("tbody").html();
    for (const row of wrapper.findAllComponents(AsGroupLine)) row.vm.$forceUpdate();
    for (const row of wrapper.findAllComponents(AsGroupSingleRow)) row.vm.$forceUpdate();
    await nextTick();
    expect(wrapper.get("tbody").html()).toBe(before);
  }

  it("a group that opens or closes renders no other, and a refresh with the same numbers none", async () => {
    const group = vi.fn(({ text }: any) => text);
    const { wrapper, state } = await setup(byCountry, { slots: { group } });
    const rendered = () => new Set(group.mock.calls.splice(0).map(([{ text }]) => text));
    rendered();
    await press(wrapper.element, "DE");
    expect(rendered()).toEqual(new Set(["DE", "shop", "web"]));
    await press(wrapper.element, "FR");
    expect(rendered()).toEqual(new Set(["FR", "shop", "web"]));
    await press(wrapper.element, "DE");
    expect(rendered()).toEqual(new Set(["DE"]));
    await expectFresh(wrapper);
    rendered();
    const asked = sales.aggregate.mock.calls.length;
    state.query({ silent: true });
    await settle();
    expect(sales.aggregate.mock.calls.length).toBeGreaterThan(asked);
    expect(rendered()).toEqual(new Set());
  });

  it("rows below a group stay open, and as they are, while another one opens", async () => {
    const { wrapper } = await setup(
      { by: ["channel"], totals: [REVENUE, COUNT] },
      { props: inside },
    );
    await press(wrapper.element, "web");
    const shown = lines(wrapper);
    const first = shownRows(wrapper);
    expect(first).toHaveLength(5);
    await press(wrapper.element, "shop");
    const now = shownRows(wrapper);
    expect(now).toHaveLength(10);
    expect(first.every((row) => now.includes(row))).toBe(true);
    expect(lines(wrapper)).toEqual(expect.arrayContaining(shown));
    await expectFresh(wrapper);
    await press(wrapper.element, "shop");
    expect(lines(wrapper)).toEqual(shown);
  });

  it("turned round, the groups move and render nothing", async () => {
    // As a template has it: the same function when the page around the table renders again.
    const group = Object.assign(
      vi.fn(({ text }: any) => [h("b", text)]),
      { _n: true },
    );
    const { wrapper, state } = await setup(
      { by: ["channel"], totals: [COUNT] },
      { slots: { group } },
    );
    const before = lines(wrapper);
    group.mockClear();
    state.grouping.value = { ...state.grouping.value!, sort: { direction: "desc" } };
    await settle();
    expect(lines(wrapper)).toEqual(before.toReversed());
    expect(group).not.toHaveBeenCalled();
    await expectFresh(wrapper);
  });

  it("the filter and the address of a group follow the table, also when no number changes", async () => {
    const props = { groupRows: { open: "page", href: "/orders" } };
    const rows = ({ text, filter, href }: any) => `${text} ${JSON.stringify(filter)} ${href}`;
    const own = await setup({ by: ["channel"], totals: [COUNT] }, { props, slots: { rows } });
    const link = await setup({ by: ["channel"], totals: [COUNT] }, { props });
    for (const { wrapper, state } of [own, link]) {
      const before = lines(wrapper);
      // All rows have more.
      state.filters.value = { score: [{ type: "gt", value: [-1000] }] };
      await settle();
      const numbers = (all: string[]) => all.map((line) => line.split("|").at(-1));
      expect(numbers(lines(wrapper))).toEqual(numbers(before));
      await expectFresh(wrapper);
    }
    expect(lines(own.wrapper).every((line) => line.includes("-1000"))).toBe(true);
    const links = link.wrapper.findAll("tbody a").map((a) => a.attributes("href"));
    expect(links.length).toBeGreaterThan(0);
    expect(links.every((href) => href!.includes("score>-1000"))).toBe(true);
  });

  it("follows a slot that is another function, comes or goes", async () => {
    const slots = shallowRef<Record<string, unknown>>({});
    const { wrapper } = mountSales(sales, { grouping: byCountry }, () =>
      h(AsAnalyticalTable as never, null, slots.value as never),
    );
    await settle();
    const de = () => lines(wrapper)[2];
    expect(de()).toBe("DE|24");
    slots.value = { group: ({ text }: any) => `<${text}>` };
    await nextTick();
    expect(de()).toBe("<DE>|24");
    slots.value = { group: ({ text }: any) => `(${text})`, total: ({ text }: any) => `${text} x` };
    await nextTick();
    expect(de()).toBe("(DE)|24 x");
    // One that gives nothing leaves our text.
    slots.value = { group: () => [] };
    await nextTick();
    expect(de()).toBe("DE|24");
  });
});

const send = (target: EventTarget, type: string, clientX: number) =>
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      isPrimary: true,
      pointerId: 1,
      pointerType: "mouse",
      button: type === "pointermove" ? -1 : 0,
      buttons: 1,
      clientX,
      clientY: 5,
    }),
  );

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
    expect(wrapper.findAll(".as-grouping-chip-into")).toHaveLength(1);
    await press(bar, "Sold AtMonth");
    expect(entries()).toEqual(["Day", "*Month", "Year", "One level up", "Remove"]);
    await press(menu(), "Year");
    expect(state.grouping.value!.by[1]).toEqual({ field: "soldAt", period: "year" });
    await press(bar, "Sold AtYear");
    await press(menu(), "One level up");
    expect(chips(wrapper)).toEqual(["Sold AtYear", "Country"]);
    await press(bar, "Add group");
    expect(document.activeElement).toBe(panel());
    expect(panel().getAttribute("aria-label")).toBe("Add group");
    await press(panel(), "Channel");
    expect(panel()).toBeNull();
    expect(chips(wrapper)).toEqual(["Sold AtYear", "Country", "Channel"]);

    await press(bar, "Remove Country");
    expect(chips(wrapper)).toEqual(["Sold AtYear", "Channel"]);
    expect(focused()).toBe("Channel");
    await press(bar, "Channel");
    expect(entries()).toEqual(["One level up", "Remove"]);
    await press(menu(), "Remove");
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(focused()).toBe("Sold AtYear");
    await press(bar, "Remove Sold At");
    expect(focused()).toBe("Add a group");
    expect(button(bar, "Open all")).toBeUndefined();
  });

  it("a chip dragged in front of another one", async () => {
    const { wrapper } = await setup(byCountry);
    const [first, second] = wrapper.findAll<HTMLElement>(".as-grouping-chip").map((c) => c.element);
    for (const [i, el] of [first!, second!].entries()) {
      el.getBoundingClientRect = () => new DOMRect(i * 100, 0, 90, 20);
    }
    send(second!, "pointerdown", 150);
    send(window, "pointermove", 60);
    send(window, "pointermove", 10);
    await settle();
    expect(first!.className).toContain("as-th-drop-indicator-before");
    expect(second!.className).toContain("as-th-dragging");
    send(window, "pointerup", 10);
    await settle();
    expect(chips(wrapper)).toEqual(["Channel", "Country"]);
  });

  it("the panel of the totals works at once", async () => {
    const { wrapper, state } = await setup({ by: ["country"], totals: [COUNT] });
    const bar = wrapper.get(".as-grouping-bar").element;
    await press(bar, "Totals1");
    expect(document.activeElement).toBe(panel());
    await press(panel(), "Revenue");
    expect(state.grouping.value!.totals).toEqual([COUNT, REVENUE]);
    expect(headerTexts(wrapper)).toEqual(["Group", "Rows", "Revenue"]);
    await press(panel(), "Remove Rows");
    expect(focused()).toBe("");
    expect(document.activeElement!.getAttribute("aria-label")).toBe("Remove Revenue");
    await press(panel(), "Remove Revenue");
    expect(trimmed(panel().querySelector(".as-chosen-list-empty")!)).toContain(
      "Choose what to add up.",
    );
    expect(button(bar, "Add totals")).toBeDefined();
  });

  it("on a phone: a button with the path and its panel, the totals, the settings", async () => {
    const { wrapper, state } = await setup({ by: ["country", "soldAt"], totals: [COUNT] });
    const phone = wrapper.get(".as-grouping-bar-phone");
    const buttons = phone.findAll("button").map((el) => trimmed(el.element));
    expect(buttons).toEqual(["Country › Month", "Totals1", ""]);
    await press(phone.element, "Group by: Country › Month");
    expect(panel().querySelectorAll(".as-chosen-list-item")).toHaveLength(2);
    await press(panel(), "Remove Country");
    expect(trimmed(phone.get("button").element)).toBe("Month");
    await press(phone.element, "Table Settings");
    expect(state.configDialogOpen.value).toBe(true);
    expect(state.configTab.value).toBe("groups");
  });

  it("no button for settings where the app has none", async () => {
    const { wrapper } = await setup(byCountry, { root: { controls: { configDialog: null } } });
    expect(button(wrapper.element, "Table Settings")).toBeUndefined();
  });
});

describe("a user who may see nothing to group by or to total", () => {
  it("reads so, and has no bar, no header and no key figures", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    hideMarks(sales);
    const { wrapper, state } = mountSales(sales, { grouping: byCountry }, () => [
      h(AsKpis, { tiles: [{ total: "revenue" }], compare: false }),
      h(AsAnalyticalTable),
    ]);
    await settle();
    expect(state.tableDef.value).not.toBeNull();
    expect(wrapper.text()).toBe("There are no totals to show for you here.");
    expect(wrapper.find("table, section, button").exists()).toBe(false);
  });

  it("one who has taken all away keeps the bar", async () => {
    const { wrapper } = await setup({ by: [], totals: [] });
    expect(wrapper.find(".as-grouping-bar").exists()).toBe(true);
    expect(wrapper.find("table").exists()).toBe(true);
  });
});
