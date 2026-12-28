// @vitest-environment happy-dom
import type { MetaResponse } from "@atscript/ui";
import type { AggregateQuery } from "@uniqu/core";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  compile,
  createSSRApp,
  defineComponent,
  h,
  nextTick,
  ref,
  shallowRef,
  type VNode,
} from "vue";
import { renderToString } from "vue/server-renderer";
import AsAnalyticalTable from "../components/as-analytical-table.vue";
import AsChart from "../components/as-chart.vue";
import AsKpis from "../components/as-kpis.vue";
import AsTableRoot from "../components/as-table-root.vue";
import { useTableKpis } from "../composables/use-table-kpis";
import type { GroupingTotal, KpiTile, TableKpisOptions } from "../index";
import KpisPage from "./fixtures/kpis-page.vue";
import {
  cleanUp,
  hideField,
  mountSales,
  openSalesClient,
  saleRowsOfTest,
  settle,
  type SalesClient,
} from "./totals-helpers";

/** 9 October 2026, 14:40 in Berlin. */
const NOW = Date.parse("2026-10-09T12:40:00Z");
const DAY = 86_400_000;
const CURRENCIES = ["EUR", "EUR", "EUR", "USD", "JPY"];

/** A sale a day for two years; those of this year are larger. */
const ROWS = Array.from({ length: 700 }, (_, i) => ({
  ...saleRowsOfTest[0],
  id: i + 1,
  soldAt: NOW - i * DAY - 1000,
  currency: CURRENCIES[i % 5],
  country: i % 5 === 3 ? "US" : i % 2 ? "DE" : "FR",
  revenue: i < 282 ? "150" : "100",
  fee: i < 282 ? 700 : 500,
  score: i % 11,
}));

const COUNT = { fn: "count", field: "*" } as const;
const TILES: KpiTile[] = [
  { total: "revenue", better: "more" },
  { total: COUNT, label: "Sales" },
  { total: { fn: "avg", field: "score" } },
  { total: "fee", better: "less" },
];
const eq = (...values: string[]) =>
  values.map((value) => ({ type: "eq" as const, value: [value] }));

let sales: SalesClient;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  sales = await openSalesClient(ROWS);
});
afterEach(() => {
  cleanUp();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
enableAutoUnmount(afterEach);

type Slots = Record<string, (props: any) => VNode | VNode[] | string>;

async function open(
  props: Record<string, unknown> = {},
  { slots = {}, beside = () => [] }: { slots?: Slots; beside?: () => VNode[] } = {},
) {
  const isShown = ref(true);
  const given = shallowRef<Record<string, unknown>>({ tiles: TILES, compare: "year", ...props });
  const out = mountSales(sales, { grouping: {}, filters: { soldAt: eq("year") } }, () => [
    ...(isShown.value ? [h(AsKpis, given.value as never, slots)] : []),
    ...beside(),
  ]);
  await settle();
  const { wrapper, state } = out;
  /** The other parts of a page wait for more letters; here it is asked at once. */
  const load = async () => {
    state.query();
    await settle();
  };
  const filter = async (filters: Record<string, ReturnType<typeof eq>>) => {
    state.filters.value = { soldAt: eq("year"), ...filters };
    await load();
  };
  const tiles = () => wrapper.findAll(".as-kpi");
  const texts = (selector: string) => wrapper.findAll(selector).map((one) => one.text());
  const plain = (text: string) => text.replace(/\s+/gu, " ");
  const currencies = () => wrapper.findAll(".as-kpis .as-segment-btn");
  return { ...out, given, isShown, load, filter, tiles, texts, plain, currencies };
}

/** Changes what the server says it can do. */
function serverWith(change: Partial<MetaResponse>) {
  const read = sales.meta.getMockImplementation()!;
  sales.meta.mockImplementation(async () => ({ ...(await read()), ...change }));
}

const isByMonth = ({ controls }: AggregateQuery) =>
  JSON.stringify(controls.$groupBy ?? []).includes("month");

describe("<AsKpis>", () => {
  it("a tile per total: name, currency, number, change and line, and what is compared", async () => {
    const { wrapper, tiles, texts, plain } = await open();
    const section = wrapper.get("section.as-kpis");
    expect(section.attributes()).toEqual({ class: "as-kpis", "aria-label": "Key figures" });
    expect(plain(wrapper.get("p.as-kpis-period[role=status]").text())).toBe(
      "Jan 1 – Oct 9, 2026 compared with Jan 1 – Oct 9, 2025. Lines: Oct 2025 – Sep 2026.",
    );
    expect(texts(".as-kpi-name")).toEqual(["Revenue", "Sales", "Average score", "Fee"]);
    expect(texts(".as-kpi-ref")).toEqual(["EUR", "all currencies", "all currencies", "EUR"]);
    const euros = ROWS.filter((row, i) => i < 282 && row.currency === "EUR").length;
    const [first] = tiles();
    const text = first!.get(".as-kpi-amount-text").text();
    expect(text).toBe(`€${(euros * 150).toLocaleString("en-US")}`);
    expect(first!.attributes("title")).toBe(`${text}.00`);
    expect(first!.get(".as-kpi-amount").attributes("style")).toBe(
      `--as-kpi-chars: ${text.length};`,
    );
    expect(first!.get(".as-kpi-change > .as-kpi-note").text()).toMatch(/^from €[\d,]+$/u);
    expect(first!.get(".as-kpi-line").attributes("aria-hidden")).toBe("true");
    expect(first!.get(".as-chart-line").attributes("d")).toMatch(/^M/u);
    expect(first!.findAll(".as-kpi-area, .as-chart-dot")).toHaveLength(2);
    // It may be a button.
    expect(wrapper.findAll(".as-kpi :is(div, p, ul)")).toHaveLength(0);
  });

  it("`compare` missing: an error of TypeScript, and a developer reads so once", async () => {
    // @ts-expect-error `compare` is missing
    const options: TableKpisOptions = { tiles: TILES };
    expect(options.compare).toBeUndefined();

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    // The same for the component, beside four that say it.
    const { wrapper } = mountSales(sales, { grouping: {} }, () => h(KpisPage));
    await settle();
    const told = warn.mock.calls.filter(([text]) => String(text).includes("needs `compare`"));
    expect(told).toHaveLength(1);
    expect(wrapper.findAll(".as-kpi")).toHaveLength(5);
    expect(wrapper.get("button.as-kpi").text()).toBe("SCORE");
    expect(wrapper.findAll(".as-status-badge")).toHaveLength(0);
  });

  it("without `total` and its listener the tiles are no buttons", async () => {
    const { wrapper, tiles } = await open();
    expect(wrapper.findAll(".as-kpis-tiles button, .as-kpis [aria-pressed=true].as-kpi")).toEqual(
      [],
    );
    expect(tiles().map(({ element }) => element.tagName)).toEqual(Array(4).fill("DIV"));
  });

  it("a click gives back the total as the page has written it, and the chart shows it", async () => {
    const total = shallowRef<string | GroupingTotal>("revenue");
    const told = vi.fn();
    const out = await open(
      {},
      { beside: () => [h(AsChart, { by: "country", total: total.value })] },
    );
    const choose = (next: string | GroupingTotal) => {
      told(next);
      total.value = next;
      out.given.value = { ...out.given.value, total: next };
    };
    out.given.value = { ...out.given.value, total: total.value, "onUpdate:total": choose };
    await settle();
    const pressed = () => out.tiles().map((tile) => tile.attributes("aria-pressed"));
    expect(out.tiles()[0]!.attributes("type")).toBe("button");
    expect(pressed()).toEqual(["true", "false", "false", "false"]);

    await out.tiles()[2]!.trigger("click");
    await settle();
    expect(told.mock.lastCall![0]).toBe(TILES[2]!.total);
    expect(pressed()).toEqual(["false", "false", "true", "false"]);
    expect(out.wrapper.get(".as-chart-title").text()).toBe("Average score by country");
    await out.tiles()[3]!.trigger("click");
    expect(told.mock.lastCall![0]).toBe("fee");
    // The chosen one again.
    await out.tiles()[3]!.trigger("click");
    expect(told).toHaveBeenCalledTimes(2);

    // One that is no tile.
    out.given.value = { ...out.given.value, total: "weight" };
    await settle();
    expect(pressed()).toEqual(["false", "false", "false", "false"]);
  });

  it("`total` alone, and its listener alone, make buttons of them too", async () => {
    const { tiles, wrapper } = await open({ total: COUNT });
    expect(tiles().map((tile) => tile.attributes("aria-pressed"))).toEqual([
      "false",
      "true",
      "false",
      "false",
    ]);
    wrapper.unmount();
    const told = vi.fn();
    const other = await open({ "onUpdate:total": told });
    expect(other.tiles()[0]!.attributes("aria-pressed")).toBe("false");
    await other.tiles()[0]!.trigger("click");
    expect(told).toHaveBeenCalledExactlyOnceWith("revenue");
  });

  it("the first time names and three bones per tile, then the numbers, then change and line", async () => {
    sales.gate.close();
    let tell = () => {};
    const isTold = new Promise<void>((resolve) => (tell = resolve));
    const read = sales.meta.getMockImplementation()!;
    sales.meta.mockImplementation(async () => {
      await isTold;
      return read();
    });
    const { wrapper, texts, plain } = await open({ total: "fee" });
    const section = wrapper.get("section");
    expect(section.attributes("aria-busy")).toBe("true");
    // Before the table knows its fields: a tile for each, with the name that the page gives it.
    expect(texts(".as-kpi-name")).toEqual(["", "Sales", "", ""]);
    expect(wrapper.findAll(".as-kpi-bone")).toHaveLength(15);
    const elements = wrapper.findAll(".as-kpi").map(({ element }) => element);
    expect(elements.map((one) => one.getAttribute("aria-pressed"))).toEqual([
      "false",
      "false",
      "false",
      "true",
    ]);
    tell();
    await settle();
    expect(wrapper.findAll(".as-kpi").map(({ element }) => element)).toEqual(elements);
    expect(section.attributes("aria-busy")).toBe("true");
    expect(texts(".as-kpi-name")).toEqual(["Revenue", "Sales", "Average score", "Fee"]);
    for (const part of ["amount", "change", "line"]) {
      expect(wrapper.findAll(`.as-kpi-${part} > .as-kpi-bone`)).toHaveLength(4);
    }
    expect(wrapper.get(".as-kpi").attributes("title")).toBeUndefined();
    // There, so that nothing moves when it has a text.
    expect(wrapper.get(".as-kpis-period").text()).toBe("");

    // The first question has no month and no filter on last year.
    const isLater = (query: AggregateQuery) =>
      isByMonth(query) ||
      JSON.stringify(query.filter ?? {}).includes(String(Date.parse("2024-12-31T23:00:00Z")));
    sales.gate.open();
    sales.gate.close(isLater);
    await settle();
    expect(section.attributes("aria-busy")).toBeUndefined();
    sales.gate.open();
    await settle();
    expect(wrapper.find(".as-kpi-bone").exists()).toBe(false);
    expect(wrapper.findAll(".as-kpi-line path.as-chart-line")).toHaveLength(4);
    expect(plain(wrapper.get(".as-kpis-period").text())).toContain("compared with");
  });

  it("a number does not wait for its change and its line; their places stay empty", async () => {
    sales.gate.close(
      (query) =>
        isByMonth(query) ||
        JSON.stringify(query.filter ?? {}).includes(String(Date.parse("2024-12-31T23:00:00Z"))),
    );
    const { wrapper, texts } = await open();
    expect(texts(".as-kpi-amount-text")).toHaveLength(4);
    expect(wrapper.find(".as-kpi-bone").exists()).toBe(false);
    const empty = [...wrapper.findAll(".as-kpi-change"), ...wrapper.findAll(".as-kpi-line")];
    expect(empty).toHaveLength(8);
    expect(empty.every(({ element }) => element.children.length === 0)).toBe(true);
    sales.gate.open();
    await settle();
    expect(wrapper.findAll(".as-kpi-change > .as-kpi-note")).toHaveLength(4);
  });

  it("after a filter the old numbers fade until the new ones come, and a focused tile keeps it", async () => {
    const { wrapper, state, tiles, texts } = await open({ total: "revenue" });
    const old = texts(".as-kpi-amount-text");
    const element = tiles()[1]!.element as HTMLElement;
    element.focus();
    sales.gate.close();
    state.filters.value = { soldAt: eq("year"), country: eq("FR") };
    state.query();
    await settle();
    expect(wrapper.get(".as-kpis-tiles").classes()).toContain("as-kpis-busy");
    expect(wrapper.get("section").attributes("aria-busy")).toBeUndefined();
    expect(texts(".as-kpi-amount-text")).toEqual(old);
    sales.gate.open();
    await settle();
    expect(wrapper.get(".as-kpis-tiles").classes()).not.toContain("as-kpis-busy");
    expect(texts(".as-kpi-amount-text")).not.toEqual(old);
    expect(document.activeElement).toBe(element);
  });

  it("an error stands over the tiles, and “Try again” does not lose the focus", async () => {
    sales.gate.fail(new Error("no such luck"));
    const { wrapper } = await open();
    const alert = wrapper.get(".as-kpis-tiles + .as-kpis-error.as-card[role=alert]");
    expect(alert.text()).toContain("The key figures could not be loaded.");
    expect(alert.get(".as-analytical-table-note-text").attributes("title")).toBe("no such luck");
    // They keep their height.
    expect(wrapper.findAll(".as-kpi")).toHaveLength(4);
    sales.gate.fail(null);
    const button = alert.get<HTMLElement>("button");
    button.element.focus();
    await button.trigger("click");
    await settle();
    expect(wrapper.find("[role=alert]").exists()).toBe(false);
    expect(wrapper.findAll(".as-kpi-amount-text")).toHaveLength(4);
    expect(document.activeElement).toBe(wrapper.get("section").element);
  });
});

it("without the definition of the table an error, and a button that asks for it", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const read = sales.meta.getMockImplementation()!;
  sales.meta.mockRejectedValue(new Error("no such table"));
  const { wrapper } = await open();
  const alert = wrapper.get(".as-kpis-error[role=alert]");
  expect(alert.get(".as-analytical-table-note-text").attributes("title")).toBe("no such table");
  expect(wrapper.findAll(".as-kpis-tiles > .as-kpi")).toHaveLength(4);
  sales.meta.mockImplementation(read);
  await alert.get("button").trigger("click");
  await vi.waitFor(() => expect(wrapper.find("[role=alert]").exists()).toBe(false));
  await vi.waitFor(() => expect(wrapper.get(".as-kpi").text()).toMatch(/\d/u));
});

describe("the change of a tile", () => {
  const badges = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findAll(".as-kpi-change").map((one) => {
      const badge = one.find(".as-status-badge");
      if (!badge.exists()) return undefined;
      const icon = badge.find(".as-status-icon");
      return [
        badge.attributes("data-as-status"),
        icon.exists() ? icon.attributes("aria-label") : undefined,
        badge.text(),
      ];
    });

  it("good, warning, error, no change; grey and without an icon where nothing is better", async () => {
    const { wrapper } = await open({
      tiles: [
        { total: "revenue", better: "more" },
        { total: "fee", better: "less" },
        { total: "fee", better: "less", tolerance: 10 },
        { total: "revenue", status: () => "info" },
        { total: "revenue" },
      ],
    });
    const all = badges(wrapper);
    expect(all.map((one) => one?.slice(0, 2))).toEqual([
      ["good", "Good"],
      ["error", "Error"],
      ["warning", "Warning"],
      ["info", expect.any(String)],
      ["neutral", undefined],
    ]);
    for (const one of all) expect(one![2]).toMatch(/^\+[\d.]+%$/u);
  });

  it("a target in place of the comparison; without one the comparison stands there", async () => {
    const { wrapper, texts } = await open({
      compare: false,
      tiles: [
        { total: "revenue", better: "more", target: () => 1e6 },
        { total: "fee", better: "more", target: () => undefined },
      ],
    });
    expect(texts(".as-kpi-note")).toEqual(["of the target €1,000,000"]);
    const [first, second] = badges(wrapper);
    expect([first![0], first![2]]).toEqual(["error", expect.stringMatching(/^\d+(\.\d+)?%$/u)]);
    expect(second).toBeUndefined();
  });

  it("nothing is compared: empty, and the line above says why", async () => {
    const { wrapper, texts, state, load } = await open();
    state.filters.value = {};
    await load();
    expect(texts(".as-kpi-change")).toEqual(["", "", "", ""]);
    expect(wrapper.get(".as-kpis-period").text()).toContain(
      "All time. Choose a period to compare it with an earlier one.",
    );
  });
});

describe("the currencies", () => {
  it("one switch for the tiles and the charts, which have none until the tiles go", async () => {
    const { wrapper, filter, currencies, isShown, texts } = await open(
      {},
      { beside: () => [h(AsChart, { by: "country", total: "revenue" })] },
    );
    const ofChart = () => wrapper.findAll("figure .as-segment-btn");
    const group = wrapper.get(".as-kpis-head .as-segment[role=group]");
    expect(group.attributes("aria-label")).toBe("Currency");
    expect(currencies().map((one) => [one.text(), one.attributes("aria-pressed")])).toEqual([
      ["EUR", "true"],
      ["JPY", "false"],
      ["USD", "false"],
    ]);
    expect(ofChart()).toHaveLength(0);
    sales.aggregate.mockClear();
    await currencies()[2]!.trigger("click");
    await settle();
    expect(texts(".as-kpi-amount-text")[0]).toMatch(/^\$/u);
    expect(wrapper.get("[role=option]").attributes("aria-label")).toMatch(/^US: \$/u);

    // Without rows it stays in its place, and cannot be chosen.
    await filter({ country: eq("US") });
    const [euro] = currencies();
    expect([euro!.attributes("disabled"), euro!.attributes("title")]).toEqual([
      "",
      "No rows with these filters",
    ]);
    expect(currencies()[2]!.attributes("title")).toBeUndefined();

    await filter({});
    isShown.value = false;
    await settle();
    expect(ofChart()).toHaveLength(3);
  });

  it("more than five are a list", async () => {
    const many = ["EUR", "EUR", "USD", "JPY", "GBP", "CHF", "SEK"];
    sales = await openSalesClient(ROWS.map((row, i) => ({ ...row, currency: many[i % 7] })));
    const { wrapper, texts } = await open();
    const select = wrapper.get<HTMLSelectElement>("select.as-segment-select");
    expect(wrapper.find(".as-segment").exists()).toBe(false);
    expect(select.attributes("aria-label")).toBe("Currency");
    expect(select.element.value).toBe("EUR");
    expect(select.findAll("option")).toHaveLength(6);
    await select.setValue("SEK");
    await settle();
    expect(texts(".as-kpi-ref")[0]).toBe("SEK");
  });

  it("a single one: no switch, and no name for it", async () => {
    sales = await openSalesClient(ROWS.map((row) => ({ ...row, currency: "EUR" })));
    const { wrapper } = await open();
    expect(wrapper.findAll(".as-segment, select, .as-kpi-ref")).toHaveLength(0);
    expect(wrapper.findAll(".as-kpi-amount-text")).toHaveLength(4);
  });

  it("two groups of tiles with another comparison have one currency", async () => {
    const { wrapper, currencies } = await open(
      { tiles: [TILES[0]] },
      { beside: () => [h(AsKpis, { tiles: [TILES[3]!], compare: false })] },
    );
    expect(currencies()).toHaveLength(6);
    await currencies()[4]!.trigger("click");
    await settle();
    expect(wrapper.findAll(".as-kpi-ref").map((one) => one.text())).toEqual(["JPY", "JPY"]);
    const [first, second] = wrapper.findAll(".as-kpis-period").map((one) => one.text());
    expect(first).toMatch(/compared with .*2025\. Lines/u);
    expect(second).toMatch(/2026\. Lines/u);
  });
});

describe("the line of a tile", () => {
  const point = async (target: Element, type: string, clientX: number, pointerType = "mouse") => {
    target.dispatchEvent(new PointerEvent(type, { clientX, pointerType, bubbles: true }));
    await nextTick();
  };

  it("names the month under the pointer in place of the change; a finger does nothing", async () => {
    const { wrapper, tiles } = await open();
    const [first, second] = tiles();
    const line = first!.get(".as-kpi-line");
    line.element.getBoundingClientRect = () => new DOMRect(100, 0, 200, 30);
    const said = () => first!.get(".as-kpi-change").text();
    const dot = () => first!.get(".as-chart-dot").attributes("style");
    const [before, end, other] = [said(), dot(), second!.html()];
    expect(end).toContain("left: 99%");

    await point(line.element, "pointermove", 101);
    expect(said()).toMatch(/^Oct 2025: €[\d,]+$/u);
    expect(first!.find(".as-status-badge").exists()).toBe(false);
    expect(dot()).toContain("left: 1%");
    expect(second!.html()).toBe(other);
    await point(line.element, "pointermove", 200);
    expect(said()).toMatch(/^(Mar|Apr) 2026: /u);
    await point(line.element, "pointerleave", 400);
    expect([said(), dot()]).toEqual([before, end]);

    await point(line.element, "pointermove", 101, "touch");
    expect([said(), dot()]).toEqual([before, end]);
    expect(wrapper.findAll(".as-chart-dot")).toHaveLength(4);
  });

  it("a server without periods: no element for it, no request and no error", async () => {
    serverWith({ bucketUnits: [] });
    const { wrapper } = await open();
    expect(wrapper.findAll(".as-kpi-line, [role=alert]")).toHaveLength(0);
    expect(wrapper.findAll(".as-status-badge")).toHaveLength(4);
    expect(wrapper.get(".as-kpis-period").text()).toMatch(/2025\.$/u);
    expect(sales.aggregate.mock.calls.some(([query]) => isByMonth(query))).toBe(false);
  });
});

describe("less than all", () => {
  it.each([
    [
      ["count", "countDistinct"],
      ["Revenue", "Average score", "Fee"],
    ],
    [
      ["first", "last"],
      ["Revenue", "Sales", "Average score", "Fee"],
    ],
  ])("a server without %s: the other tiles stand", async (missing, names) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { aggregateFns } = await sales.meta();
    serverWith({ aggregateFns: aggregateFns!.filter((fn) => !missing.includes(fn)) });
    const { wrapper, texts } = await open();
    expect(texts(".as-kpi-name")).toEqual(names);
    expect(texts(".as-kpi-amount-text")).toHaveLength(names.length);
    expect(wrapper.findAll(".as-status-badge")).toHaveLength(names.length);
    expect(wrapper.find("[role=alert]").exists()).toBe(false);
  });

  it("a field this user may not see has no tile; with none left there is nothing", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    hideField(sales, "revenue");
    const { wrapper, texts, given } = await open();
    expect(texts(".as-kpi-name")).toEqual(["Sales", "Average score", "Fee"]);
    given.value = { ...given.value, tiles: [TILES[0]] };
    await settle();
    expect(wrapper.find("section").exists()).toBe(false);
  });
});

it("`tiles` written in the template: a render of the page asks for nothing", async () => {
  const count = ref(0);
  const total = ref("revenue");
  const Page = defineComponent({
    components: { AsKpis },
    setup: () => ({ count, total }),
    render: compile(`
      <i>{{ count }}</i>
      <AsKpis
        v-model:total="total"
        compare="year"
        date="soldAt"
        :tiles="[
          { total: 'revenue', status: ({ change }) => (change > 0 ? 'good' : 'error') },
          { total: 'fee', target: () => 5000 + count },
        ]"
      />`),
  });
  const { wrapper } = mountSales(sales, { grouping: {}, filters: { soldAt: eq("year") } }, () =>
    h(Page),
  );
  await settle();
  expect(wrapper.findAll(".as-kpi-note").map((one) => one.text())).toEqual([
    expect.stringMatching(/^from €/u),
    "of the target €5,000",
  ]);
  sales.aggregate.mockClear();
  count.value = 1;
  await settle();
  expect(wrapper.findAll(".as-kpi-note")[1]!.text()).toBe("of the target €5,001");
  await wrapper.findAll("button.as-kpi")[1]!.trigger("click");
  expect(total.value).toBe("fee");
  expect(sales.aggregate).not.toHaveBeenCalled();
});

it("the slot `tile` replaces the content of a tile", async () => {
  const { tiles } = await open(
    { total: "fee" },
    { slots: { tile: ({ kpi }) => `${kpi.label}|${kpi.isChosen}|${kpi.change?.status?.status}` } },
  );
  expect(tiles().map((tile) => tile.text())).toEqual([
    "Revenue|false|good",
    "Sales|false|undefined",
    "Average score|false|undefined",
    "Fee|true|error",
  ]);
  expect(tiles()[3]!.attributes("aria-pressed")).toBe("true");
});

it("useTableKpis is enough for tiles of one's own, and stops with its component", async () => {
  const isShown = ref(true);
  const Own = defineComponent({
    setup() {
      const { tiles, period, switches } = useTableKpis({
        tiles: TILES.slice(0, 1),
        compare: "year",
      });
      return () =>
        h("b", { onClick: () => switches.value[0]!.set("USD") }, [
          tiles.value.map(({ label, text, change }) => `${label} ${text} ${change?.text} `),
          period.value?.note,
        ]);
    },
  });
  const { wrapper, state } = mountSales(
    sales,
    { grouping: {}, filters: { soldAt: eq("year") } },
    () => (isShown.value ? h(Own) : h("i")),
  );
  await settle();
  expect(wrapper.get("b").text()).toMatch(/^Revenue €[\d,]+ \+[\d.]+% compared with .*2025\.$/u);
  await wrapper.get("b").trigger("click");
  expect(wrapper.get("b").text()).toMatch(/^Revenue \$/u);
  isShown.value = false;
  await settle();
  sales.aggregate.mockClear();
  state.query();
  await settle();
  expect(sales.aggregate).not.toHaveBeenCalled();
});

it("the HTML of a server comes to life without a warning", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const Page = () =>
    h(
      AsTableRoot as never,
      {
        url: "/sales",
        clientFactory: () => sales.client,
        queryRows: false,
        grouping: {},
        filters: { soldAt: eq("year") },
      } as never,
      { default: () => h(AsKpis, { tiles: TILES, compare: "year", total: "revenue" }) } as never,
    );
  const box = document.createElement("div");
  document.body.append(box);
  box.innerHTML = await renderToString(createSSRApp(Page));
  // Three names are not known yet.
  expect(box.querySelectorAll(".as-kpi-bone")).toHaveLength(15);
  expect(sales.aggregate).not.toHaveBeenCalled();
  const tile = box.querySelector(".as-kpis");
  const app = createSSRApp(Page);
  app.mount(box);
  expect(box.querySelector(".as-kpis")).toBe(tile);
  await settle();
  expect(box.querySelectorAll(".as-kpi-amount-text")).toHaveLength(4);
  expect([warn.mock.calls, error.mock.calls]).toEqual([[], []]);
  app.unmount();
});

describe("the line above the tiles", () => {
  it("goes when it never has anything to say", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    sales = await openSalesClient(ROWS.filter(({ currency }) => currency === "EUR"));
    const { wrapper, filter, tiles } = await open({ date: "nothing" });
    expect([wrapper.find(".as-kpis-head").exists(), tiles().length]).toEqual([false, 4]);
    await filter({ country: eq("DE") });
    expect(wrapper.find(".as-kpis-head").exists()).toBe(false);
  });
});

describe("a search, where the server has no totals for it", () => {
  const SENTENCE = "There are no totals while you search.";

  it("is said once, with a button that takes the text away; all others have a dash", async () => {
    serverWith({ aggregateSearch: false });
    const beside = () => [
      h(AsChart, { by: "country", total: "revenue" }),
      h(AsAnalyticalTable, { bar: false }),
    ];
    const { wrapper, state, isShown, texts, load } = await open({}, { beside });
    const before = texts(".as-kpi-amount");
    sales.aggregate.mockClear();
    state.searchTerm.value = "tea";
    await load();
    expect(sales.aggregate).not.toHaveBeenCalled();

    const buttons = () =>
      wrapper.findAll("button").filter((button) => button.text() === "Clear search");
    const [note] = wrapper.findAll(".as-kpis-error");
    expect([note!.attributes("role"), note!.text()]).toEqual(["status", `${SENTENCE}Clear search`]);
    expect(buttons()).toHaveLength(1);
    // The others say it to those who ask: by the pointer, or with a screen reader.
    const dashes = wrapper.findAll(".as-no-totals");
    expect(dashes.map((one) => one.attributes("title"))).toEqual([SENTENCE, SENTENCE]);
    for (const dash of dashes) {
      expect(dash.get("[aria-hidden]").text()).toBe("–");
      expect(dash.get(".as-sr-only").text()).toBe(SENTENCE);
      expect(dash.element.closest("[role=status],[role=alert]")).toBeNull();
    }
    expect(wrapper.text()).not.toContain("Try again");
    expect(wrapper.text()).not.toContain("No matching values");

    // Without the tiles the chart says it, and gives it back.
    isShown.value = false;
    await nextTick();
    expect(wrapper.get("figure .as-chart-note[role=status]").text()).toContain(SENTENCE);
    expect([buttons().length, wrapper.findAll(".as-no-totals").length]).toEqual([1, 1]);
    isShown.value = true;
    await nextTick();
    expect(wrapper.find("figure [role=status]").exists()).toBe(false);
    expect(buttons()).toHaveLength(1);

    await buttons()[0]!.trigger("click");
    await load();
    expect([state.searchTerm.value, texts(".as-kpi-amount")]).toEqual(["", before]);
    expect(wrapper.text()).not.toContain(SENTENCE);
    expect(wrapper.find("tfoot").exists()).toBe(true);
  });

  it("the table alone has its usual place for it", async () => {
    serverWith({ aggregateSearch: false });
    const { wrapper, state } = mountSales(sales, { grouping: { by: ["country"] } }, () => [
      h(AsAnalyticalTable),
    ]);
    state.searchTerm.value = "tea";
    await settle();
    const empty = wrapper.get(".as-table-empty[role=status]");
    expect(empty.get(".as-vh-empty-title").text()).toBe(SENTENCE);
    await empty.get("button").trigger("click");
    await settle();
    expect([state.searchTerm.value, wrapper.find(".as-table-empty").exists()]).toEqual(["", false]);
  });
});
