import { StrictMode, useState, type ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsChart,
  AsChartBars,
  AsChartColumns,
  AsChartLine,
  AsChartPie,
  AsKpis,
  AsTableRoot,
  useAsChartList,
  useAsChartShown,
  useTable,
  useTableChart,
  type AsChartDrawingProps,
  type AsChartProps,
  type AsTableControls,
  type AsTableHandle,
  type UseTableOptions,
} from "../index";
import { button, click, press, render, settle } from "./helpers";
import { saleRows, salesServer } from "./sales";

afterEach(() => vi.restoreAllMocks());

const SUM = { fn: "sum", field: "revenue" } as const;
const COUNT = { fn: "count", field: "*" } as const;
const eq = (value: string) => [{ type: "eq" as const, value: [value] }];
type Api = Awaited<ReturnType<typeof salesServer>>;
interface PageOptions extends UseTableOptions {
  controls?: AsTableControls;
}

async function page(api: Api, children: ReactNode, { controls, ...options }: PageOptions = {}) {
  let table!: AsTableHandle;
  function Page() {
    const own = useTable({
      url: api.url,
      clientFactory: api.clientFactory,
      defaultGrouping: {},
      queryRows: false,
      ...options,
    });
    table = own;
    return (
      <AsTableRoot table={own} controls={controls}>
        {children}
      </AsTableRoot>
    );
  }
  const view = await render(<Page />);
  // The first table loads the rules of a grouping.
  await vi.waitFor(() => expect(table.getState().loadingMetadata).toBe(false));
  await settle();
  return { ...view, table };
}

const points = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>("[role=option]")];
const names = (root: ParentNode) => points(root).map((one) => one.getAttribute("aria-label"));
const point = (root: ParentNode, name: string) =>
  points(root).find((one) => one.getAttribute("aria-label")!.startsWith(`${name}:`))!;
const chosen = (root: ParentNode) =>
  points(root)
    .filter((one) => one.getAttribute("aria-selected") === "true")
    .map((one) => one.getAttribute("aria-label")!.split(":")[0]);
const shown = (root: ParentNode) => root.querySelector(".as-chart-value")!.textContent;
const list = (root: ParentNode) => root.querySelector<HTMLElement>("[role=listbox]")!;
const stops = (root: ParentNode) =>
  points(root)
    .filter((one) => one.tabIndex === 0)
    .map((one) => one.getAttribute("aria-label")!.split(":")[0]);
/** A pointer over a part of a point, as a browser says it. */
async function pointer(element: Element, type: string, init: PointerEventInit = {}) {
  const event = new PointerEvent(type, {
    bubbles: true,
    pointerId: 1,
    pointerType: "mouse",
    isPrimary: true,
    ...init,
  });
  (element.firstElementChild ?? element).dispatchEvent(event);
  await settle();
}
/** The table waits a moment for more filters. */
const filtered = async () => {
  await new Promise((resolve) => setTimeout(resolve, 600));
  await settle();
};

describe("bars", () => {
  it("one for each value, the largest first, with name, amount and place", async () => {
    const { container } = await page(
      await salesServer(),
      <AsChart by="country" total="revenue" className="mine" data-testid="chart" />,
    );
    const figure = container.querySelector("figure")!;
    expect([figure.className, figure.dataset.testid]).toEqual(["as-chart as-card mine", "chart"]);
    expect(figure.getAttribute("aria-busy")).toBeNull();
    const title = document.getElementById(figure.getAttribute("aria-labelledby")!)!;
    expect(title.textContent).toBe("Revenue by country");
    expect(names(container)).toEqual(["empty: €900.00", "FR: €892.00", "DE: €672.00"]);
    const box = list(container);
    expect(box.className).toBe("as-chart-bars");
    expect(box.getAttribute("aria-labelledby")).toBe(title.id);
    expect(box.getAttribute("aria-orientation")).toBe("vertical");
    expect([box.dataset.chosen, box.getAttribute("aria-multiselectable")]).toEqual([
      undefined,
      null,
    ]);
    expect(box.style.getPropertyValue("--as-chart-zero")).toBe("0%");
    const [first, second] = points(container);
    expect([...first!.children].map((part) => part.className)).toEqual([
      "as-chart-bar-name as-chart-bar-name-empty",
      "as-chart-bar-track",
      "as-chart-bar-amount",
    ]);
    const fill = second!.querySelector<HTMLElement>(".as-chart-fill.as-chart-bar-fill")!;
    expect(parseFloat(fill.style.getPropertyValue("--as-chart-share"))).toBeCloseTo(99.1, 1);
    expect(fill.style.getPropertyValue("--as-chart-start")).toBe("0%");
    expect(fill.hasAttribute("data-negative")).toBe(false);
  });

  it("negative ones go to the other side, and 0 has none", async () => {
    const [sale] = saleRows();
    const revenues = { A: "300", B: "0", C: "-100" };
    const rows = Object.entries(revenues).map(([country, revenue], i) => ({
      ...sale!,
      id: i + 1,
      country,
      revenue,
    }));
    const { container } = await page(
      await salesServer(rows),
      <AsChart by="country" total="revenue" label="Mine" />,
    );
    expect(container.querySelector(".as-chart-title")!.textContent).toBe("Mine");
    expect(list(container).style.getPropertyValue("--as-chart-zero")).toBe("25%");
    const fills = points(container).map((one) => one.querySelector<HTMLElement>(".as-chart-fill"));
    expect(fills.map((fill) => fill?.dataset.negative)).toEqual([undefined, undefined, ""]);
    expect(fills[1]).toBeNull();
    expect(fills[2]!.style.getPropertyValue("--as-chart-start")).toBe("0%");
  });

  it("what has no place is one that cannot be chosen", async () => {
    const { container, table } = await page(
      await salesServer(),
      <AsChart by="country" total={COUNT} limit={1} />,
    );
    const rest = point(container, "Others");
    expect([rest.dataset.rest, rest.getAttribute("aria-disabled")]).toEqual(["", "true"]);
    expect(points(container)[0]!.getAttribute("aria-disabled")).toBeNull();
    await click(rest);
    expect(table.getState().filters).toEqual({});
  });
});

describe("columns", () => {
  it("one for each period, in the order of time, with ticks and names", async () => {
    const { container } = await page(
      await salesServer(),
      <AsChart by={{ field: "soldAt", period: "month" }} total={COUNT} />,
    );
    expect(container.querySelector(".as-chart-title")!.textContent).toBe("Rows by month");
    const texts = ["January 2026", "February 2026", "March 2026", "April 2026"];
    expect(names(container)).toEqual(texts.map((text) => `${text}: 6`));
    const parts = container.querySelector(".as-chart-columns")!.children;
    expect([...parts].map((part) => [part.className, part.getAttribute("aria-hidden")])).toEqual([
      ["as-chart-ticks", "true"],
      ["as-chart-plot", null],
      ["as-chart-names", "true"],
    ]);
    expect(list(container).className).toBe("as-chart-points");
    expect(list(container).getAttribute("aria-orientation")).toBe("horizontal");
    const ticks = [...parts[0]!.children] as HTMLElement[];
    expect(ticks[0]!.textContent).toBe("0");
    expect(ticks.at(-1)!.style.getPropertyValue("--as-chart-place")).toBe("100%");
    const lines = container.querySelectorAll<HTMLElement>(".as-chart-tick-line");
    expect(lines).toHaveLength(ticks.length);
    expect([...lines].map((line) => line.dataset.zero)[0]).toBe("");
    const below = [...parts[2]!.children] as HTMLElement[];
    expect(below.map((one) => [one.textContent, one.dataset.rank, one.dataset.edge])).toEqual([
      [texts[0], "1", "start"],
      [texts[1], "3", undefined],
      [texts[2], "2", undefined],
      [texts[3], "1", "end"],
    ]);
    expect(below[0]!.style.getPropertyValue("--as-chart-at")).toBe("12.5%");
  });
});

it("a drawing uses the keys of its own direction, and marks the rest in both", async () => {
  const drawings: [string, AsChartProps["children"]][] = [
    ["ArrowDown", (drawing) => <AsChartBars {...drawing} />],
    ["ArrowRight", (drawing) => <AsChartColumns {...drawing} />],
  ];
  for (const type of ["bars", "columns"] as const) {
    for (const [key, drawing] of drawings) {
      const { container, unmount } = await page(
        await salesServer(),
        <AsChart by="country" total={COUNT} type={type} limit={1}>
          {drawing}
        </AsChart>,
      );
      const [first, rest] = points(container);
      first!.focus();
      press(first!, key === "ArrowDown" ? "ArrowRight" : "ArrowDown");
      expect(document.activeElement).toBe(first);
      press(first!, key);
      expect(document.activeElement).toBe(rest);
      expect([first!.dataset.rest, rest!.dataset.rest]).toEqual([undefined, ""]);
      expect(list(container).getAttribute("aria-orientation")).toBe(
        key === "ArrowDown" ? "vertical" : "horizontal",
      );
      unmount();
    }
  }
});

const texts = (elements: Iterable<Element>) => [...elements].map((one) => one.textContent);
const MONTHS = { by: { field: "soldAt", period: "month" }, total: "revenue" } as const;

describe("the order", () => {
  /** A sale in each month from November 2025 to March 2026. */
  const inMonths = () =>
    ["2025-11", "2025-12", "2026-01", "2026-02", "2026-03"].map((soldMonth, i) => ({
      ...saleRows()[1]!,
      id: i + 1,
      soldMonth,
      score: 5 - i,
    }));
  const MONTHS = { by: { field: "soldMonth", period: "month" }, total: COUNT } as const;

  it("a month that is a text: columns in the order of time, and a click sets the text", async () => {
    const { container, table } = await page(await salesServer(inMonths()), <AsChart {...MONTHS} />);
    expect(container.querySelector(".as-chart-title")!.textContent).toBe("Rows by month");
    expect(container.querySelector(".as-chart-title-note")).toBeNull();
    expect(names(container)).toEqual([
      "November 2025: 1",
      "December 2025: 1",
      "January 2026: 1",
      "February 2026: 1",
      "March 2026: 1",
    ]);
    expect(list(container).className).toBe("as-chart-points");
    await click(point(container, "January 2026"));
    expect(table.getState().filters).toEqual({ soldMonth: eq("2026-01") });
    expect(chosen(container)).toEqual(["January 2026"]);
  });

  it("older ones are said beside the title, also beside a label and in a head of the app", async () => {
    const server = await salesServer(inMonths());
    const { container } = await page(
      server,
      <>
        <AsChart {...MONTHS} limit={2} label="Mine" />
        <AsChart
          {...MONTHS}
          limit={3}
          renderHead={({ id, title, moreText }) => <h3 id={id}>{`${title}, ${moreText}`}</h3>}
        />
      </>,
    );
    const [first, second] = container.querySelectorAll("figure");
    expect(names(first!)).toEqual(["February 2026: 1", "March 2026: 1"]);
    const title = first!.querySelector(".as-chart-title")!;
    expect(title.textContent).toBe("Mine · only the last 2");
    expect(title.id).toBe(first!.getAttribute("aria-labelledby"));
    expect(title.querySelector("[aria-hidden=true]")!.textContent).toBe("· ");
    expect(second!.querySelector("h3")!.textContent).toBe("Rows by month, only the last 3");
  });

  it('sort="group": the values in their own order, as bars', async () => {
    const { container } = await page(
      await salesServer(),
      <AsChart by="country" total={COUNT} sort="group" />,
    );
    expect(names(container)).toEqual(["DE: 8", "FR: 8", "empty: 8"]);
    expect(list(container).className).toBe("as-chart-bars");
    expect(container.querySelector("[sort]")).toBeNull();
  });
});

describe("a line", () => {
  it("goes behind the buttons, with a dot for each value and the trend", async () => {
    const { container } = await page(
      await salesServer(),
      <AsChart {...MONTHS} type="line" trend />,
      { defaultFilters: { currency: eq("EUR") } },
    );
    expect(list(container).className).toBe("as-chart-points");
    expect(list(container).getAttribute("aria-orientation")).toBe("horizontal");
    expect(names(container)[1]).toBe("February 2026: €666.00");
    const trend = container.querySelector(".as-chart-sub > .as-chart-trend")!;
    expect(trend.innerHTML).toBe(
      '<span class="as-chart-trend-key" aria-hidden="true"></span>Trend: +€69.60 per month',
    );
    expect(list(container).getAttribute("aria-describedby")).toBe(trend.id);
    const svg = list(container).previousElementSibling!;
    expect(["class", "viewBox", "aria-hidden"].map((name) => svg.getAttribute(name))).toEqual([
      "as-chart-lines",
      "0 0 100 100",
      "true",
    ]);
    const paths = [...svg.children];
    expect(paths.map((path) => path.getAttribute("class"))).toEqual([
      "as-chart-trend-line",
      "as-chart-line",
    ]);
    expect(paths[1]!.getAttribute("d")).toMatch(/^M12\.5 [\d.]+L/);
    expect(container.querySelectorAll("button > .as-chart-dot:not([data-hidden])")).toHaveLength(4);
    await click(point(container, "March 2026"));
    expect(svg.querySelector(".as-chart-line")!.getAttribute("data-pale")).toBe("");
    expect(shown(container)).toBe("March 2026:€672.00");
    await filtered();
  });

  it("shows few of many dots, and has a gap for a period without a value", async () => {
    const [sale] = saleRows();
    const rows = Array.from({ length: 40 }, (_, i) => i)
      .filter((i) => i !== 1)
      .map((i) => ({ ...sale!, id: i + 1, soldAt: Date.UTC(2023, i, 15) }));
    const { container } = await page(
      await salesServer(rows),
      <AsChart by={MONTHS.by} total={{ fn: "avg", field: "score" }} type="line" />,
    );
    expect(points(container)).toHaveLength(40);
    const dots = points(container).map((one) => one.querySelector<HTMLElement>(".as-chart-dot"));
    expect(dots.slice(0, 3).map((dot) => dot?.dataset.hidden)).toEqual([undefined, undefined, ""]);
    expect(dots[1]).toBeNull();
    expect(dots[2]!.style.getPropertyValue("--as-chart-y")).toMatch(/%$/);
  });
});

it("a trend over columns lies on top of them; without the prop there is none", async () => {
  const { container, unmount } = await page(await salesServer(), <AsChart {...MONTHS} trend />);
  const [edge, line] = list(container).nextElementSibling!.children;
  expect([edge!.getAttribute("class"), line!.getAttribute("class")]).toEqual([
    "as-chart-trend-edge",
    "as-chart-trend-line",
  ]);
  expect(edge!.getAttribute("d")).toBe(line!.getAttribute("d"));
  unmount();
  const plain = await page(await salesServer(), <AsChart {...MONTHS} />);
  expect(plain.container.querySelector("svg, .as-chart-trend")).toBeNull();
  expect(list(plain.container).getAttribute("aria-describedby")).toBeNull();
});

describe("a donut and a pie", () => {
  const slices = (root: ParentNode) => [
    ...root.querySelectorAll<SVGElement>("path.as-chart-slice"),
  ];
  const colors = (parts: Iterable<Element>) =>
    [...parts].map((part) => part.getAttribute("data-slot") ?? "rest");
  const hole = (root: ParentNode) => texts(root.querySelector(".as-chart-hole")!.children);

  it("a donut is a ring with the whole in its hole; its legend is the list", async () => {
    const country = ["DE", "DE", "FR", "NL"];
    const { container, table } = await page(
      await salesServer(saleRows().map((row, i) => ({ ...row, country: country[i % 4]! }))),
      <AsChart by="country" total={COUNT} type="donut" limit={1} />,
    );
    expect(list(container).className).toBe("as-chart-legend");
    expect(list(container).getAttribute("aria-orientation")).toBe("vertical");
    expect(names(container)).toEqual(["DE: 12, 50%", "Others: 12, 50%"]);
    expect(colors(slices(container))).toEqual(["1", "rest"]);
    expect(colors(container.querySelectorAll(".as-chart-swatch"))).toEqual(["1", "rest"]);
    expect(slices(container).map((slice) => slice.dataset.fixed)).toEqual([undefined, ""]);
    expect(texts(points(container)[0]!.children).slice(2)).toEqual(["50%", "12"]);
    expect(hole(container)).toEqual(["Total", "24"]);
    const style = container.querySelector<HTMLElement>(".as-chart-hole")!.style;
    expect(style.getPropertyValue("--as-chart-chars")).toBe("2");
    expect(container.querySelector(".as-chart-value")).toBeNull();

    // A slice and its row are one: under the pointer, and by a click.
    const isOn = () =>
      [slices(container), points(container)].map((all) => all.map((one) => one.dataset.on));
    const [first] = slices(container);
    async function clickSlice(i: number) {
      slices(container)[i]!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await settle();
    }
    first!.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse" }));
    await settle();
    expect(hole(container)).toEqual(["DE", "12"]);
    expect(isOn()).toEqual([
      ["", undefined],
      ["", undefined],
    ]);
    first!.dispatchEvent(
      new PointerEvent("pointerout", { bubbles: true, relatedTarget: document.body }),
    );
    await settle();
    expect(hole(container)[0]).toBe("Total");
    await clickSlice(1);
    expect(table.getState().filters).toEqual({});
    await clickSlice(0);
    expect(table.getState().filters).toEqual({ country: eq("DE") });
    await filtered();
    expect(isOn()).toEqual([
      ["", undefined],
      [undefined, undefined],
    ]);
    expect([chosen(container), hole(container)]).toEqual([["DE"], ["DE", "12"]]);
    expect(container.querySelector<HTMLElement>(".as-chart-pie")!.dataset.chosen).toBe("");
    await click(points(container)[0]!);
    expect(table.getState().filters).toEqual({});
    await filtered();
  });

  it("a pie has no hole, and the head has its value", async () => {
    const { container } = await page(
      await salesServer(),
      <AsChart by="country" total={COUNT} type="pie" />,
    );
    const pie = () => container.querySelector<HTMLElement>(".as-chart-pie")!;
    expect([pie().dataset.many, pie().querySelector(".as-chart-hole")]).toEqual([undefined, null]);
    expect(container.querySelector(".as-chart-legend-name.as-chart-bar-name-empty")).not.toBeNull();
    await pointer(point(container, "FR"), "pointermove");
    expect(shown(container)).toBe("FR:8");
  });

  it("more than five slices have colours of their own", async () => {
    const [sale] = saleRows();
    const rows = [..."ABCDEFGHI"].map((country, i) => ({ ...sale!, id: i + 1, country }));
    const { container } = await page(
      await salesServer(rows),
      <AsChart by="country" total={COUNT} type="pie" limit={20} />,
    );
    expect(container.querySelector<HTMLElement>(".as-chart-pie")!.dataset.many).toBe("");
    expect(colors(slices(container)).at(-2)).toBe("8");
    expect(slices(container)).toHaveLength(9);
  });

  it("one slice alone is marked", async () => {
    const { container } = await page(
      await salesServer(),
      <AsChart by="country" total={COUNT} type="pie" />,
      { forceFilters: { country: "FR" } },
    );
    expect(names(container)).toEqual(["FR: 8, 100%"]);
    expect(slices(container)[0]!.dataset.only).toBe("");
  });

  it("an average has no parts: it is drawn as bars, and the head has the value", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { container } = await page(
      await salesServer(),
      <AsChart by="country" total={{ fn: "avg", field: "score" }} type="donut" />,
    );
    expect(list(container).className).toBe("as-chart-bars");
    expect(container.querySelector<HTMLElement>(".as-chart-body")!.dataset.type).toBe("bars");
    expect(container.querySelector(".as-chart-value")).not.toBeNull();
    expect(warn.mock.calls.join()).toContain("donut");
  });
});

it("a drawing and a head of an app get the trend, and keep the value of a donut", async () => {
  let given!: AsChartDrawingProps;
  const { container, unmount } = await page(
    await salesServer(),
    <AsChart
      {...MONTHS}
      trend
      renderHead={({ id, title, trend, trendId }) => (
        <>
          <h3 id={id}>{title}</h3>
          <small id={trendId}>{trend?.label}</small>
        </>
      )}
    >
      {(drawing) => ((given = drawing), (<AsChartLine {...drawing} />))}
    </AsChart>,
  );
  const small = container.querySelector("small")!;
  expect([given.trendId, given.chart.trend!.label]).toEqual([small.id, small.textContent]);
  expect(list(container).getAttribute("aria-describedby")).toBe(small.id);
  unmount();
  for (const controls of [undefined, { chart: AsChartPie }]) {
    const donut = await page(
      await salesServer(),
      <AsChart by="country" total={COUNT} type="donut">
        {controls ? undefined : (drawing) => <AsChartPie {...drawing} />}
      </AsChart>,
      { controls },
    );
    expect(donut.container.querySelector(".as-chart-hole")).not.toBeNull();
    expect(donut.container.querySelector(".as-chart-value")).not.toBeNull();
    donut.unmount();
  }
});

it("has the height of its type from the start, before the table knows its fields", async () => {
  const api = await salesServer();
  api.meta.mockImplementation(() => new Promise(() => {}));
  const { container } = await render(
    <AsTableRoot url={api.url} clientFactory={api.clientFactory} defaultGrouping={{}}>
      <AsChart by="country" total={COUNT} type="donut" />
    </AsTableRoot>,
  );
  await settle();
  const body = container.querySelector<HTMLElement>(".as-chart-body")!;
  expect(body.innerHTML).toBe('<div class="as-chart-loading" aria-hidden="true"></div>');
  expect(body.dataset.type).toBe("donut");
  expect(container.querySelector(".as-chart-value")).toBeNull();
});

describe("the switch of the currencies", () => {
  it("shows the other one, and changes no filter", async () => {
    const { container, table } = await page(
      await salesServer(),
      <AsChart by="country" total="revenue" />,
    );
    const group = container.querySelector(".as-segment")!;
    expect([group.getAttribute("role"), group.getAttribute("aria-label")]).toEqual([
      "group",
      "Currency",
    ]);
    const pressed = () =>
      [...group.children].map((one) => [one.textContent, one.getAttribute("aria-pressed")]);
    expect(pressed()).toEqual([
      ["EUR", "true"],
      ["USD", "false"],
    ]);
    await click(button(container, "USD"));
    await settle();
    expect(names(container)).toEqual(["DE: $212.00"]);
    expect(pressed()[1]).toEqual(["USD", "true"]);
    expect(table.getState().filters).toEqual({});
  });

  it("is not there for one currency, and for a plain number", async () => {
    const { container } = await page(
      await salesServer(),
      <>
        <AsChart by="country" total="revenue" />
        <AsChart by="country" total={COUNT} />
      </>,
      { defaultFilters: { currency: eq("EUR") } },
    );
    expect(points(container)).toHaveLength(6);
    expect(container.querySelector(".as-segment")).toBeNull();
  });
});

describe("choosing", () => {
  it("a click filters the page, the others stay; another one takes the filter away", async () => {
    const { container, table } = await page(
      await salesServer(),
      <>
        <AsChart by="country" total={COUNT} />
        <AsKpis tiles={[{ total: COUNT }]} compare={false} />
      </>,
    );
    await click(point(container, "FR").querySelector(".as-chart-bar-name"));
    expect(table.getState().filters).toEqual({ country: eq("FR") });
    expect(chosen(container)).toEqual(["FR"]);
    expect(list(container).dataset.chosen).toBe("");
    expect(shown(container)).toBe("FR:8");
    await filtered();
    expect(points(container)).toHaveLength(3);
    expect(container.querySelector(".as-kpi-amount")!.textContent).toBe("8");
    await click(point(container, "FR"));
    expect(table.getState().filters).toEqual({});
    expect([chosen(container), shown(container)]).toEqual([[], ""]);
    await filtered();
  });

  it("several chosen elsewhere are marked, and the list says that there can be", async () => {
    const { container, table } = await page(
      await salesServer(),
      <AsChart by="country" total={COUNT} />,
      { defaultFilters: { country: [...eq("DE"), ...eq("FR")] } },
    );
    expect(chosen(container).toSorted()).toEqual(["DE", "FR"]);
    expect(list(container).getAttribute("aria-multiselectable")).toBe("true");
    expect(shown(container)).toBe("");
    table.setFieldFilter("country", eq("DE"));
    await settle();
    expect(list(container).getAttribute("aria-multiselectable")).toBeNull();
    await filtered();
  });
});

describe("the keys and the pointer", () => {
  it("one stop of the Tab key; arrows move the focus and choose nothing", async () => {
    const { matches } = Element.prototype as {
      matches: (this: Element, selector: string) => boolean;
    };
    vi.spyOn(Element.prototype, "matches").mockImplementation(function (
      this: Element,
      selector: string,
    ) {
      return selector === ":focus-visible" || matches.call(this, selector);
    });
    const { container, table } = await page(
      await salesServer(),
      <AsChart by="country" total="revenue" />,
    );
    expect(stops(container)).toEqual(["empty"]);
    points(container)[0]!.focus();
    press(document.activeElement!, "ArrowDown");
    await settle();
    expect(document.activeElement).toBe(point(container, "FR"));
    expect([stops(container), shown(container)]).toEqual([["FR"], "FR:€892.00"]);
    press(document.activeElement!, "End");
    await settle();
    expect(stops(container)).toEqual(["DE"]);
    expect(table.getState().filters).toEqual({});
    (document.activeElement as HTMLElement).blur();
    await settle();
    expect([stops(container), shown(container)]).toEqual([["DE"], ""]);
  });

  it("the focus stays in the chart when its points are replaced", async () => {
    const { container, table } = await page(
      await salesServer(),
      <AsChart by="country" total={COUNT} />,
    );
    point(container, "DE").focus();
    table.setFieldFilter("score", [{ type: "eq", value: [0] }]);
    await filtered();
    expect(document.activeElement).toBe(point(container, "DE"));
    await click(point(container, "DE"));
    await filtered();
    expect(document.activeElement).toBe(point(container, "DE"));
  });

  it("the pointer names a point in the head, and renders none of them", async () => {
    let reads = 0;
    const counted = new WeakMap<object, AsChartDrawingProps["chart"]>();
    /** The same chart, that tells when its points are drawn. */
    function countedOf(chart: AsChartDrawingProps["chart"]) {
      let own = counted.get(chart);
      if (!own) {
        own = Object.defineProperty({ ...chart }, "points", { get: () => (reads++, chart.points) });
        counted.set(chart, own);
      }
      return own;
    }
    const rendered = vi.fn();
    function Drawing({ chart, ...props }: AsChartDrawingProps) {
      rendered(props.shown?.text);
      return <AsChartBars {...props} chart={countedOf(chart)} />;
    }
    const { container } = await page(
      await salesServer(),
      <AsChart by="country" total="revenue" />,
      { controls: { chart: Drawing } },
    );
    reads = 0;
    rendered.mockClear();
    await pointer(point(container, "FR"), "pointermove");
    expect(shown(container)).toBe("FR:€892.00");
    await pointer(point(container, "DE"), "pointermove");
    expect(shown(container)).toBe("DE:€672.00");
    // React tells of a way out by where the pointer goes to.
    await pointer(point(container, "DE"), "pointerout", { relatedTarget: document.body });
    expect(shown(container)).toBe("");
    // A drawing of the app is told of each.
    expect(rendered.mock.calls).toEqual([["FR"], ["DE"], [undefined]]);
    expect(reads).toBe(0);
  });

  it("a finger slides over columns, and chooses the one where it lifts, once", async () => {
    const { container, table } = await page(
      await salesServer(),
      <AsChart by="channel" total={COUNT} type="columns" />,
    );
    vi.spyOn(list(container), "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, 100));
    const [first, second] = points(container);
    const finger = { pointerType: "touch" };
    await pointer(first!, "pointerdown", { ...finger, clientX: 10 });
    const before = shown(container);
    await pointer(first!, "pointermove", { ...finger, clientX: 150 });
    expect(before).not.toBe(shown(container));
    expect(table.getState().filters).toEqual({});
    await pointer(first!, "pointerup", { ...finger, clientX: 150 });
    first!.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    await settle();
    expect(chosen(container)).toEqual([second!.getAttribute("aria-label")!.split(":")[0]]);
    await filtered();
  });
});

it.each([
  ["bars", ".as-chart-bar-name"],
  ["donut", ".as-chart-legend-name"],
  ["columns", ".as-chart-name"],
] as const)("a name that is cut off in %s shows in full under the mouse", async (type, name) => {
  const api = await salesServer(saleRows());
  const view = await page(api, <AsChart by="country" total={COUNT} type={type} />);
  const root = view.container;
  const element = root.querySelector(name)!;
  const text = element.textContent!;
  // A screen reader has it from the button.
  expect(names(root)[0]).toMatch(new RegExp(`^${text}: `, "u"));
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
  view.unmount();
  expect(bubble()).toBeNull();
});

describe("the states", () => {
  it("loading, old points while new ones come, none", async () => {
    const api = await salesServer();
    api.gate.close();
    const { container, table } = await page(api, <AsChart by="country" total="revenue" />);
    const figure = container.querySelector("figure")!;
    const body = container.querySelector(".as-chart-body")!;
    expect(body.innerHTML).toBe('<div class="as-chart-loading" aria-hidden="true"></div>');
    expect(figure.getAttribute("aria-busy")).toBe("true");
    expect(container.querySelector(".as-chart-title")!.textContent).toBe("Revenue by country");
    const room = () => (body as HTMLElement).style.getPropertyValue("--as-chart-rows");
    expect(room()).toBe("");
    api.gate.open();
    await settle();
    expect([body.className, figure.getAttribute("aria-busy")]).toEqual(["as-chart-body", null]);
    expect(room()).toBe("3");

    api.gate.close();
    table.setFieldFilter("channel", eq("web"));
    await filtered();
    expect([body.className, figure.getAttribute("aria-busy")]).toEqual([
      "as-chart-body as-chart-busy",
      null,
    ]);
    expect(points(container)).toHaveLength(3);
    api.gate.open();
    await settle();
    expect(body.className).toBe("as-chart-body");

    table.setFieldFilter("channel", eq("none"));
    await filtered();
    const [note] = body.children;
    expect([note!.className, note!.textContent]).toEqual(["as-chart-note", "No matching values"]);
    // The room of the bars stays.
    expect(room()).toBe("3");
  });

  it("a user who may not see the field or the total gets no chart at all, once that is known", async () => {
    for (const field of ["country", "revenue"]) {
      const api = await salesServer();
      const { type, fields, ...rest } = structuredClone(await api.meta()) as any;
      delete type.type.props[field];
      delete fields[field];
      let answer!: (meta: never) => void;
      api.meta.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
      const { container, unmount } = await render(
        <AsTableRoot
          url={api.url}
          clientFactory={api.clientFactory}
          defaultGrouping={{}}
          queryRows={false}
        >
          <AsChart by="country" total="revenue" renderEmpty={() => "none"} />
        </AsTableRoot>,
      );
      await vi.waitFor(() => expect(answer).toBeDefined());
      expect(container.querySelector("figure")!.getAttribute("aria-busy")).toBe("true");
      answer({ ...rest, type, fields } as never);
      await settle();
      expect(container.innerHTML).toBe("");
      expect(api.aggregate).not.toHaveBeenCalled();
      unmount();
    }
  });

  it("says why there is none, and asks again", async () => {
    const api = await salesServer();
    api.gate.fail(new Error("Too slow"));
    const { container, table } = await page(api, <AsChart by="country" total="revenue" />);
    const alert = container.querySelector(".as-chart-body > .as-chart-note[role=alert]")!;
    expect(alert.querySelector(".as-analytical-table-note-text")!.getAttribute("title")).toBe(
      "Too slow",
    );
    expect(alert.textContent).toContain("The chart could not be loaded.");
    const again = button(container, "Try again");
    again.focus();
    // It fails once more: the button is still there, with the focus.
    await click(again);
    expect(document.activeElement).toBe(again);
    api.gate.fail(null);
    await click(again);
    await settle();
    expect(points(container)).toHaveLength(3);
    expect(document.activeElement).toBe(point(container, stops(container)[0]!));
    // And back to the button when the points go away with it.
    api.gate.fail(new Error("Too slow"));
    table.query();
    await settle();
    expect(document.activeElement).toBe(button(container, "Try again"));
  });

  it("after Try again the focus stays where the user has put it meanwhile", async () => {
    const api = await salesServer();
    api.gate.fail(new Error("Too slow"));
    const { container } = await page(
      api,
      <>
        <AsChart by="country" total="revenue" />
        <input />
      </>,
    );
    api.gate.fail(null);
    api.gate.close();
    await click(button(container, "Try again"));
    const input = container.querySelector("input")!;
    input.focus();
    api.gate.open();
    await settle();
    expect(points(container)).toHaveLength(3);
    expect(document.activeElement).toBe(input);
  });

  it("after Try again without a point the chart itself has the focus, for as long as it has it", async () => {
    const api = await salesServer();
    api.gate.fail(new Error("Too slow"));
    const { container } = await page(api, <AsChart by="country" total={COUNT} />, {
      defaultFilters: { country: eq("DE"), channel: eq("none") },
    });
    api.gate.fail(null);
    const again = button(container, "Try again");
    again.focus();
    await click(again);
    await settle();
    const figure = container.querySelector("figure")!;
    expect(container.querySelector(".as-chart-note")!.textContent).toBe("No matching values");
    expect(document.activeElement).toBe(figure);
    figure.blur();
    expect(figure.hasAttribute("tabindex")).toBe(false);
  });
});

describe("parts of the app", () => {
  const partsOf = (container: ParentNode) =>
    [...container.querySelector("figcaption")!.children].map((part) => part.className);

  it("controls of the app stand between the currencies and the value; without them nothing does", async () => {
    const api = await salesServer();
    const plain = await page(api, <AsChart by="country" total="revenue" />);
    expect(partsOf(plain.container)).toEqual(["as-chart-title", "as-segment", "as-chart-sub"]);
    plain.unmount();

    function Chart() {
      const [type, setType] = useState<"bars" | "pie">("bars");
      return (
        <AsChart
          by="country"
          total="revenue"
          type={type}
          className="as-no-card"
          renderTools={() => (
            <button type="button" onClick={() => setType("pie")}>
              Pie
            </button>
          )}
        />
      );
    }
    const { container } = await page(api, <Chart />);
    expect(container.querySelector("figure")!.className).toBe("as-chart as-card as-no-card");
    expect(partsOf(container)).toEqual([
      "as-chart-title",
      "as-segment",
      "as-chart-tools",
      "as-chart-sub",
    ]);
    const pie = button(container.querySelector(".as-chart-tools")!, "Pie");
    await click(pie);
    expect(container.querySelectorAll(".as-chart-slice")).toHaveLength(3);
    expect(button(container, "Pie")).toBe(pie);
  });

  it("no tools in a head of the app", async () => {
    const { container } = await page(
      await salesServer(),
      <AsChart
        by="country"
        total="revenue"
        renderTools={() => <i />}
        renderHead={({ id, title }) => <h3 id={id}>{title}</h3>}
      />,
    );
    expect(partsOf(container)).toEqual([""]);
    expect(container.querySelector("figcaption i")).toBeNull();
  });

  const Mine = ({ chart, type, labelledby, shown: one, show }: AsChartDrawingProps) => (
    <ul data-type={type} aria-labelledby={labelledby}>
      {chart.points.map((entry) => (
        <li
          key={entry.key}
          title={one === entry ? "shown" : undefined}
          onMouseOver={() => show(entry)}
          onClick={() => chart.choose(entry)}
        >
          {`${entry.text} ${String(entry.entry!.value)}`}
        </li>
      ))}
    </ul>
  );

  it("the drawing of all charts, the drawing of one, the head and the empty state", async () => {
    const { container, table } = await page(
      await salesServer(),
      <>
        <AsChart
          by="country"
          total={SUM}
          renderHead={({ title, shown: one, refs, ref, setRef, id }) => (
            <h3 id={id}>
              {`${title}, ${ref}, ${one?.text}`}
              <button type="button" onClick={() => setRef(refs[1]!.value)}>
                Other
              </button>
            </h3>
          )}
          renderEmpty={() => <b>Nothing</b>}
        />
        <AsChart by="soldAt" total={COUNT}>
          {({ chart }) => <output>{chart.points.length}</output>}
        </AsChart>
      </>,
      { controls: { chart: Mine } },
    );
    const items = () => [...container.querySelectorAll("li")];
    expect(items().map((one) => one.textContent)).toEqual(["empty 900", "FR 892", "DE 672"]);
    const drawing = container.querySelector("ul")!;
    const head = container.querySelector("figcaption")!;
    expect(drawing.dataset.type).toBe("bars");
    // How high a drawing of the app is, we do not know.
    expect(drawing.parentElement!.getAttributeNames()).toEqual(["class", "data-type", "data-own"]);
    expect(drawing.getAttribute("aria-labelledby")).toBe(head.querySelector("h3")!.id);
    expect(container.querySelector("output")!.textContent).toBe("4");
    expect(head.querySelector(".as-chart-value")).toBeNull();
    items()[1]!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    await settle();
    expect(head.textContent).toContain("Revenue by country, EUR, FR");
    expect(items().map((one) => one.title)).toEqual(["", "shown", ""]);
    await click(button(head, "Other"));
    await settle();
    expect(items().map((one) => one.textContent)).toEqual(["DE 212"]);
    await click(items()[0]);
    expect(table.getState().filters).toEqual({ country: eq("DE") });
    table.setFieldFilter("channel", eq("none"));
    await filtered();
    expect(container.querySelector(".as-chart-body")!.innerHTML).toBe("<b>Nothing</b>");
  });

  it("a chart of hooks alone", async () => {
    const seen: unknown[] = [];
    function Own({ limit }: { limit: number }) {
      const chart = useTableChart({ by: { field: "country" }, total: { ...COUNT }, limit });
      const { shown: one, show } = useAsChartShown(chart.points);
      const { listProps, getOptionProps } = useAsChartList({ chart, show });
      seen.push(chart.points);
      return (
        <div {...listProps} title={one?.text}>
          {chart.points.map((entry) => (
            <button key={entry.key} {...getOptionProps(entry)} />
          ))}
        </div>
      );
    }
    let again!: (limit: number) => void;
    function Page() {
      const [limit, setLimit] = useState(10);
      const [, count] = useState(0);
      again = (next) => {
        setLimit(next);
        count((n) => n + 1);
      };
      return <Own limit={limit} />;
    }
    const api = await salesServer();
    const { container, table } = await page(api, <Page />);
    expect(names(container)).toHaveLength(3);
    const { length } = api.aggregate.mock.calls;
    // Options that say the same ask for nothing.
    again(10);
    await settle();
    expect(api.aggregate).toHaveBeenCalledTimes(length);
    // The same numbers again are the same points.
    const before = seen.at(-1);
    table.query({ silent: true });
    await settle();
    expect(api.aggregate.mock.calls.length).toBeGreaterThan(length);
    expect(seen.at(-1)).toBe(before);
    await click(point(container, "DE"));
    expect(table.getState().filters).toEqual({ country: eq("DE") });
    expect(list(container).title).toBe("DE");
    again(1);
    await filtered();
    expect(names(container)).toHaveLength(2);
  });
});

describe("the requests", () => {
  const root = (api: Api, options: UseTableOptions = {}) => (
    <AsTableRoot
      url={api.url}
      clientFactory={api.clientFactory}
      defaultGrouping={{}}
      queryRows={false}
      {...options}
    >
      <AsChart by="soldAt" total="revenue" />
      <AsChart by="country" total="revenue" />
    </AsTableRoot>
  );
  const asked = (api: Api) => api.aggregate.mock.calls.length;

  it("go out once, in StrictMode too, and never for the single rows", async () => {
    const counts = [];
    for (const isStrict of [false, true]) {
      const api = await salesServer();
      const { container, unmount } = await render(
        isStrict ? <StrictMode>{root(api)}</StrictMode> : root(api),
      );
      await settle();
      expect(points(container)).toHaveLength(7);
      expect(api.pages).not.toHaveBeenCalled();
      counts.push(asked(api));
      unmount();
    }
    expect(counts[1]).toBe(counts[0]);
    // The currencies once for both, then the points of each.
    expect(counts[0]).toBe(3);
  });

  it("are none without a chart, and none without a grouping", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const api = await salesServer();
    await page(api, null);
    expect(asked(api)).toBe(0);
    const { container, table } = await page(api, <AsChart by="country" total="revenue" />, {
      defaultGrouping: undefined,
    });
    expect(asked(api)).toBe(0);
    expect(container.querySelector(".as-chart-body")!.innerHTML).toBe("");
    const held = await page(api, <AsChart by="country" total="revenue" />, { blockQuery: true });
    expect(asked(api)).toBe(0);
    expect(held.container.querySelector(".as-chart-body")!.innerHTML).toBe("");
    table.set({ grouping: { by: [], totals: [] } });
    await settle();
    expect(points(container)).toHaveLength(3);
  });

  it("wait for the browser, which takes over the page of a server", async () => {
    const errors = vi.spyOn(console, "error");
    const api = await salesServer();
    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = renderToString(root(api));
    expect(container.querySelectorAll(".as-chart-loading")).toHaveLength(2);
    await settle();
    expect([api.meta.mock.calls.length, asked(api)]).toEqual([0, 0]);
    const recovered: unknown[] = [];
    const view = hydrateRoot(container, root(api), {
      onRecoverableError: (error) => recovered.push(error),
    });
    await settle();
    await settle();
    expect(points(container)).toHaveLength(7);
    expect(recovered).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
    view.unmount();
  });

  it("go out again for a chart that comes back, and are cancelled with one that goes", async () => {
    const api = await salesServer();
    const view = await render(root(api));
    await settle();
    const length = asked(api);
    await view.rerender(null);
    await view.rerender(root(api));
    await settle();
    expect(points(view.container)).toHaveLength(7);
    expect(asked(api)).toBe(2 * length);
    api.gate.close();
    await view.rerender(null);
    await view.rerender(root(api));
    await view.rerender(null);
    await settle();
    const signals = api.aggregate.mock.calls.slice(2 * length).map(([, more]) => more!.signal);
    expect(signals.length).toBeGreaterThan(0);
    expect(signals.every((signal) => signal.aborted)).toBe(true);
    api.gate.open();
  });
});
