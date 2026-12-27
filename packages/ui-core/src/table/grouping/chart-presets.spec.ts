import { getUiTexts } from "@atscript/ui";
import {
  toWireSnapshot,
  type AsPresetEntryRow,
  type PresetSnapshot,
  type PresetSnapshotWire,
  type PresetStore,
} from "@atscript/ui-table";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { openSales, saleRows, settle, startSales, type Sales } from "../../__tests__/sales-helpers";
import { browserPresets } from "../browser-presets";
import { createLocalDraft } from "../local-draft";
import { createPresets } from "../presets";
import { createTableChart, type TableChartOptions } from "./chart";

// What the user has chosen in a chart, in saved views: with a server that stores it, and with one of
// before that, which refuses a view with it.

let sales: Sales;
beforeAll(async () => {
  sales = await openSales(saleRows());
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const CHART: TableChartOptions = {
  name: "main",
  byChoices: ["country", "channel"],
  totalChoices: [
    { fn: "count", field: "*" },
    { fn: "avg", field: "score" },
  ],
};
const CHANNEL = { main: { by: "channel" } };

type Content = PresetSnapshotWire | undefined;
const rowOf = (id: string, content: PresetSnapshot): AsPresetEntryRow =>
  ({
    id,
    type: "preset",
    app: "demo",
    tableKey: "sales",
    user: "me",
    label: id,
    data: { label: id, content: toWireSnapshot(content) },
  }) as never;

/** A server with views. `isOld`: it does not know charts. */
function serverOf(views: Record<string, PresetSnapshot>, isOld = false) {
  const rows = Object.entries(views).map(([id, content]) => rowOf(id, content));
  const written: Content[] = [];
  const take = (payload: { data: { content?: PresetSnapshotWire } }) => {
    const { content } = payload.data;
    if (isOld && content?.charts) throw new Error("400: unknown property charts");
    written.push(content);
    return content;
  };
  /** Holds back what the server can do. */
  let answer: () => void = () => {};
  const caps = new Promise<void>((resolve) => (answer = resolve));
  const client = {
    query: async () => rows,
    async _request() {
      await caps;
      const aspects = ["columns", "filters", "filterOps", "sorters", "grouping", "charts"];
      return { canPublish: true, presetLimit: 9, userId: "me", ...(!isOld && { aspects }) };
    },
    async insert(payload: never) {
      const content = take(payload);
      rows.push(rowOf("new", {}));
      (rows.at(-1)!.data as { content?: Content }).content = content;
      return { insertedId: "new" };
    },
    async update(payload: { id: string; data: object }) {
      const content = take(payload);
      (rows.find(({ id }) => id === payload.id)!.data as { content?: Content }).content = content;
    },
  };
  return { client, written, answer };
}

interface SetupOptions {
  views?: Record<string, PresetSnapshot>;
  isOld?: boolean;
  /** `null`: no chart on the page. */
  chart?: TableChartOptions | null;
  /** The answer about what the server can do waits for `answer()`. */
  isSlow?: boolean;
  preset?: object;
  query?: object;
  /** In place of a server. */
  store?: PresetStore;
}
async function setup(options: SetupOptions = {}) {
  const { views = {}, isOld, chart: chartOptions = CHART, isSlow, preset, query, store } = options;
  const server = serverOf(views, isOld);
  if (!isSlow) server.answer();
  const presets = createPresets(
    {
      ...(store ? { store } : { url: "/presets" }),
      app: "demo",
      tableKey: "sales",
      clientFactory: () => server.client as never,
    },
    getUiTexts(),
  );
  presets.start();
  const table = await startSales(sales, {
    grouping: { by: [], totals: [{ fn: "count", field: "*" }] },
    preset: { presetsHandle: presets.handle, ...preset },
    query,
  });
  const chart = chartOptions && createTableChart(table.state, () => chartOptions);
  const stopChart = chart?.start();
  await table.load();
  await settle();
  const { preset: slice } = table.state;
  return { ...table, ...server, chart: chart!, stopChart, slice };
}

describe("a server that stores it", () => {
  it("the choice is part of a view: applied, compared, saved", async () => {
    const { state, slice, chart, written } = await setup({
      views: { channels: { charts: CHANNEL }, plain: { sorters: [] } },
    });
    expect(slice.availableAspects).toContain("charts");
    expect(slice.isDirty.value).toBe(false);
    slice.apply("channels");
    await settle();
    expect(chart.title.value).toBe("Rows by channel");
    expect(slice.isDirty.value).toBe(false);

    chart.setTotal("avg(score)");
    await nextTick();
    expect(slice.isDirty.value).toBe(true);
    await slice.saveActive();
    expect(written).toEqual([{ charts: [{ name: "main", by: "channel", total: "avg(score)" }] }]);
    expect(slice.isDirty.value).toBe(false);

    // A view that says nothing of charts leaves them alone; the standard one has their start.
    slice.apply("plain");
    expect(state.charts.value.main).toEqual({ by: "channel", total: "avg(score)" });
    expect(slice.isDirty.value).toBe(false);
    slice.apply("sys:standard");
    await settle();
    expect(chart.title.value).toBe("Rows by country");
    expect(slice.isDirty.value).toBe(false);
    chart.setBy("channel");
    await nextTick();
    expect(slice.isDirty.value).toBe(true);
  });

  it("a new view has it, also when all charts are as at the start", async () => {
    const { slice, chart, written } = await setup();
    await slice.saveAs("Mine");
    expect(written.at(-1)!.charts).toEqual([]);
    chart.setBy("channel");
    await slice.saveAs("Mine");
    expect(written.at(-1)!.charts).toEqual([{ name: "main", by: "channel" }]);
    await slice.saveAs("Mine", { aspects: { sorters: true } });
    expect(written.at(-1)).toEqual({ sorters: [] });
  });

  it("a choice that this user does not have stays in the view", async () => {
    const charts = { main: { by: "secret" }, other: { by: "country" } };
    const { slice, chart, written, state } = await setup({
      views: { secret: { charts, sorters: [] } },
    });
    slice.apply("secret");
    await settle();
    expect(chart.title.value).toBe("Rows by country");
    expect(slice.isDirty.value).toBe(false);
    state.sorters.value = [{ field: "id", direction: "desc" }];
    await slice.saveActive();
    expect(written.at(-1)!.charts).toEqual([
      { name: "main", by: "secret" },
      { name: "other", by: "country" },
    ]);
  });

  it("without a chart with a name there is nothing of it, and a view keeps what it has", async () => {
    for (const chart of [null, { ...CHART, name: undefined }]) {
      const { slice, state, written } = await setup({
        chart,
        views: { channels: { charts: CHANNEL, sorters: [] } },
      });
      expect(slice.availableAspects).toEqual(
        expect.not.arrayContaining(["charts"]) as unknown as string[],
      );
      expect(slice.captureSnapshot()).not.toHaveProperty("charts");
      slice.apply("channels");
      expect(slice.isDirty.value).toBe(false);
      state.sorters.value = [{ field: "id", direction: "desc" }];
      await slice.saveActive();
      expect(written.at(-1)!.charts).toEqual([{ name: "main", by: "channel" }]);
    }
  });

  it("an app that lists its aspects decides by itself", async () => {
    const { slice, chart } = await setup({ preset: { availableAspects: ["columns"] } });
    expect(slice.availableAspects).toEqual(["columns"]);
    chart.setBy("channel");
    await settle();
    slice.apply("sys:standard");
    await settle();
    expect([slice.isDirty.value, chart.title.value]).toEqual([false, "Rows by channel"]);
  });

  it("the address wins over the view it starts with", async () => {
    const { state, slice, chart } = await setup({
      views: { channels: { charts: CHANNEL } },
      query: { onUrlQueryChange: () => {} },
    });
    slice.apply("channels");
    state.applyUrlQuery("$chart.main=/avg(score)&$snapshot");
    await settle();
    expect(chart.title.value).toBe("Average score by country");
    expect(slice.isDirty.value).toBe(true);
  });
});

describe("a server of before that", () => {
  it("views are saved without it, and the choice stays in the address", async () => {
    const urls: string[] = [];
    const { slice, chart, written } = await setup({
      isOld: true,
      query: { onUrlQueryChange: (url: string) => urls.push(url) },
    });
    chart.setBy("channel");
    await settle();
    expect(urls.at(-1)).toContain("$chart.main=channel");
    // Nothing that could be saved has changed.
    expect([slice.isDirty.value, slice.availableAspects.includes("charts")]).toEqual([
      false,
      false,
    ]);
    await slice.saveAs("Mine", {
      aspects: { sorters: true, columns: true, filterOps: true, charts: true },
    });
    expect(Object.keys(written[0]!)).toEqual(["columns", "sorters", "filterOps"].toSorted());
    expect(slice.lastError.value).toBeNull();
    expect(chart.title.value).toBe("Rows by channel");
  });

  // Such as after the server went back to its version of before.
  it("a view that has it already works, and can be saved", async () => {
    const { slice, chart, state, written } = await setup({
      isOld: true,
      views: { channels: { charts: CHANNEL, sorters: [] } },
    });
    slice.apply("channels");
    await settle();
    expect([chart.title.value, slice.isDirty.value]).toEqual(["Rows by channel", false]);
    state.sorters.value = [{ field: "id", direction: "desc" }];
    await slice.saveActive();
    expect(written).toEqual([{ sorters: [{ field: "id", direction: "desc" }] }]);
    expect(slice.lastError.value).toBeNull();
  });
});

// WHY: they were saved without it, as with a server of before that.
it("views in the browser have it, also after a reload", async () => {
  localStorage.clear();
  const { slice, chart } = await setup({ store: browserPresets() });
  chart.setBy("channel");
  const id = await slice.saveAs("Channels");
  const again = await setup({ store: browserPresets() });
  expect(again.chart.title.value).toBe("Rows by country");
  again.slice.apply(id);
  await settle();
  expect([again.chart.title.value, again.slice.isDirty.value]).toEqual(["Rows by channel", false]);
});

it("until the server has said what it stores, it counts as one of before", async () => {
  const { slice, chart, written, answer } = await setup({
    isSlow: true,
    views: { channels: { charts: CHANNEL } },
  });
  slice.apply("channels");
  await settle();
  expect([chart.title.value, slice.isDirty.value]).toEqual(["Rows by channel", false]);
  chart.setBy("country");
  await slice.saveAs("Early");
  expect(written.at(-1)).not.toHaveProperty("charts");
  slice.apply("channels");
  chart.setBy("country");
  answer();
  await settle();
  expect(slice.isDirty.value).toBe(true);
});

it("the local draft has it, and a page without such a chart leaves no draft behind", async () => {
  const stored = new Map<string, string>();
  const storage = {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  };
  const draftHandle = createLocalDraft({
    app: "a",
    tableKey: "t",
    enabled: true,
    availableAspects: ["columns", "filters", "sorters", "grouping", "charts"],
    storage,
    debounceMs: 0,
  });
  const preset = { draftHandle, persistDrafts: true };
  const later = () => new Promise((resolve) => setTimeout(resolve, 40));
  const none = await setup({ preset, chart: null });
  none.state.sorters.value = [{ field: "id", direction: "desc" }];
  await later();
  expect(stored.size).toBe(1);
  none.state.sorters.value = [];
  await later();
  expect(stored.size).toBe(0);
  none.stop();

  const first = await setup({ preset });
  await later();
  expect(stored.size).toBe(0);
  first.chart.setBy("channel");
  await later();
  expect(JSON.parse([...stored.values()][0]!).charts).toEqual(CHANNEL);
  first.stop();
  const second = await setup({ preset });
  expect(second.chart.title.value).toBe("Rows by channel");
});
