import "fake-indexeddb/auto";
import { Client } from "@atscript/db-client";
import { createOfflineStore } from "@atscript/db-client/offline";
import type { TableDef } from "@atscript/ui";
import { parseUrl } from "@uniqu/url";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { openSales, saleRows, settle, startSales, type Sales } from "../__tests__/sales-helpers";
import { startTableState } from "../__tests__/table-helpers";
import { createTableChart } from "./grouping/chart";
import { createTableGroups } from "./grouping/groups";
import { createTableKpis } from "./grouping/kpis";
import { createRowsPart } from "./page-parts";
import { createTableExport } from "./table-export";

// The real store on the device, below the real client. Whatever we make of an answer, it must still
// say from when it is.

let sales: Sales;
beforeAll(async () => {
  sales = await openSales(saleRows());
});

let isLost = false;
/** The server behind the proxy is gone. */
let isBad = false;
let stops: (() => void)[] = [];
beforeEach(() => {
  isLost = false;
  isBad = false;
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-06-10T12:05:00Z") });
});
afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
  vi.useRealTimers();
});

/** Later without a network, as after a new start of the app: nothing is in its memory. */
function lose(time = "13:30"): void {
  isLost = true;
  vi.setSystemTime(new Date(`2026-06-10T${time}:00Z`));
}

/** The table with the sales, served as `@db.http.offline` says it: `seen`, or `all` of it. */
function serve(kept: "seen" | "all") {
  return async (url: string | URL | Request): Promise<Response> => {
    if (isLost) throw new TypeError("Failed to fetch");
    if (isBad) return new Response("Bad gateway", { status: 502 });
    const { pathname, search } = new URL(url as string, "http://localhost");
    const { filter, controls } = parseUrl(search.slice(1));
    const { $page = 1, $size, $limit, $skip = 0 } = controls as Record<string, number>;
    const answer = (value: unknown) =>
      new Response(JSON.stringify(value), { headers: { "Atscript-Offline": kept } });
    if (pathname.endsWith("/meta")) return answer(sales.meta);
    if ("$groupBy" in controls || JSON.stringify(controls.$select ?? "").includes('"$fn"')) {
      return answer(await sales.run({ filter, controls } as never));
    }
    const rows = await sales.find(filter ?? {});
    if (pathname.endsWith("/query")) return answer(rows.slice($skip, $skip + $limit!));
    const data = rows.slice(($page - 1) * $size!, $page * $size!);
    return answer({
      data,
      count: rows.length,
      page: $page,
      itemsPerPage: $size,
      pages: Math.ceil(rows.length / $size!),
    });
  };
}

/** What was read before has been written. */
async function written(): Promise<void> {
  for (let i = 0; i < 60; i++) await new Promise((resolve) => setImmediate(resolve));
}

/** The database of the browser takes its turns, so a request takes some of ours. */
async function ready(): Promise<void> {
  for (let i = 0; i < 40; i++) await settle();
}

let stores = 0;
async function openStore(kept: "seen" | "all") {
  const offline = createOfflineStore({ name: `sales ${++stores}` });
  await offline.setUser("ada");
  const client = () => new Client("/sales", { fetch: serve(kept), offline, metaStore: false });
  return { offline, client };
}

/** Totals with rows below a group, a tile and a chart, all over `client`. */
async function openPage(client: Client) {
  const run = async (query: object) => (await client.aggregate(query as never)) as never;
  const table = await startSales(
    { ...sales, run },
    { grouping: { by: ["channel"], totals: [{ fn: "sum", field: "revenue" }] } },
  );
  table.pages.mockImplementation(((query: object, page: number, size: number) =>
    client.pages(query as never, page, size)) as never);
  const { state } = table;
  const kpis = createTableKpis(state, () => ({ tiles: [{ total: "revenue" }], compare: false }));
  const chart = createTableChart(state, () => ({ by: "isPaid", total: "revenue" }));
  const groups = createTableGroups(state, () => ({ singleRows: { limit: 2 } }));
  const parts = { kpis, chart, groups };
  for (const part of Object.values(parts)) stops.push(part.start());
  stops.push(table.stop);
  await table.load();
  await ready();
  const open = async () => {
    groups.toggle(groups.rows.value.find((row) => row.kind === "group") as never);
    await ready();
  };
  await open();
  const texts = () => ({
    tiles: kpis.tiles.value.map(({ text }) => text),
    points: chart.points.value.map(({ text }) => text),
    rows: groups.rows.value.map(({ kind, key }) => `${kind} ${key}`),
  });
  const notes = () => [kpis, chart, groups].map((part) => part.offlineNote.value).filter(Boolean);
  const errors = () => [kpis, chart, groups].map((part) => part.error.value?.message);
  return { ...table, ...parts, ready, texts, notes, errors };
}

it("a page that was seen starts without a network: tile, chart, groups and the rows in one", async () => {
  const { client } = await openStore("seen");
  const before = await openPage(client());
  expect(before.texts().rows.some((row) => row.startsWith("row "))).toBe(true);
  expect(before.notes()).toEqual([]);
  const shown = before.texts();
  await written();
  lose();
  const after = await openPage(client());
  expect(after.texts()).toEqual(shown);
  expect(after.errors()).toEqual([undefined, undefined, undefined]);
  expect(after.notes()).toEqual([expect.stringMatching(/^Offline, data from 2:05\sPM$/u)]);

  // Never asked for: only the whole table could tell.
  after.state.filters.value = { country: [{ type: "eq", value: ["NL"] }] };
  await vi.waitFor(async () => {
    await settle();
    expect(after.errors()).toEqual(Array.from({ length: 3 }, () => "Not available offline"));
  });
});

it("a whole table on the device answers what was never asked, as the database does", async () => {
  const { client } = await openStore("all");
  await client().pages({} as never, 1, 10);
  await written();
  lose();
  const page = await openPage(client());
  page.state.filters.value = { country: [{ type: "eq", value: ["NL"] }] };
  const [row] = await sales.run({
    filter: { country: "NL" },
    controls: {
      $select: ["currency", { $fn: "sum", $field: "revenue", $as: "sum" }],
      $groupBy: ["currency"],
    },
  } as never);
  const said = Number(row!.sum);
  await vi.waitFor(async () => {
    await settle();
    expect(page.kpis.tiles.value[0]!.text.replaceAll(",", "")).toContain(String(said));
  });
  expect(page.errors()).toEqual([undefined, undefined, undefined]);
  expect(page.notes()).toHaveLength(1);
});

it.each([
  ["pages", { query: [], pages: [] }],
  ["a list without a total", { query: [] }],
])(
  "%s: the blocks of a window say the oldest time, and no file is made of them",
  async (_, crud) => {
    const { client } = await openStore("seen");
    const def = { ...sales.def, crud } as TableDef;
    async function openWindow() {
      const { state, stop } = startTableState({
        client: client() as never,
        def,
        timeZone: "Europe/Berlin",
      });
      const part = createRowsPart(state);
      stops.push(stop, part.start());
      state.navMode.value = "window";
      state.viewportRowCount.value = 10;
      const at = async (row: number) => {
        state.topIndex.value = row;
        await state.loadRange(row, 10);
        await settle();
      };
      await at(0);
      return { state, at, note: () => part.offlineNote.value };
    }
    const before = await openWindow();
    await written();
    vi.setSystemTime(new Date("2026-06-10T12:20:00Z"));
    await before.at(60);
    await written();
    expect(before.note()).toBe("");
    lose();
    const after = await openWindow();
    await after.at(60);
    expect(after.state.windowCache.value.get(60)).toMatchObject({ id: 61 });
    expect(after.note()).toMatch(/^Offline, data from 2:05\sPM$/u);
    await expect(createTableExport(after.state).exportRows()).rejects.toMatchObject({
      name: "TransportError",
    });
  },
);

it("nobody sees what another user has loaded", async () => {
  const { offline, client } = await openStore("all");
  await client().pages({} as never, 1, 10);
  await written();
  lose();
  expect((await client().pages({} as never, 1, 10)).data).toHaveLength(10);
  await offline.setUser("ben");
  await expect(client().pages({} as never, 1, 10)).rejects.toMatchObject({
    name: "TransportError",
  });
});

it("a proxy says 502, and only a part is on the device: the page stays offline and does not ask again and again", async () => {
  const { client } = await openStore("seen");
  await openPage(client());
  await written();
  isBad = true;
  const page = await openPage(client());
  expect(page.notes()).toHaveLength(1);
  const asked = page.aggregate.mock.calls.length;
  // Never asked for: the server says 502 itself, beside the answers of the device.
  const other = page.groups.rows.value.filter((row) => row.kind === "group")[1];
  page.groups.toggle(other as never);
  await new Promise((resolve) => setTimeout(resolve, 500));
  expect(page.aggregate.mock.calls.length - asked).toBeLessThan(4);
  expect(page.notes()).toHaveLength(1);
  isBad = false;
  void page.groups.refresh();
  await vi.waitFor(() => expect(page.notes()).toEqual([]), 4000);
});
