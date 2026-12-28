import { StrictMode, useState, type ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AsAnalyticalTable,
  AsChart,
  AsKpis,
  AsTableRoot,
  kpiPointAt,
  useTable,
  useTableKpis,
  type AsKpisProps,
  type AsTableHandle,
  type GroupingTotal,
  type Kpi,
  type KpiTile,
  type UseTableOptions,
} from "../index";
import { button, choose, click, render, settle } from "./helpers";
import { COUNT } from "./sales-page";
import { salesServer, type SaleRow } from "./sales";
import { Tiles, TILES } from "./tiles";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 9, 9, 12, 40) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const eq = (value: string) => [{ type: "eq" as const, value: [value] }];
type Api = Awaited<ReturnType<typeof salesServer>>;

/**
 * On the 5th of each month from January 2025 to October 2026: Germany in euros, more in the second
 * year, and France in dollars, a little less.
 */
function rowsOf(): SaleRow[] {
  const months = Array.from({ length: 22 }, (_, i) => i);
  return months.flatMap((month) => {
    const isNew = month >= 12;
    const soldAt = Date.UTC(2025, month, 5, 9);
    const id = month * 3;
    const euros = { country: "DE", currency: "EUR", soldAt, score: isNew ? 4 : 2 };
    return [
      { ...euros, id: id + 1, channel: "web", revenue: isNew ? "120.5" : "100" },
      { ...euros, id: id + 2, channel: "store", revenue: "20" },
      {
        id: id + 3,
        country: "FR",
        channel: "web",
        soldAt,
        currency: "USD",
        revenue: isNew ? "97" : "100",
        score: 2,
      },
    ] satisfies SaleRow[];
  });
}
const openSales = () => salesServer(rowsOf());

const YEAR = { soldAt: eq("year") };

async function page(api: Api, children: ReactNode, options: UseTableOptions = {}) {
  let table!: AsTableHandle;
  function Page() {
    const own = useTable({
      url: api.url,
      clientFactory: api.clientFactory,
      defaultGrouping: {},
      defaultFilters: YEAR,
      queryRows: false,
      ...options,
    });
    table = own;
    return <AsTableRoot table={own}>{children}</AsTableRoot>;
  }
  const view = await render(<Page />);
  // The first table loads the rules of a grouping.
  await vi.waitFor(() => expect(table.getState().loadingMetadata).toBe(false));
  await settle();
  await settle();
  return { ...view, table };
}

type Meta = Record<string, any>;
/** A server whose `/meta` says something else. */
async function changed(change: (meta: Meta) => void) {
  const api = await openSales();
  const meta = structuredClone(await api.meta()) as Meta;
  change(meta);
  api.meta.mockResolvedValue(meta as never);
  return api;
}

const all = (root: ParentNode, selector: string) => [
  ...root.querySelectorAll<HTMLElement>(selector),
];
const textOf = (element: Element | null) => element?.textContent?.replaceAll(/\s+/g, " ").trim();
const tilesOf = (root: ParentNode) => all(root, ".as-kpi");
const partOf = (tile: Element, part: string) => textOf(tile.querySelector(`.as-kpi-${part}`));
const amounts = (root: ParentNode) => tilesOf(root).map((tile) => partOf(tile, "amount"));
const changes = (root: ParentNode) => tilesOf(root).map((tile) => partOf(tile, "change"));
const pressed = (root: ParentNode) =>
  tilesOf(root).map((tile) => tile.getAttribute("aria-pressed"));
const section = (root: ParentNode) => root.querySelector<HTMLElement>(".as-kpis")!;
const busy = (root: ParentNode) => section(root).getAttribute("aria-busy");
const period = (root: ParentNode) => textOf(root.querySelector(".as-kpis-period"));
const bones = (root: ParentNode) => all(root, ".as-kpi-bone").length;
const asked = (api: Api) => api.aggregate.mock.calls.length;
/** The table waits a moment for more filters. */
const filtered = async () => {
  await new Promise((resolve) => setTimeout(resolve, 600));
  await settle();
  await settle();
};

it("`compare` is required: the developer says it for each", async () => {
  // @ts-expect-error `compare` is missing.
  const missing: AsKpisProps = { tiles: TILES };
  const off: AsKpisProps = { tiles: TILES, compare: false };
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const api = await openSales();
  for (const props of [off, missing]) {
    expect(warn).not.toHaveBeenCalled();
    const { container, unmount } = await page(api, <AsKpis {...props} />);
    expect(period(container)).toBe("Jan 1 – Oct 9, 2026. Lines: Oct 2025 – Sep 2026.");
    unmount();
  }
  expect(warn.mock.calls.join()).toContain("needs `compare`");
});

describe("a tile", () => {
  it("has a name, a number, its change with a verdict, and a line", async () => {
    const { container } = await page(await openSales(), <Tiles className="mine" id="top" />);
    const root = section(container);
    expect([root.tagName, root.className, root.id, root.getAttribute("aria-label")]).toEqual([
      "SECTION",
      "as-kpis mine",
      "top",
      "Key figures",
    ]);
    expect(busy(container)).toBeNull();
    expect(period(container)).toBe(
      "Jan 1 – Oct 9, 2026 compared with Jan 1 – Oct 9, 2025. Lines: Oct 2025 – Sep 2026.",
    );
    expect(root.querySelector(".as-kpis-period")!.getAttribute("role")).toBe("status");

    const [revenue, sales, score] = tilesOf(container);
    expect(revenue!.outerHTML).toMatch(/^<div class="as-kpi as-card" title="€1,405.00">/);
    expect([...revenue!.children].map((part) => [part.tagName, part.className])).toEqual([
      ["SPAN", "as-kpi-label"],
      ["SPAN", "as-kpi-amount"],
      ["SPAN", "as-kpi-change"],
      ["SPAN", "as-kpi-line"],
    ]);
    expect([partOf(revenue!, "name"), partOf(revenue!, "ref")]).toEqual(["Revenue", "EUR"]);
    expect([partOf(sales!, "name"), partOf(sales!, "ref")]).toEqual(["Sales", "all currencies"]);
    expect(amounts(container)).toEqual(["€1,405", "30", "3.33"]);
    const amount = revenue!.querySelector<HTMLElement>(".as-kpi-amount")!;
    expect(amount.style.getPropertyValue("--as-kpi-chars")).toBe("6");

    // The word of the status is for a screen reader.
    expect(changes(container)).toEqual(["+17%from €1,200", "0.0%from 30", "+67%from 2"]);
    const badges = all(container, ".as-status-badge");
    expect(badges.map((badge) => badge.dataset.asStatus)).toEqual(["good", "neutral", "neutral"]);
    expect(badges.map((badge) => badge.title)).toEqual(["Good", "No change", ""]);
    expect(badges.map((badge) => !!badge.querySelector(".as-status-icon"))).toEqual([
      true,
      true,
      false,
    ]);

    const line = score!.querySelector(".as-kpi-line")!;
    expect(line.getAttribute("aria-hidden")).toBe("true");
    const svg = line.querySelector("svg.as-chart-lines")!;
    expect([svg.getAttribute("viewBox"), svg.getAttribute("preserveAspectRatio")]).toEqual([
      "0 0 100 100",
      "none",
    ]);
    expect([...svg.children].map((path) => path.getAttribute("class"))).toEqual([
      "as-kpi-area",
      "as-chart-line",
    ]);
    const dot = line.querySelector<HTMLElement>(".as-chart-dot")!;
    expect([dot.style.left, dot.style.getPropertyValue("--as-chart-y")]).toEqual([
      "99%",
      expect.stringMatching(/%$/),
    ]);
    // It may be a button: nothing but `span` is allowed in one.
    expect(all(revenue!, ":not(span, svg, path)")).toEqual([]);
  });

  it("is judged by the page: less is better, a tolerance, a function, a target", async () => {
    const { container } = await page(
      await openSales(),
      <Tiles
        tiles={[
          { total: "revenue", better: "less" },
          { total: "revenue", better: "less", tolerance: 0.2 },
          {
            total: "revenue",
            status: ({ change }) => ({ status: "info", text: `${change! > 0}` }),
          },
          { total: "revenue", better: "more", target: () => 1500 },
          {
            total: "revenue",
            better: "more",
            target: ({ filters }) => (filters.country ? 1 : null),
          },
        ]}
      />,
    );
    expect(all(container, ".as-status-badge").map((badge) => badge.dataset.asStatus)).toEqual([
      "error",
      "warning",
      "info",
      "error",
      "good",
    ]);
    expect(changes(container).slice(2, 4)).toEqual(["+17%from €1,200", "94%of the target €1,500"]);
  });

  it("says why nothing is compared, and is as high as before", async () => {
    const { container, table } = await page(await openSales(), <Tiles />);
    table.setFieldFilter("soldAt", []);
    await filtered();
    expect(period(container)).toMatch(/^All time\./);
    expect(changes(container)).toEqual(["", "", ""]);
    expect(all(container, ".as-kpi-change")).toHaveLength(3);
    expect(all(container, ".as-kpi-line svg")).toHaveLength(3);
  });

  it("of a field this user may not see is not there; with none left nothing is", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const api = await changed(({ type, fields }) => {
      delete type.type.props.revenue;
      delete fields.revenue;
    });
    const { container, unmount } = await page(api, <Tiles />);
    expect(tilesOf(container).map((tile) => partOf(tile, "name"))).toEqual([
      "Sales",
      "Average score",
    ]);
    unmount();
    const none = await page(api, <Tiles tiles={[{ total: "revenue" }]} />);
    expect(none.container.innerHTML).toBe("");
    expect(warn).toHaveBeenCalled();
  });
});

describe("choosing", () => {
  function Both({ tiles, start }: { tiles: KpiTile[]; start?: string | GroupingTotal }) {
    const [total, setTotal] = useState(start);
    told = total;
    return (
      <>
        <AsKpis tiles={tiles} compare="year" total={total} onTotalChange={setTotal} />
        <AsChart by="country" total={total} />
      </>
    );
  }
  let told: string | GroupingTotal | undefined;

  it("a click gives back the total as it was written, and the chart shows it", async () => {
    const api = await openSales();
    const { container } = await page(api, <Both tiles={TILES} start="revenue" />);
    expect(tilesOf(container).map((tile) => tile.tagName)).toEqual(["BUTTON", "BUTTON", "BUTTON"]);
    expect(tilesOf(container)[0]!.getAttribute("type")).toBe("button");
    expect(pressed(container)).toEqual(["true", "false", "false"]);
    const title = () => container.querySelector(".as-chart-title")!.textContent;
    expect(title()).toBe("Revenue by country");

    const [first, second] = tilesOf(container);
    second!.focus();
    await click(second);
    await settle();
    expect(told).toBe(TILES[1]!.total);
    expect(pressed(container)).toEqual(["false", "true", "false"]);
    expect(title()).toBe("Rows by country");
    expect(tilesOf(container)).toEqual([first, second, expect.anything()]);
    expect(document.activeElement).toBe(second);
    await click(first);
    expect(told).toBe("revenue");
  });

  it("a click on the chosen one changes nothing", async () => {
    const onTotalChange = vi.fn();
    const { container } = await page(
      await openSales(),
      <Tiles total={{ ...COUNT }} onTotalChange={onTotalChange} />,
    );
    await click(tilesOf(container)[1]!);
    expect(onTotalChange).not.toHaveBeenCalled();
    await click(tilesOf(container)[0]!);
    expect(onTotalChange.mock.calls).toEqual([["revenue"]]);
    // The page has ignored it.
    expect(pressed(container)).toEqual(["false", "true", "false"]);
  });

  it("the tiles are buttons with `total` or `onTotalChange`; one that is no tile presses none", async () => {
    const api = await openSales();
    const given: [Partial<AsKpisProps>, (string | null)[]][] = [
      [{}, [null, null, null]],
      [{ onTotalChange: () => {} }, ["false", "false", "false"]],
      [{ total: { fn: "max", field: "score" } }, ["false", "false", "false"]],
      [{ total: "score" }, ["false", "false", "true"]],
    ];
    for (const [props, expected] of given) {
      const { container, unmount } = await page(api, <Tiles {...props} />);
      expect(pressed(container)).toEqual(expected);
      unmount();
    }
  });

  it("the focus stays on a tile when new numbers come", async () => {
    const { container, table } = await page(await openSales(), <Tiles total="revenue" />);
    const tile = tilesOf(container)[2]!;
    tile.focus();
    table.setFieldFilter("country", eq("FR"));
    await filtered();
    expect(amounts(container)[1]).toBe("10");
    expect(document.activeElement).toBe(tile);
  });
});

describe("the states", () => {
  it("names and three bones per tile at first; the numbers wait for nothing else", async () => {
    const api = await openSales();
    api.gate.close();
    const { container } = await page(api, <Tiles />);
    expect(busy(container)).toBe("true");
    expect(tilesOf(container).map((tile) => partOf(tile, "name"))).toEqual([
      "Revenue",
      "Sales",
      "Average score",
    ]);
    expect(bones(container)).toBe(9);
    expect([period(container), tilesOf(container)[0]!.title]).toEqual(["", ""]);
    api.gate.open();
    await settle();
    await settle();
    expect([busy(container), bones(container)]).toEqual([null, 0]);
  });

  it("the numbers stand while the change and the line are on their way", async () => {
    const api = await openSales();
    const answer = api.aggregate.getMockImplementation()!;
    let go!: () => void;
    const later = new Promise<void>((resolve) => (go = resolve));
    const isLater = (query: unknown) => {
      const from = /"\$gte":(\d+)/.exec(JSON.stringify(query))?.[1];
      // The line begins in October, the period before in January of 2025.
      return Number(from) < Date.UTC(2025, 11, 30);
    };
    api.aggregate.mockImplementation(async (query, options) => {
      if (isLater(query)) await later;
      return answer(query, options);
    });
    const { container } = await page(api, <Tiles />);
    expect(amounts(container)[0]).toBe("€1,405");
    expect([busy(container), bones(container), changes(container)[0]]).toEqual([null, 0, ""]);
    expect(all(container, ".as-kpi-line svg")).toHaveLength(0);
    go();
    await settle();
    await settle();
    expect(changes(container)[0]).toContain("+17%");
    expect(all(container, ".as-kpi-line svg")).toHaveLength(3);
  });

  it("with a filter the old numbers fade, and stay until the new ones come", async () => {
    const api = await openSales();
    const { container, table } = await page(api, <Tiles />);
    const tiles = () => container.querySelector(".as-kpis-tiles")!.className;
    api.gate.close();
    table.setFieldFilter("country", eq("DE"));
    await filtered();
    expect([tiles(), busy(container), amounts(container)[1]]).toEqual([
      "as-kpis-tiles as-kpis-busy",
      null,
      "30",
    ]);
    api.gate.open();
    await settle();
    await settle();
    expect([tiles(), amounts(container)[1]]).toEqual(["as-kpis-tiles", "20"]);
  });

  it("says that it failed, and asks again without losing the focus", async () => {
    const api = await openSales();
    api.gate.fail(new Error("Too slow"));
    const { container } = await page(api, <Tiles total="revenue" />);
    const alert = () => container.querySelector(".as-kpis-tiles + .as-kpis-error.as-card")!;
    expect(alert().getAttribute("role")).toBe("alert");
    expect(alert().querySelector("[title]")!.getAttribute("title")).toBe("Too slow");
    expect(textOf(alert())).toBe("The key figures could not be loaded.Try again");
    // They keep the height.
    expect(tilesOf(container)).toHaveLength(3);
    const again = button(container, "Try again");
    again.focus();
    await click(again);
    await settle();
    expect(document.activeElement).toBe(button(container, "Try again"));
    api.gate.fail(null);
    await click(button(container, "Try again"));
    await settle();
    await settle();
    expect(alert()).toBeNull();
    expect(amounts(container)[0]).toBe("€1,405");
    expect(section(container).contains(document.activeElement)).toBe(true);
  });
});

it('a table that does not tell its fields has the error, the height, and "Try again"', async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const api = await openSales();
  const read = api.meta.getMockImplementation()!;
  api.meta.mockRejectedValue(new Error("Not today"));
  const { container } = await page(api, <Tiles />, { onError: () => {} });
  const alert = container.querySelector(".as-kpis-error")!;
  expect(textOf(alert)).toBe("The key figures could not be loaded.Try again");
  expect(alert.querySelector("[title]")!.getAttribute("title")).toBe("Not today");
  expect(tilesOf(container)).toHaveLength(3);
  expect(all(container, ".as-kpi-line")).toHaveLength(3);
  api.meta.mockImplementation(read);
  await click(alert.querySelector<HTMLElement>("button")!);
  await vi.waitFor(() => expect(container.querySelector("[role=alert]")).toBeNull());
  await vi.waitFor(() => expect(textOf(tilesOf(container)[0]!)).toMatch(/\d/u));
});

describe("the currency", () => {
  const switches = (root: ParentNode) =>
    all(root, ".as-segment").map((group) =>
      [...group.children].map((one) => [one.textContent, one.getAttribute("aria-pressed")]),
    );

  it("one switch for the tiles and the charts, which asks for nothing", async () => {
    const api = await openSales();
    const { container } = await page(
      api,
      <>
        <Tiles />
        <AsChart by="country" total="revenue" />
      </>,
    );
    expect(switches(container)).toEqual([
      [
        ["EUR", "true"],
        ["USD", "false"],
      ],
    ]);
    const group = container.querySelector(".as-kpis-head > .as-segment")!;
    expect([group.getAttribute("role"), group.getAttribute("aria-label")]).toEqual([
      "group",
      "Currency",
    ]);
    const points = () =>
      all(container, "[role=option]").map((one) => one.getAttribute("aria-label"));
    expect(points()).toEqual(["DE: €1,405.00"]);
    const tilesAsk = asked(api);
    await click(button(container, "USD"));
    await settle();
    await settle();
    expect(amounts(container)).toEqual(["$970.00", "30", "3.33"]);
    expect(changes(container)[0]).toBe("-3.0%from $1,000");
    expect(points()).toEqual(["FR: $970.00"]);
    // The chart alone has one currency at a time.
    expect(asked(api) - tilesAsk).toBeLessThanOrEqual(1);
  });

  it("one without sales stays, and cannot be chosen", async () => {
    const { container, table } = await page(await openSales(), <Tiles />);
    table.setFieldFilter("country", eq("DE"));
    await filtered();
    const [euro, dollar] = all(container, ".as-segment-btn") as HTMLButtonElement[];
    expect([euro!.disabled, euro!.title]).toEqual([false, ""]);
    expect([dollar!.disabled, dollar!.title]).toEqual([true, "No rows with these filters"]);
  });

  it("a single one needs no switch, and more than five are a list", async () => {
    const one = await page(await openSales(), <Tiles />, { forceFilters: { currency: "EUR" } });
    expect(one.container.querySelector(".as-segment, select")).toBeNull();
    one.unmount();
    const currencies = ["EUR", "USD", "GBP", "CHF", "SEK", "NOK"];
    const rows = rowsOf().map((row, i) => ({ ...row, currency: currencies[i % 6]! }));
    const { container } = await page(await salesServer(rows), <Tiles />);
    const list = container.querySelector<HTMLSelectElement>("select.as-segment-select")!;
    expect([list.getAttribute("aria-label"), list.options.length]).toEqual(["Currency", 6]);
    expect(container.querySelector(".as-segment")).toBeNull();
    const other = [...list.options].find((option) => option.value !== list.value)!.value;
    await choose(list, other);
    await settle();
    expect(partOf(tilesOf(container)[0]!, "ref")).toBe(other);
    expect(list.value).toBe(other);
  });

  it("is that of two groups of tiles with another `compare`, and of the charts again without them", async () => {
    let set!: (has: boolean) => void;
    function Page() {
      const [has, setHas] = useState(true);
      set = setHas;
      return (
        <>
          {has && <Tiles data-testid="year" />}
          {has && <Tiles compare="before" />}
          <AsChart by="country" total="revenue" />
        </>
      );
    }
    const { container } = await page(await openSales(), <Page />, {
      defaultFilters: { soldAt: eq("2026-09") },
    });
    const [year, before] = all(container, ".as-kpis");
    expect([period(year!), period(before!)]).toEqual([
      expect.stringContaining("compared with September 2025."),
      expect.stringContaining("compared with August 2026."),
    ]);
    await click(button(before!, "USD"));
    await settle();
    expect([amounts(year!)[0], amounts(before!)[0]]).toEqual(["$97.00", "$97.00"]);
    expect(all(container, ".as-chart .as-segment")).toHaveLength(0);
    set(false);
    await settle();
    await settle();
    expect(all(container, ".as-chart .as-segment")).toHaveLength(1);
  });
});

describe("the pointer on a line", () => {
  async function pointer(element: Element, type: string, init: PointerEventInit = {}) {
    const base = { bubbles: true, pointerType: "mouse", isPrimary: true };
    (element.firstElementChild ?? element).dispatchEvent(
      new PointerEvent(type, { ...base, ...init }),
    );
    await settle();
  }

  it("shows the month in place of the change; a finger does nothing", async () => {
    const { container } = await page(await openSales(), <Tiles />);
    const [first, second] = tilesOf(container);
    const line = first!.querySelector(".as-kpi-line")!;
    vi.spyOn(line, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, 40));
    const dot = () => line.querySelector<HTMLElement>(".as-chart-dot")!.style.left;
    const before = partOf(first!, "change");

    await pointer(line, "pointermove", { pointerType: "touch", clientX: 0 });
    expect([partOf(first!, "change"), dot()]).toEqual([before, "99%"]);
    await pointer(line, "pointermove", { clientX: 1 });
    expect([partOf(first!, "change"), dot()]).toEqual(["Oct 2025: €120.00", "1%"]);
    expect(first!.querySelector(".as-kpi-change")!.innerHTML).toMatch(
      /^<span class="as-kpi-note">/,
    );
    expect(partOf(second!, "change")).not.toContain("Oct 2025");
    await pointer(line, "pointerout", { relatedTarget: document.body });
    expect([partOf(first!, "change"), dot()]).toEqual([before, "99%"]);
  });
});

describe("parts of the app", () => {
  it("the content of a tile, which may use hooks", async () => {
    function Mine({ kpi }: { kpi: Kpi }) {
      const [word] = useState("is");
      return <em>{`${kpi.label} ${word} ${kpi.text}`}</em>;
    }
    const { container } = await page(
      await openSales(),
      <Tiles total="revenue" renderTile={(kpi) => <Mine kpi={kpi} />} />,
    );
    expect(tilesOf(container)[0]!.outerHTML).toBe(
      '<button type="button" class="as-kpi as-card" aria-pressed="true" title="€1,405.00">' +
        "<em>Revenue is €1,405</em></button>",
    );
  });

  it("tiles of the hook alone", async () => {
    const seen: Kpi[][] = [];
    function Own() {
      const { tiles, switches } = useTableKpis({ tiles: TILES, compare: "year" });
      const [month, setMonth] = useState("");
      seen.push(tiles);
      return (
        <>
          <button onClick={() => switches[0]!.set("USD")}>Dollars</button>
          <output>{tiles.map(({ label, text }) => `${label} ${text}`).join()}</output>
          <i onPointerMove={(event) => setMonth(kpiPointAt(tiles[0]!.line, event)!.text)}>
            {month}
          </i>
        </>
      );
    }
    const { container, table } = await page(await openSales(), <Own />);
    const output = container.querySelector("output")!;
    expect(output.textContent).toBe("Revenue €1,405,Sales 30,Average score 3.33");
    // The same numbers again are the same tiles.
    const before = seen.at(-1);
    table.query({ silent: true });
    await settle();
    await settle();
    expect(seen.at(-1)).toBe(before);
    await click(button(container, "Dollars"));
    expect(output.textContent).toContain("Revenue $970");
    const line = container.querySelector("i")!;
    vi.spyOn(line, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, 40));
    line.dispatchEvent(
      new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse", clientX: 199 }),
    );
    await settle();
    expect(line.textContent).toBe("Sep 2026: $97.00");
  });
});

describe("the requests", () => {
  const root = (api: Api, children: ReactNode = <Tiles total="revenue" />) => (
    <AsTableRoot
      url={api.url}
      clientFactory={api.clientFactory}
      defaultGrouping={{}}
      defaultFilters={YEAR}
      queryRows={false}
    >
      {children}
    </AsTableRoot>
  );

  it("go out once, in StrictMode too", async () => {
    const counts = [];
    for (const isStrict of [false, true]) {
      const api = await openSales();
      const { container, unmount } = await render(
        isStrict ? <StrictMode>{root(api)}</StrictMode> : root(api),
      );
      await vi.waitFor(() => expect(changes(container)[0]).toContain("+17%"));
      await settle();
      expect(api.pages).not.toHaveBeenCalled();
      counts.push(asked(api));
      unmount();
    }
    expect(counts[1]).toBe(counts[0]);
    // Now, before and the line, each without and with a currency; the currencies of all rows and of
    // the filtered ones; whether there were rows in time.
    expect(counts[0]).toBe(9);
  });

  it("inline tiles with functions ask for nothing again, and the last functions are called", async () => {
    const api = await openSales();
    let set!: (target: number) => void;
    let renders = 0;
    function Page() {
      const [target, setTarget] = useState(1000);
      const [chosen, setChosen] = useState<string | GroupingTotal>();
      set = setTarget;
      renders++;
      return (
        <AsKpis
          compare="year"
          tiles={[
            { total: { fn: "sum", field: "revenue" }, better: "more", target: () => target },
            { total: { ...COUNT }, status: () => (target > 1000 ? "info" : "good") },
          ]}
          total={chosen}
          onTotalChange={(next) => setChosen(next)}
        />
      );
    }
    const errors = vi.spyOn(console, "error");
    const { container } = await page(api, <Page />);
    const [length, before] = [asked(api), renders];
    const statuses = () =>
      all(container, ".as-status-badge").map((badge) => badge.dataset.asStatus);
    expect(statuses()).toEqual(["good", "good"]);
    set(1410);
    await settle();
    expect(statuses()).toEqual(["warning", "info"]);
    expect(changes(container)[0]).toContain("of the target €1,410");
    await click(tilesOf(container)[1]);
    await settle();
    expect(pressed(container)).toEqual(["false", "true"]);
    expect([asked(api), renders]).toEqual([length, before + 2]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("another `compare` asks for the period before alone", async () => {
    const api = await openSales();
    let set!: (compare: "before" | false) => void;
    function Page() {
      const [compare, setCompare] = useState<"year" | "before" | false>("year");
      set = setCompare;
      return <Tiles compare={compare} />;
    }
    const { container } = await page(api, <Page />, { defaultFilters: { soldAt: eq("2026-09") } });
    const length = asked(api);
    set("before");
    await settle();
    await settle();
    expect(asked(api) - length).toBeLessThanOrEqual(3);
    expect(period(container)).toContain("compared with August 2026.");
    const after = asked(api);
    set(false);
    await settle();
    expect(asked(api)).toBe(after);
    expect(changes(container)).toEqual(["", "", ""]);
  });

  it("wait for the browser, which takes over the page of a server", async () => {
    const errors = vi.spyOn(console, "error");
    const api = await openSales();
    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = renderToString(root(api));
    expect(tilesOf(container)).toHaveLength(3);
    expect(tilesOf(container)[1]!.tagName).toBe("BUTTON");
    // The labels of the fields are not known yet: only the name of the page is there.
    const names = () => tilesOf(container).map((tile) => partOf(tile, "name"));
    expect(names()).toEqual(["", "Sales", ""]);
    expect([bones(container), busy(container)]).toEqual([3 * 3 + 2, "true"]);
    expect(pressed(container)).toEqual(["true", "false", "false"]);
    const [first] = tilesOf(container);
    await settle();
    expect([api.meta.mock.calls.length, asked(api)]).toEqual([0, 0]);
    const recovered: unknown[] = [];
    const view = hydrateRoot(container, root(api), {
      onRecoverableError: (error) => recovered.push(error),
    });
    await vi.waitFor(() => expect(changes(container)[0]).toContain("+17%"));
    expect(names()).toEqual(["Revenue", "Sales", "Average score"]);
    expect(tilesOf(container)[0]).toBe(first);
    expect(recovered).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
    view.unmount();
  });
});

describe("a server that can do less", () => {
  it("without periods there is no line, no place for it, and no request", async () => {
    const api = await changed((meta) => (meta.bucketUnits = []));
    const { container } = await page(api, <Tiles />);
    expect(container.querySelector(".as-kpi-line, [role=alert]")).toBeNull();
    expect(changes(container)[0]).toBe("+17%from €1,200");
    expect(period(container)).not.toContain("Lines");
    expect(JSON.stringify(api.aggregate.mock.calls)).not.toContain("month");
  });

  it("without `count` the other tiles stand", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const api = await changed((meta) => (meta.aggregateFns = ["sum", "avg", "min", "max"]));
    const { container } = await page(api, <Tiles />);
    expect(amounts(container)).toEqual(["€1,405", "3.33"]);
    expect(changes(container)[0]).toBe("+17%from €1,200");
    expect(container.querySelector("[role=alert]")).toBeNull();
  });

  it("data that begin too late are not compared, with their day only where the server knows it", async () => {
    const rows = rowsOf().filter(({ soldAt }) => soldAt > Date.UTC(2025, 2, 1));
    for (const fns of [[], ["first", "last"]]) {
      const api = await salesServer(rows);
      const meta = structuredClone(await api.meta()) as Meta;
      meta.aggregateFns.push(...fns);
      api.meta.mockResolvedValue(meta as never);
      const { container, unmount } = await page(api, <Tiles />);
      expect(period(container)).toContain(
        fns.length > 0
          ? "The data begin only on Mar 5, 2025, so nothing is compared."
          : "The data begin too late for a comparison.",
      );
      expect(changes(container)).toEqual(["", "", ""]);
      unmount();
    }
  });
});

describe("the line above the tiles", () => {
  it("goes when it never has anything to say", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const api = await salesServer(rowsOf().filter(({ currency }) => currency === "EUR"));
    const { container, table } = await page(api, <Tiles date="nothing" />);
    const has = () => !!container.querySelector(".as-kpis-head");
    expect([has(), tilesOf(container).length > 0]).toEqual([false, true]);
    table.set({ filters: { channel: eq("web") } });
    await filtered();
    expect(has()).toBe(false);
  });
});

describe("a search, where the server has no totals for it", () => {
  const SENTENCE = "There are no totals while you search.";
  const noSearch = () => changed((meta) => void (meta.aggregateSearch = false));
  const clears = (root: ParentNode) =>
    all(root, "button").filter((one) => one.textContent === "Clear search");

  it("is said once, with a button that takes the text away; all others have a dash", async () => {
    const api = await noSearch();
    let show!: (isShown: boolean) => void;
    function Parts() {
      const [isShown, setShown] = useState(true);
      show = setShown;
      return (
        <>
          {isShown && <Tiles />}
          <AsChart by="country" total="revenue" />
          <AsAnalyticalTable bar={false} />
        </>
      );
    }
    const { container, table } = await page(api, <Parts />);
    const before = amounts(container);
    const count = asked(api);
    table.set({ searchTerm: "tea" });
    await filtered();
    expect(asked(api)).toBe(count);

    const note = container.querySelector(".as-kpis-error")!;
    expect([note.getAttribute("role"), note.textContent]).toEqual([
      "status",
      `${SENTENCE}Clear search`,
    ]);
    expect(clears(container)).toHaveLength(1);
    // The others say it to those who ask: by the pointer, or with a screen reader.
    const dashes = all(container, ".as-no-totals");
    expect(dashes.map((one) => one.title)).toEqual([SENTENCE, SENTENCE]);
    for (const dash of dashes) {
      expect(dash.querySelector("[aria-hidden]")!.textContent).toBe("–");
      expect(dash.querySelector(".as-sr-only")!.textContent).toBe(SENTENCE);
      expect(dash.closest("[role=status],[role=alert]")).toBeNull();
    }
    expect(container.textContent).not.toContain("Try again");
    expect(container.textContent).not.toContain("No matching values");

    // Without the tiles the chart says it, and gives it back.
    show(false);
    await settle();
    expect(container.querySelector("figure .as-chart-note[role=status]")!.textContent).toContain(
      SENTENCE,
    );
    expect([clears(container).length, all(container, ".as-no-totals").length]).toEqual([1, 1]);
    show(true);
    await settle();
    expect(container.querySelector("figure [role=status]")).toBeNull();
    expect(clears(container)).toHaveLength(1);

    await click(clears(container)[0]!);
    await filtered();
    expect([table.getState().searchTerm, amounts(container)]).toEqual(["", before]);
    expect(container.textContent).not.toContain(SENTENCE);
    expect(container.querySelector("tfoot")).not.toBeNull();
  });

  it("the table alone has its usual place for it", async () => {
    const { container, table } = await page(await noSearch(), <AsAnalyticalTable />, {
      defaultGrouping: { by: ["country"] },
      defaultSearchTerm: "tea",
    });
    const empty = container.querySelector(".as-table-empty[role=status]")!;
    expect(empty.querySelector(".as-vh-empty-title")!.textContent).toBe(SENTENCE);
    await click(clears(empty)[0]!);
    await filtered();
    expect(table.getState().searchTerm).toBe("");
    expect(container.querySelector(".as-table-empty")).toBeNull();
  });
});
