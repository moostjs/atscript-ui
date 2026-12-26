import {
  serializeDraft,
  type PresetSnapshot,
  type TableGrouping,
  type TableGroupingInput,
} from "@atscript/ui-table";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { presetsHandle } from "../../__tests__/preset-helpers";
import { openSales, saleRows, startSales, type Sales } from "../../__tests__/sales-helpers";
import { createLocalDraft } from "../local-draft";
import { createUrlQuerySync } from "../url-query-sync";

let sales: Sales;
beforeAll(async () => {
  sales = await openSales(saleRows());
});
afterEach(() => vi.useRealTimers());

const COUNT = { fn: "count" as const, field: "*" };
const SCORE = { fn: "sum" as const, field: "score" };
const start = { by: ["country"], totals: [COUNT] };

describe("the grouping in the address", () => {
  async function setup(query: string, over: object = {}, grouping: TableGroupingInput = start) {
    const onUrlQueryChange = vi.fn();
    const url = ref<string | undefined>(query);
    const urlQueryReady = ref(false);
    const table = await startSales(sales, {
      grouping,
      query: { onUrlQueryChange, urlQueryReady, ...over },
    });
    createUrlQuerySync(table.state, url, urlQueryReady).start();
    await table.load();
    return { ...table, onUrlQueryChange, url };
  }

  it("is written with each change, and not before one", async () => {
    const { state, onUrlQueryChange } = await setup("");
    expect(onUrlQueryChange).not.toHaveBeenCalled();
    state.grouping.value = {
      by: [{ field: "soldAt", period: "year" }],
      totals: [COUNT, SCORE],
      sort: { total: SCORE, direction: "desc" },
    };
    await nextTick();
    expect(onUrlQueryChange.mock.calls).toEqual([
      ["$group=soldAt:year&$totals=count(*),sum(score)&$groupSort=-sum(score)&$snapshot"],
    ]);
    // With every other change, too.
    state.searchTerm.value = "x";
    await nextTick();
    expect(onUrlQueryChange.mock.lastCall![0]).toContain("$group=soldAt:year");
  });

  it("without a gate for the URL the definition is no change either", async () => {
    const onUrlQueryChange = vi.fn();
    const { state, load } = await startSales(sales, {
      grouping: start,
      query: { onUrlQueryChange },
    });
    await load();
    expect(onUrlQueryChange).not.toHaveBeenCalled();
    state.grouping.value = { by: [], totals: [COUNT] };
    await nextTick();
    expect(onUrlQueryChange).toHaveBeenCalledWith("$group=&$totals=count(*)&$snapshot");
  });

  it("is read; what it does not name stays, a deep link starts from the grouping of the start", async () => {
    const { state, url } = await setup("$group=channel");
    expect(state.grouping.value).toEqual({ by: [{ field: "channel" }], totals: [COUNT] });
    state.grouping.value = { by: [{ field: "currency" }], totals: [SCORE] };
    await nextTick();
    // From before the table had groups.
    url.value = "country=DE&$snapshot";
    await nextTick();
    expect(state.grouping.value!.by).toEqual([{ field: "currency" }]);
    // Back to the link.
    url.value = "$group=channel";
    await nextTick();
    expect(state.grouping.value).toEqual({ by: [{ field: "channel" }], totals: [COUNT] });
    url.value = "country=DE";
    await nextTick();
    expect(state.grouping.value).toEqual({ by: [{ field: "country" }], totals: [COUNT] });
  });

  it("fields this user does not have are left out and reported with the filters", async () => {
    const onFieldsDropped = vi.fn();
    const { state } = await setup("$group=secret,country&hidden>5", { onFieldsDropped });
    expect(state.grouping.value!.by).toEqual([{ field: "country" }]);
    expect(onFieldsDropped).toHaveBeenCalledTimes(1);
    expect(onFieldsDropped.mock.calls[0]![0]).toMatchObject({
      source: "url",
      fields: ["hidden", "secret"],
      grouping: { by: [{ field: "secret" }], totals: [] },
    });
  });

  it("other totals take the sort of the start along, without a word; a hidden one is told", async () => {
    const onFieldsDropped = vi.fn();
    const over = { onFieldsDropped };
    const sorted = { ...start, sort: { total: COUNT, direction: "desc" as const } };
    const { state, url } = await setup("$totals=sum(score)", over, sorted);
    expect(state.grouping.value).toEqual({ by: [{ field: "country" }], totals: [SCORE] });
    expect(onFieldsDropped).not.toHaveBeenCalled();
    url.value = "$totals=sum(score)&$groupSort=-sum(secret)";
    await nextTick();
    expect(onFieldsDropped).toHaveBeenCalledTimes(1);
    expect(onFieldsDropped.mock.calls[0]![0]).toMatchObject({ source: "url", fields: ["secret"] });
  });

  it("stays out of it with `grouping: false`", async () => {
    const { state, onUrlQueryChange } = await setup("$group=channel", {
      urlQuerySync: { grouping: false },
    });
    expect(state.grouping.value!.by).toEqual([{ field: "country" }]);
    state.grouping.value = { by: [], totals: [COUNT] };
    await nextTick();
    expect(onUrlQueryChange).not.toHaveBeenCalled();
    state.searchTerm.value = "x";
    await nextTick();
    expect(onUrlQueryChange).toHaveBeenCalledWith("$search=x&$snapshot");
  });
});

describe("the grouping in saved views", () => {
  const byChannel: TableGrouping = { by: [{ field: "channel" }], totals: [SCORE] };
  const views: Record<string, PresetSnapshot> = {
    channels: { grouping: byChannel },
    columns: { columns: { columnNames: ["id"] } },
    secret: { grouping: { by: [{ field: "secret" }, { field: "channel" }], totals: [COUNT] } },
  };
  async function setup(defaultId?: string, over: object = {}, grouping: object | null = start) {
    const { handle, savePreset } = presetsHandle(views, defaultId);
    const onFieldsDropped = vi.fn();
    const table = await startSales(sales, {
      grouping,
      query: { onFieldsDropped },
      preset: { presetsHandle: handle, ...over },
    });
    await table.load();
    return { ...table, savePreset, onFieldsDropped };
  }

  it("the standard view is the grouping the app started with", async () => {
    const { state } = await setup();
    const { preset } = state;
    expect(preset.availableAspects).toContain("grouping");
    expect(state.grouping.value!.by).toEqual([{ field: "country" }]);
    expect(preset.isDirty.value).toBe(false);
    state.grouping.value = byChannel;
    expect(preset.isDirty.value).toBe(true);
    preset.resetActive();
    expect(state.grouping.value).toEqual({ by: [{ field: "country" }], totals: [COUNT] });
    expect(preset.isDirty.value).toBe(false);
  });

  it("is applied, compared and saved; a view without one leaves it alone", async () => {
    const { state, savePreset } = await setup("channels");
    const { preset } = state;
    expect(state.grouping.value).toEqual(byChannel);
    expect(preset.isDirty.value).toBe(false);
    const sort = { total: SCORE, direction: "desc" as const };
    state.grouping.value = { ...byChannel, sort };
    expect(preset.isDirty.value).toBe(true);
    await preset.saveActive();
    expect(savePreset.mock.lastCall![0]).toEqual({ grouping: { ...byChannel, sort } });

    preset.apply("columns");
    expect(state.grouping.value!.sort).toEqual(sort);
    expect(preset.isDirty.value).toBe(false);
  });

  it("what this user does not have is left out, reported, and kept in the stored view", async () => {
    const { state, onFieldsDropped, savePreset } = await setup("secret");
    expect(state.grouping.value!.by).toEqual([{ field: "channel" }]);
    expect(state.preset.isDirty.value).toBe(false);
    expect(onFieldsDropped.mock.calls.map(([r]) => [r.source, r.fields])).toEqual([
      ["preset", ["secret"]],
    ]);
    await state.preset.saveActive();
    expect(savePreset.mock.lastCall![0].grouping!.by).toEqual([
      { field: "channel" },
      { field: "secret" },
    ]);
  });

  it("an app that lists its aspects decides by itself", async () => {
    const { state } = await setup("channels", { availableAspects: ["columns"] });
    expect(state.preset.availableAspects).toEqual(["columns"]);
    expect(state.grouping.value!.by).toEqual([{ field: "country" }]);
  });

  it("is in the local draft", async () => {
    vi.useFakeTimers();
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
      availableAspects: ["columns", "filters", "sorters", "grouping"],
      storage,
    });
    const first = await setup(undefined, { draftHandle, persistDrafts: true });
    first.state.grouping.value = byChannel;
    await nextTick();
    vi.advanceTimersByTime(1000);
    expect(JSON.parse([...stored.values()][0]!).grouping).toEqual(
      serializeDraft({ grouping: byChannel }, ["grouping"]).grouping,
    );
    const second = await setup(undefined, { draftHandle, persistDrafts: true });
    expect(second.state.grouping.value).toEqual(byChannel);
  });

  // WHY: a table that lacks an aspect used to delete it from the stored view.
  it("saving keeps what this table does not have of the view", async () => {
    const stored: PresetSnapshot = {
      sorters: [{ field: "id", direction: "asc" }],
      itemsPerPage: 100,
      grouping: byChannel,
    };
    const { handle, savePreset } = presetsHandle({ all: stored }, "all");
    const { state, load } = await startSales(sales, {
      grouping: null,
      preset: { presetsHandle: handle },
    });
    await load();
    state.sorters.value = [{ field: "id", direction: "desc" }];
    await state.preset.saveActive();
    expect(savePreset.mock.lastCall![0]).toEqual({
      ...stored,
      sorters: [{ field: "id", direction: "desc" }],
    });
  });

  it("listed by an app without a grouping, it is kept in the view too", async () => {
    const { state, savePreset } = await setup(
      "channels",
      { availableAspects: ["columns", "grouping"] },
      null,
    );
    expect(state.preset.isDirty.value).toBe(false);
    await state.preset.saveActive();
    expect(savePreset.mock.lastCall![0]).toEqual({ grouping: byChannel });
  });
});
