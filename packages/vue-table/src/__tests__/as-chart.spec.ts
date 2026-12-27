// @vitest-environment happy-dom
import type { PeriodUnit } from "@atscript/ui";
import { enableAutoUnmount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref, useTemplateRef, type VNode } from "vue";
import AsChart from "../components/as-chart.vue";
import { AsChartBars } from "../components/defaults";
import { useAsChartList } from "../composables/use-as-chart-list";
import { useAsChartShown } from "../composables/use-as-chart-shown";
import { useTableChart } from "../composables/use-table-chart";
import type { AsChartDrawingProps } from "../types";
import {
  cleanUp,
  hideField,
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
const COUNTRIES = { by: "country", total: COUNT };
const MONTHS = { by: { field: "soldAt", period: "month" as PeriodUnit }, total: COUNT };
const eq = (...values: string[]) =>
  values.map((value) => ({ type: "eq" as const, value: [value] }));
const amount = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR" }).format(value);

async function open(
  props: Record<string, unknown>,
  slots: Record<string, (props: any) => VNode | VNode[] | string> = {},
  root: Record<string, unknown> = {},
) {
  const shown = ref(true);
  const out = mountSales(sales, { grouping: {}, ...root }, () =>
    shown.value ? [h(AsChart, props as never, slots)] : [],
  );
  await settle();
  const { wrapper, state } = out;
  const options = () => wrapper.findAll("[role=option]");
  const names = () => options().map((option) => option.attributes("aria-label"));
  /** The other parts of a page wait for more letters; here it is asked at once. */
  const load = async () => {
    state.query();
    await settle();
  };
  return { ...out, options, names, load, shown, list: () => wrapper.get("[role=listbox]") };
}

describe("<AsChart>", () => {
  it("bars: a list box with a button per value, the largest first", async () => {
    const { wrapper, list, options } = await open({ by: "country", total: "revenue", limit: 3 });
    const figure = wrapper.get("figure.as-chart");
    const id = figure.attributes("aria-labelledby")!;
    expect(wrapper.get(`[id="${id}"]`).text()).toBe("Revenue by country");
    expect(figure.attributes("aria-busy")).toBeUndefined();
    expect(list().attributes()).toEqual({
      class: "as-chart-bars",
      role: "listbox",
      "aria-orientation": "vertical",
      "aria-labelledby": id,
      style: "--as-chart-zero: 0%;",
    });
    const euros = saleRowsOfTest.filter((row) => row.currency === "EUR");
    const sumOf = (country: string) =>
      euros.reduce((all, row) => all + (row.country === country ? +row.revenue : 0), 0);
    const labels = options().map((option) => option.attributes("aria-label")!);
    expect(labels).toHaveLength(4);
    expect(labels).toContain(`NL: ${amount(sumOf("NL"))}`);
    expect(options().map((option) => option.attributes("tabindex"))).toEqual([
      "0",
      "-1",
      "-1",
      "-1",
    ]);

    const [first] = options();
    expect(first!.element.tagName).toBe("BUTTON");
    expect(first!.attributes("aria-selected")).toBe("false");
    expect(first!.attributes("aria-disabled")).toBeUndefined();
    const rest = options().at(-1)!;
    const fill = rest.get(".as-chart-bar-track > .as-chart-bar-fill").attributes("style");
    expect(fill).toBe("--as-chart-start: 0%; --as-chart-share: 100%;");
    expect(rest.get(".as-chart-bar-name").text()).toBe("Others");
    expect([rest.attributes("aria-disabled"), rest.attributes("data-rest")]).toEqual(["true", ""]);
  });

  it("columns: ticks, a column per period also without rows, and names below", async () => {
    const { wrapper, list, names } = await open(MONTHS);
    expect(wrapper.get(".as-chart-title").text()).toBe("Rows by month");
    expect([list().classes(), list().attributes("aria-orientation")]).toEqual([
      ["as-chart-points"],
      "horizontal",
    ]);
    expect(names()[0]).toMatch(/^January 2026: \d+$/u);
    expect(names()).toContain("May 2026: 0");
    const may = wrapper.get('[aria-label="May 2026: 0"]');
    expect(may.element.children).toHaveLength(0);
    const ticks = wrapper.findAll(".as-chart-tick-text");
    expect(ticks.map((tick) => tick.text())[0]).toBe("0");
    expect(wrapper.findAll(".as-chart-tick-line")).toHaveLength(ticks.length);
    expect(wrapper.findAll("[data-zero]")).toHaveLength(1);
    const below = wrapper.findAll(".as-chart-name");
    expect(below[0]!.attributes()).toMatchObject({ "data-rank": "1", "data-edge": "start" });
    expect(below.at(-1)!.attributes("data-edge")).toBe("end");

    const values = await open({ ...COUNTRIES, type: "columns", limit: 2 });
    expect(values.options().map((o) => o.attributes("data-rest"))).toEqual([
      undefined,
      undefined,
      "",
    ]);
  });

  describe("the order", () => {
    const TEXT_MONTHS = { by: { field: "soldMonth", period: "month" }, total: COUNT };
    /** A sale in each month from November 2025 to March 2026. */
    beforeEach(async () => {
      sales = await openSalesClient(
        ["2025-11", "2025-12", "2026-01", "2026-02", "2026-03"].map((soldMonth, i) => ({
          ...saleRowsOfTest[0]!,
          id: i + 1,
          soldMonth,
        })),
      );
    });

    it("a month that is a text: columns in the order of time, and a click sets the text", async () => {
      const { wrapper, names, options, state, list } = await open(TEXT_MONTHS);
      expect(wrapper.get(".as-chart-title").text()).toBe("Rows by month");
      expect(wrapper.find(".as-chart-title-note").exists()).toBe(false);
      expect(names()).toEqual([
        "November 2025: 1",
        "December 2025: 1",
        "January 2026: 1",
        "February 2026: 1",
        "March 2026: 1",
      ]);
      expect(list().classes()).toEqual(["as-chart-points"]);
      await options()[2]!.trigger("click");
      expect(state.filters.value).toEqual({ soldMonth: eq("2026-01") });
      expect(options()[2]!.attributes("aria-selected")).toBe("true");
    });

    it("older ones are said beside the title, also beside a label and in the slot `head`", async () => {
      const { wrapper, names } = await open({ ...TEXT_MONTHS, limit: 2, label: "Mine" });
      expect(names()).toEqual(["February 2026: 1", "March 2026: 1"]);
      const title = wrapper.get(".as-chart-title");
      expect(title.element.textContent!.replace(/\s+/gu, " ").trim()).toBe(
        "Mine · only the last 2",
      );
      expect(title.attributes("id")).toBe(wrapper.get("figure").attributes("aria-labelledby"));
      expect(title.get("[aria-hidden=true]").text()).toBe("·");
      const own = await open(
        { ...TEXT_MONTHS, limit: 3 },
        { head: ({ id, title, moreText }) => h("h3", { id }, `${title}, ${moreText}`) },
      );
      expect(own.wrapper.get("h3").text()).toBe("Rows by month, only the last 3");
    });
  });

  it("sort `group`: the values in their own order, as bars", async () => {
    const { wrapper, names, list } = await open({ ...COUNTRIES, sort: "group" });
    expect(names().slice(0, 3)).toEqual(["DE: 24", "FR: 24", "NL: 24"]);
    expect(names()).toHaveLength(5);
    expect(list().classes()).toEqual(["as-chart-bars"]);
    expect(wrapper.find("[sort]").exists()).toBe(false);
  });

  it("a click filters the table, and the chart keeps its bars; the second one takes it back", async () => {
    const { wrapper, state, options, names, load, list } = await open(COUNTRIES);
    const all = names();
    const at = all.findIndex((name) => name!.startsWith("FR"));
    await options()[at]!.trigger("click");
    expect(state.filters.value).toEqual({ country: eq("FR") });
    await load();
    expect(names()).toEqual(all);
    expect(options()[at]!.attributes("aria-selected")).toBe("true");
    expect(list().attributes()).toHaveProperty("data-chosen", "");
    expect(list().attributes("aria-multiselectable")).toBeUndefined();
    expect(wrapper.get(".as-chart-value-name").text()).toBe("FR:");
    expect(wrapper.get(".as-chart-value-amount").text()).toBe("24");
    await options()[at]!.trigger("click");
    expect(state.filters.value.country ?? []).toEqual([]);
    expect(list().attributes("data-chosen")).toBeUndefined();
  });

  it("several values of the filter bar are marked, and the list box says that it can be so", async () => {
    const { state, options, list, wrapper } = await open(COUNTRIES);
    state.filters.value = { country: eq("DE", "FR") };
    await settle();
    expect(options().filter((o) => o.attributes("aria-selected") === "true")).toHaveLength(2);
    expect(list().attributes("aria-multiselectable")).toBe("true");
    expect(wrapper.get(".as-chart-value").element.children).toHaveLength(0);
  });

  it("the pointer names a point, the arrow keys go through them", async () => {
    const { wrapper, options, names } = await open(COUNTRIES);
    const value = () => wrapper.get(".as-chart-value").text();
    await options()[1]!.trigger("pointermove", { pointerType: "mouse" });
    expect(value().replace(/\s+/gu, " ").replace(/: ?/u, ": ")).toBe(names()[1]);
    await wrapper.get("[role=listbox]").trigger("pointerleave");
    expect(value()).toBe("");
    (options()[0]!.element as HTMLElement).focus();
    await options()[0]!.trigger("keydown", { key: "ArrowDown" });
    expect(document.activeElement).toBe(options()[1]!.element);
    expect(options()[1]!.attributes("tabindex")).toBe("0");
    await options()[1]!.trigger("keydown", { key: "End" });
    expect(document.activeElement).toBe(options().at(-1)!.element);
  });

  it("the switch shows another currency, and filters nothing", async () => {
    const { wrapper, state, names } = await open({ by: "country", total: "revenue" });
    const group = wrapper.get(".as-segment");
    expect([group.attributes("role"), group.attributes("aria-label")]).toEqual([
      "group",
      "Currency",
    ]);
    const buttons = () => group.findAll("button.as-segment-btn");
    const pressed = () => buttons().map((b) => [b.text(), b.attributes("aria-pressed")]);
    expect(pressed()).toEqual([
      ["EUR", "true"],
      ["JPY", "false"],
      ["USD", "false"],
    ]);
    await buttons()[2]!.trigger("click");
    await settle();
    expect(pressed()[2]).toEqual(["USD", "true"]);
    expect(names().every((name) => name!.includes("$"))).toBe(true);
    expect(state.filters.value).toEqual({});
  });

  it("loading, then old bars while new ones come", async () => {
    sales.gate.close();
    const { wrapper, state, options } = await open(COUNTRIES);
    expect(wrapper.get("figure").attributes("aria-busy")).toBe("true");
    expect(wrapper.find(".as-chart-loading").exists()).toBe(true);
    expect(wrapper.get(".as-chart-title").text()).toBe("Rows by country");
    sales.gate.open();
    await settle();
    expect(wrapper.find(".as-chart-loading").exists()).toBe(false);
    sales.gate.close();
    state.filters.value = { channel: eq("web") };
    state.query();
    await settle();
    expect(wrapper.get(".as-chart-body").classes()).toContain("as-chart-busy");
    expect(wrapper.get("figure").attributes("aria-busy")).toBeUndefined();
    expect(options()).toHaveLength(5);
    sales.gate.open();
    await settle();
    expect(wrapper.find(".as-chart-busy").exists()).toBe(false);
  });

  it("a failure says so, and is asked again", async () => {
    sales.gate.fail(new Error("no totals today"));
    const { wrapper, options } = await open(COUNTRIES);
    const alert = wrapper.get(".as-chart-note[role=alert]");
    expect(alert.get("[title]").attributes("title")).toBe("no totals today");
    expect(options()).toHaveLength(0);
    sales.gate.fail(null);
    await alert.get("button").trigger("click");
    await settle();
    expect(wrapper.find("[role=alert]").exists()).toBe(false);
    expect(options()).toHaveLength(5);
  });

  it("the focus of “Try again” goes to the bars, and to the button when they go", async () => {
    sales.gate.fail(new Error("no totals today"));
    const { wrapper, state, props, options } = await open(COUNTRIES);
    const button = () => wrapper.get<HTMLElement>("[role=alert] button");
    const press = async () => {
      button().element.focus();
      await button().trigger("click");
      await settle();
    };
    await press();
    expect(document.activeElement).toBe(button().element);
    sales.gate.fail(null);
    await press();
    expect(document.activeElement).toBe(options()[0]!.element);
    sales.gate.fail(new Error("no totals today"));
    state.query();
    await settle();
    expect(document.activeElement).toBe(button().element);
    // Nothing to draw: the chart itself has it, until it goes on.
    sales.gate.fail(null);
    button().element.focus();
    props.forceFilters = { country: "XX" };
    await settle();
    const figure = wrapper.get("figure").element;
    expect(document.activeElement).toBe(figure);
    expect(figure.getAttribute("tabindex")).toBe("-1");
    figure.blur();
    expect(figure.hasAttribute("tabindex")).toBe(false);
  });

  it("requests held back: an empty body, no word on missing rows", async () => {
    const { wrapper } = await open(COUNTRIES, {}, { blockQuery: true });
    expect(sales.aggregate).not.toHaveBeenCalled();
    expect(wrapper.get(".as-chart-body").text()).toBe("");
    expect(wrapper.find(".as-chart-note").exists()).toBe(false);
  });

  it("a user who may not see the field or the total gets no chart at all, once that is known", async () => {
    for (const field of ["country", "revenue"]) {
      hideField(sales, field);
      let answer = () => {};
      const read = sales.meta.getMockImplementation()!;
      sales.meta.mockImplementation(async () => {
        await new Promise<void>((resolve) => (answer = resolve));
        return read();
      });
      const { wrapper } = await open({ by: "country", total: "revenue" }, { empty: () => "none" });
      expect(wrapper.get("figure").attributes("aria-busy")).toBe("true");
      answer();
      await settle();
      expect(wrapper.find("figure").exists()).toBe(false);
      expect(wrapper.text()).toBe("");
      expect(sales.aggregate).not.toHaveBeenCalled();
      wrapper.unmount();
      cleanUp();
      sales = await openSalesClient();
    }
  });

  it("no rows: a note, or the slot `empty`", async () => {
    const none = { forceFilters: { country: "XX" } };
    const own = await open(COUNTRIES, {}, none);
    expect(own.wrapper.get(".as-chart-note").text()).toMatch(/^No .*match/iu);
    const slot = await open(COUNTRIES, { empty: () => h("b", "nothing") }, none);
    expect(slot.wrapper.get(".as-chart-body").element.innerHTML).toContain("<b>nothing</b>");
    expect(slot.wrapper.find(".as-chart-note").exists()).toBe(false);
  });

  it("the default slot and `controls.chart` replace the drawing, and can take ours", async () => {
    let given!: AsChartDrawingProps;
    const slot = (props: AsChartDrawingProps) => {
      given = props;
      return h("p", props.chart.points.value.map((point) => point.text).join());
    };
    const own = await open(COUNTRIES, { default: slot });
    expect(own.wrapper.get(".as-chart-body p").text()).toContain("FR");
    expect(own.wrapper.get(".as-chart-title").attributes("id")).toBe(given.labelledby);
    expect([given.type, given.shown]).toEqual(["bars", null]);
    given.show(given.chart.points.value[0]!);
    await settle();
    expect(given.shown).toBe(given.chart.points.value[0]);
    expect(own.wrapper.get(".as-chart-value-name").text()).toBe(`${given.shown!.text}:`);

    const control = defineComponent({
      inheritAttrs: false,
      setup:
        (_, { attrs }) =>
        () =>
          h("section", h(AsChartBars, attrs as unknown as AsChartDrawingProps)),
    });
    const all = await open(COUNTRIES, {}, { controls: { chart: control } });
    expect(all.wrapper.findAll("section > .as-chart-bars [role=option]")).toHaveLength(5);
    // Bars for months: the keys are those of the drawing.
    const months = await open(MONTHS, {}, { controls: { chart: control } });
    expect(months.list().attributes("aria-orientation")).toBe("vertical");
  });

  it("a line with its trend: SVG behind the same buttons, a dot for each value", async () => {
    const { wrapper, list, options, names } = await open({ ...MONTHS, type: "line", trend: true });
    expect(list().classes()).toEqual(["as-chart-points"]);
    expect(list().attributes("aria-orientation")).toBe("horizontal");
    expect(names()[0]).toMatch(/^January 2026: \d+$/u);
    const text = wrapper.get(".as-chart-sub > .as-chart-trend");
    expect(text.text()).toMatch(/^Trend: [-+]?[\d.]+ per month$/u);
    expect(list().attributes("aria-describedby")).toBe(text.attributes("id"));
    const svg = wrapper.get("svg.as-chart-lines");
    expect(svg.element.nextElementSibling).toBe(list().element);
    expect(svg.attributes()).toMatchObject({ viewBox: "0 0 100 100", "aria-hidden": "true" });
    expect(svg.findAll("path").map((path) => path.classes())).toEqual([
      ["as-chart-trend-line"],
      ["as-chart-line"],
    ]);
    expect(svg.get(".as-chart-line").attributes("d")).toMatch(/^M[\d.]+ [\d.]+L/u);
    expect(options().every((option) => option.find(".as-chart-dot").exists())).toBe(true);
    expect(wrapper.find(".as-chart-dot[data-hidden]").exists()).toBe(false);
    await options()[1]!.trigger("click");
    expect(svg.get(".as-chart-line").attributes("data-pale")).toBe("");
    expect(wrapper.get(".as-chart-trend").text()).toBe(text.text());
  });

  it("a trend over columns lies on top of them; without the prop there is none", async () => {
    const { wrapper, list } = await open({ ...MONTHS, trend: true });
    const svg = wrapper.get("svg.as-chart-lines");
    expect(svg.element.previousElementSibling).toBe(list().element);
    const [edge, line] = svg.findAll("path");
    expect([edge!.classes(), line!.classes()]).toEqual([
      ["as-chart-trend-edge"],
      ["as-chart-trend-line"],
    ]);
    expect(edge!.attributes("d")).toBe(line!.attributes("d"));
    const plain = await open(MONTHS);
    expect(plain.wrapper.find("svg, .as-chart-trend").exists()).toBe(false);
    expect(plain.list().attributes("aria-describedby")).toBeUndefined();
  });

  it("a donut: a ring, the whole in its hole, and the legend as the list box", async () => {
    const { wrapper, list, options, names, state, load } = await open({
      ...COUNTRIES,
      type: "donut",
      limit: 3,
    });
    expect(list().classes()).toEqual(["as-chart-legend"]);
    expect(list().attributes("aria-orientation")).toBe("vertical");
    expect(names()).toContain("Others: 48, 40%");
    const slices = () => wrapper.findAll("path.as-chart-slice");
    const colors = (all: ReturnType<typeof slices>) =>
      all.map((el) => el.attributes("data-slot") ?? "rest");
    expect(colors(slices())).toEqual(["1", "2", "3", "rest"]);
    expect(colors(wrapper.findAll(".as-chart-swatch"))).toEqual(["1", "2", "3", "rest"]);
    expect(slices()[3]!.attributes("data-fixed")).toBe("");
    const hole = () => wrapper.get(".as-chart-hole").element;
    const inHole = () => [...hole().children].map((el) => el.textContent);
    expect(inHole()).toEqual(["Total", "120"]);
    expect(hole().getAttribute("style")).toBe("--as-chart-chars: 3;");
    // The hole has the value: the head does not say it once more.
    expect(wrapper.find(".as-chart-value").exists()).toBe(false);

    // Slice and row are one: under the pointer, and by a click.
    const name = options()[1]!.get(".as-chart-legend-name").text();
    await slices()[1]!.trigger("pointermove", { pointerType: "mouse" });
    expect(inHole()).toEqual([name, "24"]);
    expect(options()[1]!.attributes("data-on")).toBe("");
    expect(slices().map((slice) => slice.attributes("data-on"))).toEqual([
      undefined,
      "",
      undefined,
      undefined,
    ]);
    await wrapper.get("svg").trigger("pointerleave");
    expect(inHole()[0]).toBe("Total");
    await slices()[1]!.trigger("click");
    expect(Object.keys(state.filters.value)).toEqual(["country"]);
    await load();
    expect(options()).toHaveLength(4);
    expect(options()[1]!.attributes("aria-selected")).toBe("true");
    expect(options()[1]!.attributes("data-on")).toBeUndefined();
    expect(slices()[1]!.attributes("data-on")).toBe("");
    expect(wrapper.get(".as-chart-pie").attributes("data-chosen")).toBe("");
    expect(inHole()).toEqual([name, "24"]);
    await options()[1]!.trigger("click");
    expect(state.filters.value.country ?? []).toEqual([]);
  });

  it("a pie has no hole, its value is in the head; more than 5 slices take other colours", async () => {
    const { wrapper } = await open({ ...COUNTRIES, type: "pie" });
    expect(wrapper.find(".as-chart-hole").exists()).toBe(false);
    expect(wrapper.find(".as-chart-value").exists()).toBe(true);
    expect(wrapper.get(".as-chart-pie").attributes("data-many")).toBeUndefined();
    const many = await open({ by: "customerId", total: COUNT, type: "pie", limit: 7 });
    expect(many.wrapper.get(".as-chart-pie").attributes("data-many")).toBe("");
    const single = await open(
      { ...COUNTRIES, type: "pie" },
      {},
      { forceFilters: { country: "FR" } },
    );
    expect(single.wrapper.get(".as-chart-slice").attributes("data-only")).toBe("");
    expect(single.names()).toEqual(["FR: 24, 100%"]);
  });

  it("an average has no parts: its donut is drawn as bars, with the value in the head", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const total = { fn: "avg", field: "score" };
    const { wrapper, list } = await open({ by: "country", total, type: "donut" });
    expect(list().classes()).toEqual(["as-chart-bars"]);
    expect(wrapper.get(".as-chart-body").attributes("data-type")).toBe("bars");
    expect(wrapper.find(".as-chart-value").exists()).toBe(true);
    expect(warn.mock.calls.join()).toContain("donut");
    warn.mockRestore();
  });

  it("is as high as its type from the start on, before the table knows its fields", async () => {
    sales.meta.mockImplementationOnce(() => new Promise(() => {}));
    const { wrapper } = await open({ ...COUNTRIES, type: "donut" });
    expect(wrapper.find(".as-chart-loading").exists()).toBe(true);
    expect(wrapper.get(".as-chart-body").attributes("data-type")).toBe("donut");
    expect(wrapper.find(".as-chart-value").exists()).toBe(false);
  });

  it("a drawing and a head of one's own get the trend; a donut of one's own keeps the value", async () => {
    let given!: AsChartDrawingProps;
    const { wrapper } = await open(
      { ...MONTHS, trend: true },
      {
        default: (props: AsChartDrawingProps) => ((given = props), h("p")),
        head: ({ id, title, trend, trendId }) => [
          h("h3", { id }, title),
          h("small", { id: trendId }, trend?.label),
        ],
      },
    );
    expect(given.trendId).toBe(wrapper.get("small").attributes("id"));
    expect(wrapper.get("small").text()).toBe(given.chart.trend.value!.label);
    const donut = await open({ ...COUNTRIES, type: "donut" }, { default: () => h("p") });
    expect(donut.wrapper.find(".as-chart-value").exists()).toBe(true);
  });

  it("controls of the app stand between the currencies and the value; without them nothing does", async () => {
    const chart = { by: "country", total: "revenue" };
    const partsOf = ({ wrapper }: Awaited<ReturnType<typeof open>>) =>
      [...wrapper.get("figcaption").element.children].map((part) => part.className);
    const plain = await open(chart);
    expect(partsOf(plain)).toEqual(["as-chart-title", "as-segment", "as-chart-sub"]);
    expect(plain.wrapper.get("figure").classes()).toEqual(["as-chart", "as-card"]);

    const tools = () => h("button", { class: "mine" }, "Pie");
    const own = await open({ ...chart, class: "as-no-card" }, { tools });
    expect(partsOf(own)).toEqual([
      "as-chart-title",
      "as-segment",
      "as-chart-tools",
      "as-chart-sub",
    ]);
    expect(own.wrapper.get(".as-chart-tools > .mine").text()).toBe("Pie");
    expect(own.wrapper.get("figure").classes()).toEqual(["as-chart", "as-card", "as-no-card"]);

    const head = () => h("h3", "Mine");
    const both = await open(chart, { tools, head });
    expect(both.wrapper.get("figcaption").element.children).toHaveLength(1);
    expect(both.wrapper.find(".mine").exists()).toBe(false);
  });

  it("our bars say how many rows they need, and keep that with a filter", async () => {
    const { wrapper, state, options, load } = await open(COUNTRIES);
    const room = () => wrapper.get(".as-chart-body").attributes("style");
    expect(room()).toBe("--as-chart-rows: 5;");
    state.filters.value = { id: [{ type: "lt", value: [3] }] };
    await load();
    expect([options().length, room()]).toEqual([2, "--as-chart-rows: 5;"]);
    // How high another drawing is, we do not know.
    const own = await open(COUNTRIES, { default: () => h("p") });
    expect(own.wrapper.get(".as-chart-body").attributes()).toEqual({
      class: "as-chart-body",
      "data-type": "bars",
      "data-own": "",
    });
    const columns = await open(MONTHS);
    expect(columns.wrapper.get(".as-chart-body").attributes("style")).toBeUndefined();
  });

  it.each([
    ["bars", ".as-chart-bar-name"],
    ["donut", ".as-chart-legend-name"],
    ["columns", ".as-chart-name"],
  ])("a name that is cut off in %s shows in full under the mouse", async (type, name) => {
    const { wrapper, options, shown } = await open({ ...COUNTRIES, type });
    const { element } = wrapper.findAll(name)[0]!;
    const text = element.textContent!.trim();
    // A screen reader has it from the button.
    expect(options()[0]!.attributes("aria-label")).toMatch(new RegExp(`^${text}: `, "u"));
    const bubble = () => document.querySelector(".as-name-bubble")?.textContent ?? null;
    const rest = async () => {
      const at = { bubbles: true, pointerType: "mouse" };
      document.body.dispatchEvent(new PointerEvent("pointerover", { ...at, clientX: 1 }));
      element.dispatchEvent(new PointerEvent("pointerover", { ...at, clientX: 9 }));
      await new Promise((resolve) => setTimeout(resolve, 300));
    };
    await rest();
    expect(bubble()).toBeNull();
    Object.defineProperty(element, "scrollWidth", { value: 200 });
    await rest();
    expect(bubble()).toBe(text);
    shown.value = false;
    await settle();
    expect(bubble()).toBeNull();
  });

  it("the slot `head` replaces title, value and switch", async () => {
    const head = vi.fn(({ id, title, ref: current }) => h("h3", { id }, `${title} (${current})`));
    const { wrapper } = await open({ by: "country", total: "revenue", label: "Sales" }, { head });
    expect(wrapper.get("figcaption").element.innerHTML).toContain("Sales (EUR)</h3>");
    expect(wrapper.find(".as-chart-title, .as-segment").exists()).toBe(false);
    const props = head.mock.lastCall![0] as unknown as { setRef: (ref: string) => void };
    props.setRef("USD");
    await settle();
    expect(wrapper.get("h3").text()).toBe("Sales (USD)");
  });

  it("asks for nothing without a grouping, and after it has gone", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const none = await open(COUNTRIES, {}, { grouping: undefined });
    expect(sales.aggregate).not.toHaveBeenCalled();
    expect(none.wrapper.get(".as-chart-body").element.children).toHaveLength(0);
    warn.mockRestore();

    const { state, shown, options, load } = await open(COUNTRIES);
    shown.value = false;
    await settle();
    sales.aggregate.mockClear();
    state.filters.value = { channel: eq("web") };
    await load();
    expect(sales.aggregate).not.toHaveBeenCalled();
    shown.value = true;
    await settle();
    expect(options()).toHaveLength(5);
  });
});

it("a chart of one's own: useTableChart, useAsChartList and useAsChartShown", async () => {
  const by = ref("country");
  const Own = defineComponent({
    setup() {
      const chart = useTableChart(() => ({ by: by.value, total: COUNT }));
      const { shown, show } = useAsChartShown(chart.points);
      const list = useTemplateRef<HTMLElement>("list");
      const { listProps, getOptionProps } = useAsChartList({ list, chart, show });
      return () => [
        h("output", shown.value?.text),
        h(
          "div",
          { ref: "list", ...listProps.value },
          chart.points.value.map((point) =>
            h("button", { key: point.key, ...getOptionProps(point) }, point.text),
          ),
        ),
      ];
    },
  });
  const { wrapper, state } = mountSales(sales, { grouping: {} }, () => h(Own));
  await settle();
  const option = (name: string) => wrapper.get(`[role=option][aria-label^="${name}:"]`);
  await option("NL").trigger("pointermove", { pointerType: "mouse" });
  expect(wrapper.get("output").text()).toBe("NL");
  await option("NL").trigger("click");
  expect(state.filters.value).toEqual({ country: eq("NL") });
  by.value = "channel";
  await settle();
  expect(wrapper.findAll("[role=option]").map((o) => o.text())).toEqual(["web", "shop"]);
});
