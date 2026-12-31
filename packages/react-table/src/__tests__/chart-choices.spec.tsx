import { StrictMode, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsChart,
  AsTableRoot,
  useTable,
  type AsChartProps,
  type AsTableHandle,
  type GroupingField,
  type GroupingTotal,
} from "../index";
import { click, press, render, settle } from "./helpers";
import { salesServer } from "./sales";

// The title of a chart as a button: `byChoices` and `totalChoices`.

afterEach(() => vi.restoreAllMocks());

const COUNT = { fn: "count", field: "*" } as const;
const MONTH = { field: "soldAt", period: "month" } as const;
const CHOICES = {
  byChoices: [MONTH, "country", "channel"],
  totalChoices: ["revenue", COUNT],
} satisfies AsChartProps;

async function open(Chart: () => React.ReactNode, isStrict = false) {
  const api = await salesServer();
  let table!: AsTableHandle;
  function Page() {
    table = useTable({
      url: api.url,
      clientFactory: api.clientFactory,
      defaultGrouping: {},
      queryRows: false,
    });
    return (
      <AsTableRoot table={table}>
        <Chart />
      </AsTableRoot>
    );
  }
  const view = await render(
    isStrict ? (
      <StrictMode>
        <Page />
      </StrictMode>
    ) : (
      <Page />
    ),
  );
  await vi.waitFor(() => expect(table.getState().loadingMetadata).toBe(false));
  await settle();
  const { container } = view;
  const button = () => container.querySelector<HTMLElement>(".as-chart-title button")!;
  const menu = () => document.querySelector<HTMLElement>("[role=menu]");
  const items = () => [...(menu()?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? [])];
  const entries = () =>
    items().map((item) => {
      const text = item.textContent!.replaceAll("\u00a0", " ").trim();
      return item.getAttribute("aria-checked") === "true" ? `*${text}` : text;
    });
  const choose = async (text: string) => {
    if (!menu()) await click(button());
    await click(items().find((item) => item.textContent!.includes(text))!);
    await settle();
  };
  const title = () => {
    const id = container.querySelector("figure")!.getAttribute("aria-labelledby")!;
    return document.getElementById(id)!.textContent;
  };
  return { ...view, table, button, menu, items, entries, choose, title };
}

describe("the title with choices", () => {
  it("is a button with a menu of two lists; the chart keeps its name", async () => {
    const { button, menu, entries, title } = await open(() => <AsChart {...CHOICES} />);
    expect(title()).toBe("Revenue by month");
    expect([button().getAttribute("aria-haspopup"), menu()]).toEqual(["menu", null]);
    await click(button());
    expect(menu()!.getAttribute("aria-label")).toBe("Change this chart");
    const groups = [...menu()!.querySelectorAll("[role=group]")];
    expect(groups.map((group) => group.getAttribute("aria-label"))).toEqual(["By", "Shows"]);
    expect(entries()).toEqual(["*Sold at Month", "Country", "Channel", "*Revenue", "Rows"]);
  });

  it("a choice shows the other chart, and the title has the focus again", async () => {
    const { container, button, menu, choose, title } = await open(
      () => <AsChart {...CHOICES} />,
      true,
    );
    button().focus();
    await choose("Country");
    expect([title(), menu()]).toEqual(["Revenue by country", null]);
    expect(container.querySelector(".as-chart-title [role=status]")!.textContent).toBe(
      "Revenue by country",
    );
    expect(document.activeElement).toBe(button());
    expect(container.querySelector("[role=listbox]")!.className).toBe("as-chart-bars");
    await choose("Rows");
    expect(title()).toBe("Rows by country");
  });

  it("a total has the name the app gives it, also after the app changes it", async () => {
    let setCount!: (label: string) => void;
    const { container, button, entries, choose, title } = await open(function Chart() {
      const [count, set] = useState("Orders");
      setCount = set;
      const orders = { total: COUNT, label: count };
      return (
        <AsChart by="country" totalChoices={[{ total: "revenue", label: "Turnover" }, orders]} />
      );
    });
    expect(title()).toBe("Turnover by country");
    await click(button());
    expect(entries()).toEqual(["*Turnover", "Orders"]);
    await choose("Orders");
    expect(title()).toBe("Orders by country");
    expect(container.querySelector(".as-chart-title [role=status]")!.textContent).toBe(
      "Orders by country",
    );
    setCount("Aufträge");
    await settle();
    expect(title()).toBe("Aufträge by country");
  });

  it("Escape changes nothing", async () => {
    const { button, menu, title, items } = await open(() => <AsChart {...CHOICES} />);
    button().focus();
    press(button(), "ArrowDown");
    await settle();
    press(items()[0]!, "Escape");
    await settle();
    expect([menu(), title()]).toEqual([null, "Revenue by month"]);
    expect(document.activeElement).toBe(button());
  });

  it("one list has no heading; with one choice it is no button, and bars keep their height", async () => {
    const one = await open(() => <AsChart byChoices={["country", "channel"]} total={COUNT} />);
    await click(one.button());
    expect(one.menu()!.querySelector(".as-column-menu-label")).toBeNull();
    const rows = (root: HTMLElement) =>
      root.querySelector<HTMLElement>(".as-chart-body")!.style.getPropertyValue("--as-chart-rows");
    expect(rows(one.container)).toBe("");
    const none = await open(() => <AsChart by="country" total={COUNT} />);
    expect([none.button(), none.title()]).toEqual([null, "Rows by country"]);
    expect(rows(none.container)).toBe("3");
  });
});

describe("the page and the choice", () => {
  it("the page holds it, and sets it", async () => {
    let setBy!: (by: string | GroupingField) => void;
    const { choose, title } = await open(function Chart() {
      const [by, set] = useState<string | GroupingField>("country");
      const [total, setTotal] = useState<string | GroupingTotal>("revenue");
      setBy = set;
      return (
        <AsChart {...CHOICES} by={by} onByChange={set} total={total} onTotalChange={setTotal} />
      );
    });
    expect(title()).toBe("Revenue by country");
    await choose("Sold at");
    await choose("Rows");
    expect(title()).toBe("Rows by month");
    setBy("channel");
    await settle();
    expect(title()).toBe("Rows by channel");
  });

  it("without `onByChange`, `by` is the start; new functions at each render ask for nothing", async () => {
    let again!: (count: number) => void;
    const onTotalChange = vi.fn();
    let renders = 0;
    const { choose, title } = await open(function Chart() {
      again = useState(0)[1];
      return (
        <AsChart
          {...CHOICES}
          by="country"
          onTotalChange={(total) => onTotalChange(total)}
          renderTools={() => {
            renders++;
            return null;
          }}
        />
      );
    });
    await choose("Channel");
    await choose("Rows");
    expect(title()).toBe("Rows by channel");
    expect(onTotalChange.mock.calls).toEqual([[COUNT]]);
    const before = renders;
    again(1);
    await settle();
    expect(renders - before).toBeLessThanOrEqual(1);
  });

  it("with a name it is in the state of the table, and comes from there", async () => {
    const { choose, title, table } = await open(() => <AsChart {...CHOICES} name="main" />);
    await choose("Country");
    expect(table.getState().charts).toEqual({ main: { by: "country" } });
    table.set({ charts: { main: { by: "channel", total: "count(*)" } } });
    await settle();
    expect(title()).toBe("Rows by channel");
  });

  it("a head of the page gets the choices", async () => {
    const { container, title } = await open(() => (
      <AsChart
        {...CHOICES}
        renderHead={({ id, title: text, byChoices, setBy, totalChoices, setTotal }) => (
          <>
            <b id={id}>{text}</b>
            {byChoices.map(({ key, label, period, isChosen }) => (
              <button key={key} aria-pressed={isChosen} onClick={() => setBy(key)}>
                {label}
                {period}
              </button>
            ))}
            {totalChoices.map(({ key, label }) => (
              <button key={key} onClick={() => setTotal(key)}>
                {label}
              </button>
            ))}
          </>
        )}
      />
    ));
    const buttons = () => [...container.querySelectorAll<HTMLElement>("figcaption button")];
    expect(buttons().map((one) => one.textContent)).toEqual([
      "Sold atMonth",
      "Country",
      "Channel",
      "Revenue",
      "Rows",
    ]);
    await click(buttons()[1]!);
    await click(buttons()[4]!);
    await settle();
    expect(title()).toBe("Rows by country");
    expect(buttons()[1]!.getAttribute("aria-pressed")).toBe("true");
  });
});
