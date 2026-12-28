import { createUiTexts, getUiTexts } from "@atscript/ui";
import type { TableGroupingInput } from "@atscript/ui-table";
import type { FilterExpr } from "@uniqu/core";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import {
  openSales,
  saleRows,
  settle,
  startSales,
  stopTime,
  type Row,
  type Sales,
  type SalesTableOptions,
} from "../../__tests__/sales-helpers";
import { mockColumn } from "../../__tests__/table-helpers";
import { createTableChart } from "./chart";
import { createTableGroups, type GroupRow } from "./groups";
import {
  allRowsText,
  factTracks,
  type AllRowsRow,
  type RowFact,
  type SingleRow,
  type SingleRowsOptions,
} from "./single-rows";

// The single rows below the groups of the last level, over a real database.

const rows = saleRows();
let sales: Sales;
beforeAll(async () => {
  sales = await openSales(rows);
});
const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const COUNT = { fn: "count" as const, field: "*" };
const eq = (value: string) => [{ type: "eq" as const, value: [value] }];

interface Asked {
  filter?: FilterExpr;
  controls: Record<string, any>;
}

interface Given extends SalesTableOptions {
  of?: Sales;
  single?: SingleRowsOptions | null;
  /** Its actions, as `/meta` tells them. */
  actions?: object[];
}
async function setup(by: TableGroupingInput["by"], given: Given = {}) {
  const { of = sales, single = {}, actions, ...opts } = given;
  const totals = [
    { fn: "sum" as const, field: "revenue" },
    { fn: "avg" as const, field: "score" },
    COUNT,
  ];
  const def = actions && { ...of.def, actions: actionsOf(of, actions) };
  const table = await startSales(of, { def, ...opts, grouping: { by, totals } });
  /** Answers wait while there is a list. */
  let held: (() => void)[] | null = null;
  let failure: Error | null = null;
  const gate = {
    close: () => (held = []),
    open() {
      for (const go of held ?? []) go();
      held = null;
    },
    held: () => held?.length ?? 0,
    fail: (error: Error | null) => (failure = error),
  };
  const asked: Asked[] = [];
  table.pages.mockImplementation((async (query: Asked, page: number, size: number) => {
    asked.push(query);
    if (held) await new Promise<void>((go) => held!.push(go));
    if (failure) throw failure;
    const found = await of.find(query.filter ?? {});
    const [[field, direction] = []] = Object.entries(query.controls.$sort ?? {});
    if (field) found.sort((a, b) => (a[field] - b[field]) * Number(direction));
    return { data: found.slice(0, size), count: found.length, page, itemsPerPage: size, pages: 1 };
  }) as never);
  const options = ref<SingleRowsOptions | null>(single);
  const groups = createTableGroups(table.state, () => ({ singleRows: options.value }));
  stops.push(groups.start(), table.stop);
  await table.load();
  const open = async (text: string) => {
    groups.toggle(groupOf(text));
    await settle();
  };
  const groupOf = (text: string) =>
    groups.rows.value.find((row) => row.kind === "group" && row.text === text) as GroupRow;
  const singles = () => groups.rows.value.filter((row): row is SingleRow => row.kind === "row");
  const end = () => groups.rows.value.find((row): row is AllRowsRow => row.kind === "rows");
  return { ...table, groups, open, groupOf, singles, end, asked, gate, options };
}
type Setup = Awaited<ReturnType<typeof setup>>;

const actionsOf = ({ def }: Sales, row: object[]) =>
  ({ ...def.actions, row, default: { row: row[0] } }) as unknown as Sales["def"]["actions"];
const salesOf = (names: string[]): Row[] =>
  names.map((country, i) => ({ ...rows[0]!, id: i + 1, country, revenue: `${i}.5`, score: i }));
const groupAt = ({ rows }: Setup["groups"], key: string) =>
  rows.value.find((row) => row.key === key) as GroupRow;
const ids = ({ singles }: Setup) => singles().map(({ row }) => row.id);

describe("the rows of a group", () => {
  it("the first five below it, each number under its total, and how many there are", async () => {
    const table = await setup(["country", "channel"]);
    const { groups, open, singles, end, asked } = table;
    await open("DE");
    expect(asked).toHaveLength(0);
    expect(table.groupOf("web")).toMatchObject({ level: 1, canOpen: true, open: false });
    await open("web");
    const own = rows.filter((row) => row.country === "DE" && row.channel === "web");
    expect(ids(table)).toEqual(own.slice(0, 5).map((row) => row.id));
    const kinds = groups.rows.value.map((row) => row.kind);
    const at = groups.rows.value.indexOf(table.groupOf("web"));
    expect(kinds.slice(at, at + 7)).toEqual(["group", ...Array(5).fill("row"), "rows"]);
    expect(singles()[1]).toMatchObject({
      level: 2,
      index: 1,
      parents: "DE / web",
      parentKey: table.groupOf("web").key,
      outdated: false,
    });
    const first = singles()[0]!;
    // Without the totals and the groups: those say the same in every row.
    expect(first.facts.map(({ path }) => path)).toEqual(["id", "isPaid", "customerId", "soldAt"]);
    expect(first.facts[1]).toMatchObject({ label: "Is Paid", text: own[0]!.isPaid ? "Yes" : "No" });
    const { state } = table;
    const column = (path: string) => state.allColumns.value.find((c) => c.path === path)!;
    expect(first.cells).toEqual([
      { key: "sum(revenue)", text: state.cellText(first.row, column("revenue")) },
      { key: "avg(score)", text: state.cellText(first.row, column("score")) },
      { key: "count(*)", text: "" },
    ]);
    expect(first.cells[0]!.text).toMatch(/[€$¥]/u);
    expect(end()).toMatchObject({ shown: 5, count: own.length });
    expect(groups.message.value).toBe(`DE / web: 5 of ${own.length} rows`);
  });

  it.each([
    [1, 1, undefined, "1 row"],
    [5, 5, undefined, "5 rows"],
    // "All 6 rows" would hide one alone.
    [6, 6, undefined, "6 rows"],
    [7, 5, 7, "5 of 7 rows"],
  ])("%i of them: %i are shown", async (has, shown, count, message) => {
    const own = await openSales(salesOf([...Array(has).fill("A"), "B"]));
    const { groups, open, singles, end } = await setup(["country"], { of: own });
    await open("A");
    expect(singles()).toHaveLength(shown);
    expect(end()?.count).toBe(count);
    expect(groups.message.value).toBe(`A: ${message}`);
  });

  it("as many as the app says, with the columns it names", async () => {
    const { open, singles, end, options } = await setup(["country"], {
      single: { limit: 2, fields: ["branch", "nothing", "channel"] },
    });
    await open("DE");
    expect(singles().map(({ facts }) => facts.map(({ path }) => path))).toEqual([
      ["branch", "channel"],
      ["branch", "channel"],
    ]);
    expect(end()?.shown).toBe(2);
    options.value = { limit: 30 };
    await settle();
    expect(singles()).toHaveLength(24);
    expect(end()).toBeUndefined();
    // It shows them in another way now.
    options.value = null;
    await settle();
    expect(singles()).toHaveLength(0);
  });

  it("a server that does not count: only that there are more", async () => {
    const table = await setup(["country"]);
    const answer = table.pages.getMockImplementation()! as (...of: unknown[]) => Promise<object>;
    table.pages.mockImplementation((async (...of: unknown[]) => ({
      ...(await answer(...of)),
      count: 6,
      more: true,
    })) as never);
    await table.open("DE");
    expect(table.end()).toMatchObject({ shown: 5, count: undefined });
    expect(table.groups.message.value).toBe("DE: The first 5 rows");
  });

  it("without the option nothing opens, and nothing is asked", async () => {
    const { groups, groupOf, open, asked } = await setup(["country"], { single: null });
    expect(groupOf("DE").canOpen).toBe(false);
    await open("DE");
    expect(asked).toHaveLength(0);
    expect(groups.rows.value.every((row) => row.kind === "group")).toBe(true);
  });
});

describe("what they are asked with", () => {
  it("the filters, the search and the sorters of the table, and its columns", async () => {
    const table = await setup(["country"], { query: { forceFilters: { score: { $gt: 3 } } } });
    const { state, open, asked, groups, groupOf } = table;
    state.columnNames.value = ["id", "branch"];
    state.filters.value = { channel: eq("web") };
    state.query();
    await settle();
    await open("DE");
    expect(asked.at(-1)!.filter).toEqual(groups.filterOf(groupOf("DE")).filter);
    const { $select, $sort } = asked.at(-1)!.controls;
    expect($select).toEqual(
      expect.arrayContaining(["id", "branch", "revenue", "currency", "score"]),
    );
    expect($sort).toBeUndefined();
    state.sorters.value = [{ field: "score", direction: "desc" }];
    await settle();
    expect(asked.at(-1)!.controls.$sort).toEqual({ score: -1 });
    expect(asked).toHaveLength(2);
    state.columnNames.value = ["branch", "id"];
    await settle();
    // The database cannot search.
    table.aggregate.mockImplementation(async ({ filter, controls }) => {
      const { $search: _, ...rest } = controls as Record<string, unknown>;
      return sales.run({ filter, controls: rest } as never);
    });
    state.searchTerm.value = "tea";
    void groups.refresh();
    await settle();
    expect(asked.at(-1)!.controls.$search).toBe("tea");
  });

  it("'Open all' opens no rows, 'Close all' closes them; a closed group keeps its rows", async () => {
    const table = await setup(["country", "channel"]);
    const { groups, open, asked, singles } = table;
    await groups.openAll();
    await settle();
    expect(asked).toHaveLength(0);
    await open("web");
    expect(singles().length).toBeGreaterThan(0);
    await open("web");
    expect(singles()).toHaveLength(0);
    await open("web");
    expect(asked).toHaveLength(1);
    groups.closeAll();
    expect(groups.rows.value.every((row) => row.kind === "group")).toBe(true);
  });

  it("a level that is gone or new asks for no rows by itself", async () => {
    const { state, groups, asked } = await setup(["country", "channel"]);
    await groups.openAll();
    await settle();
    state.grouping.value = { ...state.grouping.value!, by: [{ field: "country" }] };
    await settle();
    expect(asked).toHaveLength(0);
    expect(groups.rows.value.every((row) => row.kind === "group" && !row.open)).toBe(true);
  });
});

describe("while something changes", () => {
  it("the old rows stay until the new ones are there; open groups stay open", async () => {
    const table = await setup(["country"]);
    const { state, open, singles, gate, groupOf, groups } = table;
    await open("DE");
    gate.close();
    void groups.refresh();
    await settle();
    expect(singles()).toHaveLength(5);
    expect(singles()[0]!.outdated).toBe(true);
    expect(groupOf("DE").loading).toBe(true);
    gate.open();
    await settle();
    expect(singles()[0]!.outdated).toBe(false);
    expect(groupOf("DE").loading).toBe(false);
    state.filters.value = { channel: eq("shop") };
    state.query();
    await settle();
    expect(singles()).toHaveLength(5);
    expect(singles().every(({ row }) => row.channel === "shop")).toBe(true);
    // The group goes, and comes back open.
    state.filters.value = { country: eq("FR") };
    state.query();
    await settle();
    expect(singles()).toHaveLength(0);
    state.filters.value = {};
    state.query();
    await settle();
    expect(singles()).toHaveLength(5);
  });

  it("an answer that comes late is not shown", async () => {
    const table = await setup(["country"]);
    const { state, open, gate, groupOf } = table;
    gate.close();
    await open("DE");
    expect(groupOf("DE")).toMatchObject({ open: true, loading: true });
    state.sorters.value = [{ field: "score", direction: "desc" }];
    await settle();
    gate.open();
    await settle();
    const own = rows.filter((row) => row.country === "DE").map((row) => row.score);
    expect(table.singles()[0]!.row.score).toBe(Math.max(...own));
  });

  it("a failure has a row to try again, and the rest stays", async () => {
    const table = await setup(["country"]);
    const { groups, open, singles, gate, groupOf } = table;
    await open("FR");
    gate.fail(new Error("down"));
    await open("DE");
    const failed = groups.rows.value.find((row) => row.kind === "failed")!;
    expect(failed).toMatchObject({ of: "rows", level: 1, parentKey: groupOf("DE").key });
    expect(groupOf("DE").loading).toBe(false);
    expect(groups.message.value).toBe("");
    expect(singles().every(({ parents }) => parents === "FR")).toBe(true);
    gate.fail(null);
    const again = groups.loadMore(failed);
    expect(groupOf("DE").loading).toBe(true);
    await again;
    await settle();
    expect(groups.rows.value.some((row) => row.kind === "failed")).toBe(false);
    expect(singles()).toHaveLength(10);
  });

  it("a silent refresh that fails leaves the rows; rows that are gone say so", async () => {
    const table = await setup(["country"]);
    const { state, open, singles, end, gate, groups } = table;
    await open("DE");
    gate.fail(new Error("down"));
    state.query({ silent: true });
    await settle();
    expect(singles()).toHaveLength(5);
    expect(singles()[0]!.outdated).toBe(false);
    gate.fail(null);
    table.pages.mockImplementation((async () => ({ data: [], count: 0 })) as never);
    void groups.refresh();
    await settle();
    expect(singles()).toHaveLength(0);
    expect(end()).toMatchObject({ shown: 0, count: 0 });
    expect(groups.message.value).toBe("");
  });

  // WHY: the rows are asked for behind the groups, and looked old until the groups were there.
  it("a silent refresh shows nothing on its way, a loud one does", async () => {
    const { state, groups, groupOf, open, singles, ...table } = await setup(["country"]);
    await open("DE");
    const seen = () => [groupOf("DE").loading, singles().some(({ outdated }) => outdated)];
    table.gate.close();
    // The groups first, then the rows.
    const { aggregate } = state.grouped;
    let go!: () => void;
    const held = new Promise<void>((resolve) => (go = resolve));
    state.grouped.aggregate = async (...args) => {
      await held;
      return aggregate(...args);
    };
    const steps = async () => {
      await settle();
      const first = seen();
      go();
      await settle();
      return [first, seen()];
    };
    state.query({ silent: true });
    expect(await steps()).toEqual([
      [false, false],
      [false, false],
    ]);
    void groups.refresh();
    expect((await steps())[1]).toEqual([true, true]);
    table.gate.open();
    await settle();
    expect(seen()).toEqual([false, false]);
  });

  it("three requests at a time, as for groups in groups", async () => {
    const { groups, gate, asked } = await setup(["customerId"]);
    gate.close();
    for (const row of groups.rows.value) groups.toggle(row);
    await settle();
    expect(asked).toHaveLength(3);
    gate.open();
    await vi.waitFor(() => expect(asked).toHaveLength(13));
    await settle();
  });

  // WHY: a client that makes one request of the calls made together, such as a `$batch`, can do so.
  it("the three are asked for in one tick, and the next three when all of them are there", async () => {
    const { groups, pages, asked } = await setup(["customerId"]);
    const answer = pages.getMockImplementation()!;
    const bundles: number[] = [];
    let isOpen = false;
    pages.mockImplementation((...args) => {
      if (!isOpen) {
        isOpen = true;
        bundles.push(0);
        queueMicrotask(() => (isOpen = false));
      }
      bundles[bundles.length - 1]!++;
      return answer(...args);
    });
    for (const row of groups.rows.value) groups.toggle(row);
    await vi.waitFor(() => expect(asked).toHaveLength(13));
    await settle();
    expect(bundles).toEqual([3, 3, 3, 3, 1]);
  });

  it("a server that says 429: all wait, then ask again, and nothing says failed", async () => {
    const { state, groups, pages, asked, singles } = await setup(["customerId"]);
    const problems = vi.fn();
    state.grouped.reportError = problems;
    const answer = pages.getMockImplementation()!;
    let refused = 0;
    let isLimited = true;
    pages.mockImplementation((...args) => {
      if (!isLimited) return answer(...args);
      refused++;
      return Promise.reject(Object.assign(new Error("Too many requests"), { status: 429 }));
    });
    stopTime();
    const open = groups.rows.value.filter((row): row is GroupRow => row.kind === "group");
    for (const row of open) groups.toggle(row);
    await settle();
    // The first three; the others are not sent while they wait.
    expect(refused).toBe(3);
    expect(open.every(({ key }) => groupAt(groups, key).loading)).toBe(true);
    isLimited = false;
    await vi.advanceTimersByTimeAsync(999);
    expect([refused, asked.length]).toEqual([3, 0]);
    await vi.advanceTimersByTimeAsync(1);
    vi.useRealTimers();
    await vi.waitFor(() => expect(asked).toHaveLength(13));
    await settle();
    expect(new Set(singles().map(({ parentKey }) => parentKey)).size).toBe(open.length);
    expect(groups.rows.value.some((row) => row.kind === "failed")).toBe(false);
    expect(problems).not.toHaveBeenCalled();
  });

  it("other rows asked for while it waits: the wait is over", async () => {
    const { groups, pages, open, groupOf, singles } = await setup(["country"]);
    const answer = pages.getMockImplementation()!;
    pages.mockImplementation(() =>
      Promise.reject(Object.assign(new Error("Too many requests"), { status: 429 })),
    );
    stopTime();
    await open("DE");
    expect([groupOf("DE").loading, pages.mock.calls.length]).toEqual([true, 1]);
    pages.mockImplementation(answer);
    void groups.refresh();
    await settle();
    await settle();
    // Without the time having gone on.
    expect([groupOf("DE").loading, singles().length]).toEqual([false, 5]);
  });
});

describe("beside a chart by a month that is a text", () => {
  it("a click on a month leaves only its rows in the open group", async () => {
    const own = await openSales(
      rows.map((row, i) => ({ ...row, soldMonth: i % 3 === 0 ? "2026-10" : "2026-11" })),
    );
    const table = await setup(["country"], { of: own, single: { limit: 500 } });
    const { state, open, singles } = table;
    const chart = createTableChart(state, () => ({
      by: { field: "soldMonth", period: "month" },
      total: COUNT,
    }));
    chart.start();
    await settle();
    await open("DE");
    const all = ids(table).length;
    expect(chart.points.value.map(({ text }) => text)).toEqual(["October 2026", "November 2026"]);

    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    chart.choose(chart.points.value[0]!);
    await nextTick();
    vi.advanceTimersByTime(500);
    vi.useRealTimers();
    await settle();
    await settle();
    const found = await own.find({ country: "DE", soldMonth: "2026-10" });
    expect(found.length).toBeGreaterThan(0);
    expect(found.length).toBeLessThan(all);
    expect(new Set(ids(table))).toEqual(new Set(found.map(({ id }) => id)));
    expect(singles()).toHaveLength(found.length);
    expect(singles().every(({ row, outdated }) => row.soldMonth === "2026-10" && !outdated)).toBe(
      true,
    );
  });
});

describe("a click on a row", () => {
  const ship = { name: "ship", label: "Ship", level: "row", processor: "backend", value: "ship" };
  const edit = { ...ship, name: "edit", processor: "navigate", value: "/sales/$1" };
  const click = (over: Partial<MouseEvent> = {}) =>
    ({ type: "click", button: 0, preventDefault: vi.fn(), ...over }) as unknown as MouseEvent;

  it("nothing where the table has no main action", async () => {
    const { open, singles } = await setup(["country"]);
    await open("DE");
    expect(singles()[0]).toMatchObject({ opens: undefined, href: undefined });
  });

  it("tells the app, in place of the action of the server", async () => {
    const { state, open, singles, groups } = await setup(["country"], { actions: [edit] });
    await open("DE");
    expect(singles()[0]).toMatchObject({
      opens: "link",
      href: `/sales/${String(singles()[0]!.row.id)}`,
    });
    const heard = vi.fn();
    state.registerMainActionListener(heard);
    await nextTick();
    expect(singles()[1]).toMatchObject({ opens: "action", href: undefined });
    const event = click();
    groups.openRow(singles()[1]!, event);
    expect(heard).toHaveBeenCalledWith({ row: singles()[1]!.row, absIndex: 1, event });
    // On the button itself the two clicks have done it.
    const button = document.createElement("button");
    groups.openRow(singles()[1]!, click({ type: "dblclick", target: button }));
    expect(heard).toHaveBeenCalledTimes(1);
    groups.openRow(singles()[1]!, click({ type: "dblclick", target: document.body }));
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("runs the default action; a click with a key on a link is the browser's", async () => {
    const { state, open, singles, groups } = await setup(["country"], { actions: [edit] });
    const trigger = vi.spyOn(state.actions, "trigger").mockResolvedValue(undefined);
    await open("DE");
    const [row] = singles();
    const prevented = vi.fn();
    const other = click({ metaKey: true, preventDefault: prevented });
    groups.openRow(row!, other);
    expect(trigger).not.toHaveBeenCalled();
    expect(prevented).not.toHaveBeenCalled();
    groups.openRow(row!, click({ preventDefault: prevented }));
    expect(prevented).toHaveBeenCalled();
    expect(trigger).toHaveBeenCalledTimes(1);
    expect(trigger.mock.calls[0]![1]).toMatchObject({ row: row!.row });
  });

  it("not an action that the page excludes or the row does not allow", async () => {
    const own = await setup(["country"], { actions: [ship] });
    await own.open("DE");
    expect(own.asked.at(-1)!.controls.$actions).toBe(true);
    expect(own.singles()[0]!.opens).toBe("action");
    own.singles()[0]!.row.$actions = [];
    own.state.rowActions.value = { exclude: ["ship"] };
    await settle();
    expect(own.singles()[0]!.opens).toBeUndefined();
  });
});

describe("how they are shown", () => {
  it("the line below them", () => {
    const { t } = getUiTexts();
    const said = (shown: number, count: number | undefined, isWay: boolean) =>
      allRowsText({ shown, count } as AllRowsRow, isWay, t);
    expect(said(5, 1320, true)).toBe("All 1,320 rows");
    const german = createUiTexts({ locale: () => "de" });
    expect(allRowsText({ shown: 5, count: 1320 } as AllRowsRow, true, german.t)).toBe(
      "All 1.320 rows",
    );
    expect(said(1, undefined, false)).toBe("The first row");
    expect(said(5, undefined, true)).toBe("All rows");
    expect(said(5, 132, false)).toBe("The first 5 of 132 rows");
    expect(said(5, undefined, false)).toBe("The first 5 rows");
    expect(said(0, 0, true)).toBe("No rows any more.");
  });

  it("the texts share the room as the columns of the table do, by a width of the user too", () => {
    const facts = ["id", "name", "at"].map(
      (path) => ({ path, column: mockColumn(path) }) as RowFact,
    );
    const widths = { id: { w: "65px", d: "" }, name: { w: "20em", d: "" } };
    expect(factTracks(facts, widths)).toBe("minmax(0, 5fr) minmax(0, 20fr) minmax(0, 15fr)");
  });
});
