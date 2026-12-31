// @vitest-environment happy-dom
import { enableAutoUnmount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { h, ref, type VNode } from "vue";
import AsChart from "../components/as-chart.vue";
import {
  cleanUp,
  hideField,
  mountSales,
  openSalesClient,
  settle,
  type SalesClient,
} from "./totals-helpers";

// The title of a chart as a button: `byChoices` and `totalChoices`.

afterEach(cleanUp);
enableAutoUnmount(afterEach);
let sales: SalesClient;
beforeEach(async () => {
  sales = await openSalesClient();
});

const COUNT = { fn: "count" as const, field: "*" };
const MONTH = { field: "soldAt", period: "month" as const };
const CHOICES = { byChoices: [MONTH, "country", "channel"], totalChoices: ["revenue", COUNT] };

async function open(
  props: Record<string, unknown> | (() => Record<string, unknown>),
  slots: Record<string, (props: any) => VNode | VNode[] | string> = {},
) {
  const propsOf = typeof props === "function" ? props : () => props;
  const out = mountSales(sales, { grouping: {} }, () => [h(AsChart, propsOf() as never, slots)]);
  await settle();
  const { wrapper } = out;
  const button = () => wrapper.find<HTMLElement>(".as-chart-title button");
  const menu = () => document.querySelector<HTMLElement>("[role=menu]");
  const items = () => [...(menu()?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? [])];
  const entries = () =>
    items().map((item) => {
      const text = item.textContent!.replaceAll("\u00a0", " ").trim();
      return item.getAttribute("aria-checked") === "true" ? `*${text}` : text;
    });
  const choose = async (text: string) => {
    if (!menu()) await button().trigger("click");
    await settle();
    items()
      .find((item) => item.textContent!.includes(text))!
      .click();
    await settle();
  };
  const title = () => {
    const id = wrapper.get("figure").attributes("aria-labelledby")!;
    return document.getElementById(id)!.textContent;
  };
  return { ...out, button, menu, items, entries, choose, title };
}

describe("the title with choices", () => {
  it("is a button with a menu of two lists; the chart keeps its name", async () => {
    const { wrapper, button, menu, entries, title } = await open(CHOICES);
    expect(title()).toBe("Revenue by month");
    expect(button().attributes()).toMatchObject({
      type: "button",
      "aria-haspopup": "menu",
      "aria-expanded": "false",
    });
    expect(menu()).toBeNull();
    await button().trigger("click");
    await settle();
    expect(menu()!.getAttribute("aria-label")).toBe("Change this chart");
    const groups = [...menu()!.querySelectorAll("[role=group]")];
    expect(groups.map((group) => group.getAttribute("aria-label"))).toEqual(["By", "Shows"]);
    expect(entries()).toEqual(["*Sold At Month", "Country", "Channel", "*Revenue", "Rows"]);
    expect(wrapper.get("[role=listbox]").attributes("aria-labelledby")).toBe(
      wrapper.get("figure").attributes("aria-labelledby"),
    );
  });

  it("a choice shows the other chart, and the title has the focus again", async () => {
    const { wrapper, button, menu, choose, title } = await open(CHOICES);
    button().element.focus();
    await button().trigger("keydown", { key: "Enter" });
    await settle();
    await choose("Country");
    expect([title(), menu()]).toEqual(["Revenue by country", null]);
    expect(wrapper.get(".as-chart-title [role=status]").text()).toBe("Revenue by country");
    expect(document.activeElement).toBe(button().element);
    expect(wrapper.get("[role=listbox]").classes()).toEqual(["as-chart-bars"]);
    await choose("Rows");
    expect(title()).toBe("Rows by country");
  });

  it("a total has the name the app gives it, also after the app changes it", async () => {
    const count = ref("Orders");
    const { wrapper, button, entries, choose, title } = await open(() => ({
      by: "country",
      totalChoices: [
        { total: "revenue", label: "Turnover" },
        { total: COUNT, label: count.value },
      ],
    }));
    expect(title()).toBe("Turnover by country");
    await button().trigger("click");
    await settle();
    expect(entries()).toEqual(["*Turnover", "Orders"]);
    await choose("Orders");
    expect(title()).toBe("Orders by country");
    expect(wrapper.get(".as-chart-title [role=status]").text()).toBe("Orders by country");
    count.value = "Aufträge";
    await settle();
    expect(title()).toBe("Aufträge by country");
  });

  it("Escape changes nothing", async () => {
    const { button, menu, title, items } = await open(CHOICES);
    button().element.focus();
    await button().trigger("keydown", { key: "ArrowDown" });
    await settle();
    items()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await settle();
    expect([menu(), title()]).toEqual([null, "Revenue by month"]);
    expect(document.activeElement).toBe(button().element);
  });

  it("one list has no heading", async () => {
    const { button, menu } = await open({ byChoices: ["country", "channel"], total: COUNT });
    await button().trigger("click");
    await settle();
    expect(menu()!.querySelector(".as-column-menu-label")).toBeNull();
    expect(menu()!.querySelector("[role=group]")!.getAttribute("aria-label")).toBe("By");
  });

  it.each([
    ["with nothing left to choose", { byChoices: ["country", "channel"], total: COUNT }],
    ["without choices", { by: "country", total: COUNT }],
  ])("%s it is no button", async (_, props) => {
    hideField(sales, "channel");
    const { wrapper, title } = await open(props);
    expect(title()).toBe("Rows by country");
    expect(wrapper.get(".as-chart-title").attributes("id")).toBeDefined();
    expect(wrapper.find(".as-chart-title button").exists()).toBe(false);
  });

  it("is as high with bars as with columns; without choices bars take what they need", async () => {
    const rows = (style: string | undefined) => style?.includes("--as-chart-rows") ?? false;
    const chosen = await open({ ...CHOICES, by: "country" });
    expect(rows(chosen.wrapper.get(".as-chart-body").attributes("style"))).toBe(false);
    const plain = await open({ by: "country", total: COUNT });
    expect(rows(plain.wrapper.get(".as-chart-body").attributes("style"))).toBe(true);
  });
});

describe("the page and the choice", () => {
  it("v-model: the page holds it, and sets it", async () => {
    const by = ref<unknown>("country");
    const total = ref<unknown>("revenue");
    const { choose, title } = await open(() => ({
      ...CHOICES,
      by: by.value,
      "onUpdate:by": (next: unknown) => (by.value = next),
      total: total.value,
      "onUpdate:total": (next: unknown) => (total.value = next),
    }));
    await choose("Sold At");
    await choose("Rows");
    expect([by.value, total.value, title()]).toEqual([MONTH, COUNT, "Rows by month"]);
    by.value = "channel";
    await settle();
    expect(title()).toBe("Rows by channel");
  });

  it("without a listener `by` is the start", async () => {
    const { choose, title } = await open({ ...CHOICES, by: "country" });
    expect(title()).toBe("Revenue by country");
    await choose("Channel");
    expect(title()).toBe("Revenue by channel");
  });

  it("with a name it is in the state of the table, and comes from there", async () => {
    const { choose, title, state } = await open({ ...CHOICES, name: "main" });
    await choose("Country");
    expect(state.charts.value).toEqual({ main: { by: "country" } });
    state.charts.value = { main: { by: "channel", total: "count(*)" } };
    await settle();
    expect(title()).toBe("Rows by channel");
  });

  it("a head of the page gets the choices", async () => {
    const { wrapper, title } = await open(CHOICES, {
      head: ({ id, title: text, byChoices, totalChoices, setBy, setTotal }) => [
        h("b", { id }, text),
        ...byChoices.map(({ key, label, period, isChosen }: Record<string, string>) =>
          h("button", { "aria-pressed": !!isChosen, onClick: () => setBy(key) }, [label, period]),
        ),
        ...totalChoices.map(({ key, label }: Record<string, string>) =>
          h("button", { onClick: () => setTotal(key) }, label),
        ),
      ],
    });
    const buttons = () => wrapper.findAll("figcaption button");
    expect(buttons().map((one) => one.text())).toEqual([
      "Sold AtMonth",
      "Country",
      "Channel",
      "Revenue",
      "Rows",
    ]);
    await buttons()[1]!.trigger("click");
    await buttons()[4]!.trigger("click");
    await settle();
    expect(title()).toBe("Rows by country");
    expect(buttons()[1]!.attributes("aria-pressed")).toBe("true");
  });
});
