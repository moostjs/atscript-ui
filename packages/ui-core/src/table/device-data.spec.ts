import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fromDevice, noAnswer } from "../__tests__/dom-helpers";
import { openSales, saleRows, settle, startSales } from "../__tests__/sales-helpers";
import {
  flushPromises,
  mockColumn,
  mockTableDef,
  startTableState,
  stubClient,
} from "../__tests__/table-helpers";
import { isOffline } from "../network";
import { createTableChart } from "./grouping/chart";
import { createTableKpis } from "./grouping/kpis";
import { createRowsPart } from "./page-parts";
import { createTableExport } from "./table-export";

/** `answer`, as it comes from the device. */
const stored = <T extends object>(answer: T, time: string) =>
  fromDevice(answer, Date.parse(`2026-06-10T${time}:00Z`));

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-06-10T13:00:00Z") }));
let stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
  vi.useRealTimers();
});

describe("answers from the device, while the browser says nothing", () => {
  it("rows have the time of the answer, also for a filter; only what is not there is not available", async () => {
    const COLUMNS = [mockColumn("id"), mockColumn("name")];
    let isThere = false;
    let has: string | undefined = "12:05";
    const page = (data: object[]) => ({ data, count: 1, page: 1, itemsPerPage: 10, pages: 1 });
    const pages = vi.fn(async (query: { filter?: object }) => {
      const answer = page([{ id: JSON.stringify(query.filter ?? {}).length, name: "a" }]);
      if (isThere) return answer;
      if (!has) throw noAnswer();
      return stored(answer, has);
    });
    const { state } = startTableState({
      columns: COLUMNS,
      client: stubClient({ pages } as never),
      def: mockTableDef(COLUMNS),
      timeZone: "Europe/Berlin",
    });
    const part = createRowsPart(state);
    stops.push(part.start());
    await state.queryImmediate();
    await flushPromises();
    expect(part.offlineNote.value).toMatch(/^Offline, data from 2:05\sPM$/u);
    expect([isOffline(), state.results.value.length]).toEqual([true, 1]);

    // A small table is there completely: the question is asked, whatever the network does.
    has = "11:30";
    state.filters.value = { name: [{ type: "eq", value: ["a"] }] };
    await state.queryImmediate();
    expect([state.queryError.value, state.results.value.length]).toEqual([null, 1]);
    expect(part.offlineNote.value).toMatch(/1:30\sPM$/u);

    has = undefined;
    state.filters.value = { name: [{ type: "eq", value: ["b"] }] };
    await state.queryImmediate();
    expect(state.queryError.value?.message).toBe("Not available offline");

    isThere = true;
    await state.queryImmediate();
    expect([isOffline(), part.offlineNote.value, state.queryError.value]).toEqual([
      false,
      "",
      null,
    ]);
  });

  it("parts of a page with different times: the oldest one is said, once", async () => {
    const sales = await openSales(saleRows());
    const isOfChart = (query: object) => JSON.stringify(query).includes('"$groupBy":["channel');
    const table = await startSales(
      {
        ...sales,
        run: async (query) => stored(await sales.run(query), isOfChart(query) ? "10:15" : "12:05"),
      },
      { grouping: { totals: [{ fn: "sum", field: "revenue" }] } },
    );
    const kpis = createTableKpis(table.state, () => ({
      tiles: [{ total: "revenue" }],
      compare: false,
    }));
    const chart = createTableChart(table.state, () => ({ by: "channel", total: "revenue" }));
    stops.push(table.stop, kpis.start(), chart.start());
    await table.load();
    await settle();
    expect(kpis.tiles.value[0]!.text).not.toBe("");
    expect(kpis.offlineNote.value).toMatch(/^Offline, data from 12:15\sPM$/u);
    expect(chart.offlineNote.value).toBe("");
  });

  it("no file is written of them, neither of rows nor of groups: it would not say how old they are", async () => {
    const sales = await openSales(saleRows());
    let isThere = true;
    const table = await startSales(
      {
        ...sales,
        run: async (query) => {
          const rows = await sales.run(query);
          return isThere ? rows : stored(rows, "12:05");
        },
      },
      { grouping: { by: ["channel"], totals: [{ fn: "sum", field: "revenue" }] } },
    );
    stops.push(table.stop);
    await table.load();
    const { exportRows } = createTableExport(table.state);
    isThere = false;
    await expect(exportRows({ format: "xlsx", content: "groups" })).rejects.toMatchObject({
      name: "TransportError",
    });

    const page = { data: [{ id: 1 }], count: 1, page: 1, itemsPerPage: 10, pages: 1 };
    const { state } = startTableState({
      columns: [mockColumn("id")],
      client: stubClient({ pages: async () => stored(page, "12:05") } as never),
      def: mockTableDef([mockColumn("id")]),
    });
    await expect(createTableExport(state).exportRows()).rejects.toMatchObject({
      name: "TransportError",
    });
  });
});
