// @vitest-environment happy-dom
import { enableAutoUnmount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSSRApp, defineComponent, h, onUpdated, type VNode } from "vue";
import { renderToString } from "vue/server-renderer";
import { noAnswer, setBrowserOnline } from "../../../ui-core/src/__tests__/dom-helpers";
import AsAnalyticalTable from "../components/as-analytical-table.vue";
import AsChart from "../components/as-chart.vue";
import AsExportButton from "../components/as-export-button.vue";
import AsKpis from "../components/as-kpis.vue";
import AsTable from "../components/as-table.vue";
import AsWindowTable from "../components/as-window-table.vue";
import { useNetworkStatus, useTableOfflineNote } from "../index";
import { cleanUp, mountSales, openSalesClient, settle, type SalesClient } from "./totals-helpers";

const NOTE = /^Offline, data from \d{1,2}:\d\d\s[AP]M$/u;
let sales: SalesClient;
let read: ReturnType<SalesClient["pages"]["getMockImplementation"]>;
let readMeta: ReturnType<SalesClient["meta"]["getMockImplementation"]>;
beforeEach(async () => {
  sales = await openSalesClient();
  read = sales.pages.getMockImplementation();
  readMeta = sales.meta.getMockImplementation();
});
afterEach(() => {
  setBrowserOnline(true);
  cleanUp();
});
enableAutoUnmount(afterEach);

/** Nothing answers any more, and the browser says so. */
function lose() {
  sales.gate.fail(noAnswer());
  sales.pages.mockRejectedValue(noAnswer());
  sales.meta.mockRejectedValue(noAnswer());
  setBrowserOnline(false);
}
function answerAgain() {
  sales.gate.fail(null);
  sales.pages.mockImplementation(read!);
  sales.meta.mockImplementation(readMeta!);
}
async function find() {
  answerAgain();
  setBrowserOnline(true);
  await settle();
}

async function open(render: () => VNode[], props: Record<string, unknown> = {}) {
  const out = mountSales(
    sales,
    { grouping: { by: ["country"], totals: ["revenue"] }, queryRows: true, ...props },
    render,
  );
  await settle();
  const { wrapper, state } = out;
  const refresh = async () => {
    state.query();
    await settle();
  };
  const filter = async (value: string) => {
    state.filters.value = { channel: [{ type: "eq", value: [value] }] };
    await refresh();
  };
  const notes = () => wrapper.findAll(".as-offline-note");
  const missing = () => wrapper.text().split("Not available offline").length - 1;
  return { ...out, refresh, filter, notes, missing };
}
const ALL = () => [
  h(AsTable, { key: "rows" }),
  h(AsAnalyticalTable, { key: "groups" }),
  h(AsChart, { key: "chart", by: "country", total: "revenue" } as never),
  h(AsKpis, { key: "kpis", tiles: [{ total: "revenue" }] } as never),
];

describe("without a network", () => {
  it("rows, groups, a chart and tiles stay; the tiles say it for all, and a screen reader hears it", async () => {
    const { wrapper, refresh, notes } = await open(ALL);
    const shown = () =>
      [".as-table tbody", ".as-analytical-table tbody", ".as-kpis .as-kpi"].map((part) =>
        wrapper.get(part).text(),
      );
    const before = shown();
    expect(notes()).toHaveLength(0);
    lose();
    await refresh();
    expect(shown()).toEqual(before);
    expect(notes()).toHaveLength(1);
    expect(wrapper.get(".as-kpis .as-offline-note [role=status]").text()).toMatch(NOTE);
    expect(wrapper.find("[role=alert]").exists()).toBe(false);
    await find();
    expect(notes()).toHaveLength(0);
  });

  it("a filter that was never loaded: each part says that it is not available, and it stays", async () => {
    const { state, filter, notes, missing } = await open(ALL);
    lose();
    await filter("web");
    expect([missing(), notes().length]).toEqual([4, 0]);
    expect(Object.keys(state.filters.value)).toEqual(["channel"]);
    sales.aggregate.mockClear();
    sales.pages.mockClear();
    await find();
    expect([missing(), notes().length, sales.pages.mock.calls.length]).toEqual([0, 0, 1]);
    const asked = sales.aggregate.mock.calls.map(([query]) => JSON.stringify(query));
    expect(new Set(asked).size).toBe(asked.length);
  });

  it("the window table has the note above its rows, and keeps them", async () => {
    const { wrapper, refresh, notes } = await open(() => [h(AsWindowTable)]);
    lose();
    await refresh();
    expect(notes()).toHaveLength(1);
    expect(wrapper.get(".as-window-table-above").text()).toContain("Offline, data from");
  });

  it("the button in the note asks at once: no answer, and then a pause of its own", async () => {
    const { wrapper, refresh } = await open(ALL);
    lose();
    await refresh();
    const button = wrapper.get<HTMLElement>(".as-offline-note button");
    expect([button.text(), button.attributes("aria-disabled")]).toEqual(["Try now", undefined]);
    sales.meta.mockClear();
    button.element.click();
    button.element.click();
    await settle();
    button.element.click();
    await settle();
    expect(sales.meta).toHaveBeenCalledOnce();
    expect([button.text(), button.attributes("aria-disabled")]).toEqual(["No answer yet", "true"]);
    expect(wrapper.get(".as-offline-note [role=status]").text()).toBe("No answer yet");
  });

  it.each([
    ["the rows", ALL().slice(0, 1), ".as-table-outer-wrap"],
    ["the key figures", ALL().slice(3), ".as-kpis"],
  ])("the server is there: all is back, and the focus stays at %s", async (_, parts, part) => {
    const { wrapper, refresh, notes } = await open(() => parts);
    lose();
    await refresh();
    // The browser still says that there is no network.
    answerAgain();
    document.body.append(wrapper.element);
    const button = wrapper.get<HTMLElement>(".as-offline-note button");
    button.element.focus();
    button.element.click();
    await settle();
    expect(notes()).toHaveLength(0);
    expect(document.activeElement!.closest(part)).not.toBeNull();
  });

  it("own markup has a button with useNetworkStatus()", async () => {
    const Own = defineComponent({
      setup() {
        const network = useNetworkStatus();
        return () =>
          h(
            "button",
            { class: "own", onClick: network.retryNow },
            `${network.online} ${network.retry}`,
          );
      },
    });
    const { wrapper, refresh } = await open(() => [h(Own), h(AsTable)]);
    lose();
    await refresh();
    const own = wrapper.get(".own");
    expect(own.text()).toBe("false ready");
    await own.trigger("click");
    await settle();
    expect(own.text()).toBe("false unanswered");
    // One for the page.
    expect(wrapper.get(".as-offline-note button").text()).toBe("No answer yet");
  });

  it("own rows get the text from useTableOfflineNote(), and it is there once beside <AsTable>", async () => {
    const Own = defineComponent({
      setup() {
        const note = useTableOfflineNote();
        return () => h("p", { class: "own" }, note.value);
      },
    });
    const alone = await open(() => [h(Own)]);
    const beside = await open(() => [h(Own), h(AsTable)]);
    lose();
    await alone.refresh();
    await beside.refresh();
    expect(alone.wrapper.get(".own").text()).toMatch(NOTE);
    expect(beside.wrapper.text().match(/Offline, data/gu)).toHaveLength(1);
  });

  it("an export is off with a hint, and does not start", async () => {
    const { wrapper } = await open(() => [h(AsExportButton)]);
    const button = () => wrapper.get(".as-export-button-btn");
    expect(button().attributes("aria-disabled")).toBeUndefined();
    lose();
    await settle();
    expect(button().attributes()).toMatchObject({
      "aria-disabled": "true",
      title: "Not possible offline",
    });
    await button().trigger("click");
    await settle();
    expect(document.querySelector("[role=dialog]")).toBeNull();
    await find();
    expect(button().attributes("aria-disabled")).toBeUndefined();
  });
});

describe("useNetworkStatus()", () => {
  const Status = defineComponent({
    setup() {
      const network = useNetworkStatus();
      return () => h("p", { class: "status" }, String(network.online));
    },
  });

  it("follows the browser", async () => {
    const { wrapper } = await open(() => [h(Status)]);
    const online = () => wrapper.get(".status").text();
    expect(online()).toBe("true");
    lose();
    await settle();
    expect(online()).toBe("false");
    await find();
    expect(online()).toBe("true");
  });

  it("follows the requests of a table while the browser says nothing, but not a single one", async () => {
    const { wrapper, refresh } = await open(() => [h(Status)]);
    const online = () => wrapper.get(".status").text();
    sales.pages.mockRejectedValue(noAnswer());
    await refresh();
    expect(online()).toBe("true");
    sales.meta.mockRejectedValue(noAnswer());
    await refresh();
    expect(online()).toBe("false");
    sales.pages.mockImplementation(read!);
    sales.meta.mockImplementation(readMeta!);
    await refresh();
    expect(online()).toBe("true");
  });

  it("is true in a server render, also where the browser says no", async () => {
    setBrowserOnline(false);
    expect(await renderToString(createSSRApp(Status))).toContain(">true<");
  });
});

it("while the network is there, a page renders and asks as often as without a watcher", async () => {
  let updates = 0;
  const Counted = defineComponent({
    setup() {
      const network = useNetworkStatus();
      const note = useTableOfflineNote();
      onUpdated(() => updates++);
      return () => h("p", `${network.online}${note.value}`);
    },
  });
  const { refresh } = await open(() => [h(Counted)]);
  const [pages, meta] = [sales.pages.mock.calls.length, sales.meta.mock.calls.length];
  expect(pages).toBe(1);
  await refresh();
  expect([updates, sales.pages.mock.calls.length, sales.meta.mock.calls.length]).toEqual([
    0,
    pages + 1,
    meta,
  ]);
});

// WHY: tiles and charts only turned pale while they waited, and nothing said why.
describe("a server that is busy", () => {
  const BUSY = "The server is busy, waiting…";
  const refuse = () =>
    sales.gate.fail(
      Object.assign(new Error("Busy"), { status: 429, errors: [{ params: { retryAfter: 3 } }] }),
    );

  it("tiles and a chart: the tiles say it for both after two seconds, for a screen reader too", async () => {
    const { wrapper, filter } = await open(() => ALL().slice(2));
    const notes = () => wrapper.findAll(".as-busy-note");
    refuse();
    await filter("web");
    expect(notes()).toHaveLength(0);
    await vi.waitFor(() => expect(notes()).toHaveLength(1), 2500);
    const note = wrapper.get(".as-kpis > .as-busy-note");
    expect(note.findAll("[aria-hidden=true]").map((one) => one.text())).toEqual(["", BUSY]);
    await settle();
    expect(note.get("[role=status]").text()).toBe(BUSY);
    expect(wrapper.find("[role=alert]").exists()).toBe(false);
    sales.gate.fail(null);
    await vi.waitFor(() => expect(notes()).toHaveLength(0), 2500);
  });

  it("with groups on the page: they alone say it", async () => {
    const { wrapper, filter } = await open(ALL);
    refuse();
    await filter("web");
    const note = () => wrapper.find(".as-grouping-bar-note");
    await vi.waitFor(() => expect(note().exists()).toBe(true), 2500);
    expect(note().text()).toBe(BUSY);
    expect(wrapper.findAll(".as-busy-note")).toHaveLength(0);
    const said = wrapper.findAll("[role=status]").filter((one) => one.text() === BUSY);
    expect(said).toHaveLength(1);
    sales.gate.fail(null);
    await vi.waitFor(() => expect(note().exists()).toBe(false), 2500);
  });
});
