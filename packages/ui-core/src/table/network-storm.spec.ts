import "fake-indexeddb/auto";
import { Client } from "@atscript/db-client";
import { createOfflineStore } from "@atscript/db-client/offline";
import { getUiTexts, type ClientLike } from "@atscript/ui";
import { parseUrl } from "@uniqu/url";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { openSales, saleRows, type Sales } from "../__tests__/sales-helpers";
import { isCut, retryNow } from "../network";
import { shallowRef, watch } from "../reactivity";
import { createTable, type Table } from "./create-table";
import { createTableChart } from "./grouping/chart";
import { createTableGroups } from "./grouping/groups";
import { createTableKpis } from "./grouping/kpis";
import { createRowsPart } from "./page-parts";
import { createTableExport } from "./table-export";

// WHY: one chart whose request never got an answer took the page offline, each answer of the others
// brought it back, and that asked for everything again: hundreds of requests in a second, without end.
// Here is the number of requests in a minute, however the answers come: real client, real store.

// A minute of it takes a moment of ours, and more on a busy computer.
vi.setConfig({ testTimeout: 30_000 });

let sales: Sales;
beforeAll(async () => {
  sales = await openSales(saleRows());
});

/** `gives up`: the app has a time limit of its own for each request. */
type Fault = "lost" | "gives up" | number | { status: number; retryAfter: string };
interface Asked {
  /** `chart isPaid`, `rows`, `meta`, with the table before it. */
  what: string;
  /** Since something is wrong, in milliseconds. */
  at: number;
  /** Which request it is since then. */
  nth: number;
}
/** What is wrong with a request, if anything. */
type Wrong = (asked: Asked) => Fault | undefined;

let wrong: Wrong | undefined;
let since = 0;
/** How often the page was taken for offline since then. */
let losses = 0;
let sent: Asked[] = [];
let lastSent = 0;
let stops: (() => void)[] = [];
/** A failure can come sooner than the answers, which take 10 ms, and later. */
let failMs = 1;

function goWrong(how: Wrong): void {
  since = Date.now();
  sent = [];
  losses = 0;
  wrong = how;
}

beforeEach(() => {
  wrong = undefined;
  sent = [];
  failMs = 1;
  stops.push(watch(isCut, (isLost) => void (losses += Number(isLost))));
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout"],
    now: new Date("2026-06-10T12:05:00Z"),
  });
});
afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
  vi.useRealTimers();
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** `@db.http.offline` in the model: a store keeps it. */
const answer = (value: unknown) =>
  new Response(JSON.stringify(value), { headers: { "Atscript-Offline": "seen" } });

/** The `fetch` of the app. */
async function fetchOfApp(
  input: string | URL | Request,
  { signal }: RequestInit = {},
): Promise<Response> {
  const cancelled = new Promise<never>((_, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason));
  });
  return Promise.race([serve(input), cancelled]);
}

async function serve(input: string | URL | Request): Promise<Response> {
  const { pathname, search } = new URL(input as string, "http://localhost");
  const [table, kind] = pathname.split("/").slice(-2);
  const { filter, controls } = parseUrl(search.slice(1));
  const by = (controls as { $groupBy?: string[] }).$groupBy;
  const isTotals = by !== undefined || JSON.stringify(controls.$select ?? "").includes('"$fn"');
  const what = `${table} ${kind === "meta" ? kind : isTotals ? `by ${by?.join() ?? ""}` : "rows"}`;
  const asked = { what, at: Date.now() - since, nth: sent.length };
  lastSent = Date.now();
  if (wrong) sent.push(asked);
  const fault = wrong?.(asked);
  if (fault !== undefined) {
    await sleep(failMs);
    if (fault === "lost") throw new TypeError("Failed to fetch");
    if (fault === "gives up") throw new DOMException("The operation was aborted.", "AbortError");
    const { status, retryAfter } = typeof fault === "number" ? { status: fault } : fault;
    return new Response("no", {
      status,
      headers: retryAfter === undefined ? {} : { "Retry-After": retryAfter },
    });
  }
  await sleep(10);
  if (kind === "meta") return answer(sales.meta);
  if (isTotals) return answer(await sales.run({ filter, controls } as never));
  const { $page = 1, $size = 25 } = controls as Record<string, number>;
  const rows = await sales.find(filter ?? {});
  return answer({
    data: rows.slice(($page - 1) * $size, $page * $size),
    count: rows.length,
    page: $page,
    itemsPerPage: $size,
    pages: Math.ceil(rows.length / $size),
  });
}

/** The time goes on, and the database of the browser has its turns while something is under way. */
async function pass(ms: number): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const isBusy = Date.now() - lastSent < 150;
    await vi.advanceTimersByTimeAsync(isBusy ? 50 : 500);
    for (let i = 0; i < 12; i++) await new Promise((resolve) => setImmediate(resolve));
  }
}

let pages = 0;
type Page = "totals" | "rows" | "two tables";
async function openPage(kind: Page, hasStore: boolean) {
  // A client is kept with its address.
  const base = `/storm-${++pages}`;
  const offline = hasStore ? createOfflineStore({ name: base }) : undefined;
  await offline?.setUser("ada");
  const clientFactory = (url: string) =>
    new Client(url, { fetch: fetchOfApp, offline, metaStore: false }) as unknown as ClientLike;
  function open(url: string, hasTotals: boolean): Table {
    const grouping = { by: ["country", "channel"], totals: [{ fn: "sum", field: "revenue" }] };
    const table = createTable(
      url,
      {
        clientFactory,
        metaKey: {},
        queryOnMount: true,
        ...(hasTotals && { grouping: shallowRef(grouping) as never, queryRows: false }),
      } as never,
      { texts: getUiTexts() },
    );
    stops.push(table.start());
    states.push(table.state);
    tables.push(table);
    return table;
  }
  const notes: (() => string)[] = [];
  const states: Table["state"][] = [];
  const tables: Table[] = [];
  const errors: Record<string, () => Error | null | undefined> = {};
  let groups: ReturnType<typeof createTableGroups> | undefined;
  let paid: ReturnType<typeof createTableChart> | undefined;
  let branch: ReturnType<typeof createTableChart> | undefined;
  if (kind !== "rows") {
    const { state } = open(`${base}/sales`, true);
    groups = createTableGroups(state);
    paid = createTableChart(state, () => ({ by: "isPaid", total: "revenue" }));
    // The user can ask it another question.
    branch = createTableChart(state, () => ({
      byChoices: ["branch", "channel"],
      total: "revenue",
    }));
    const parts = {
      paid,
      tiles: createTableKpis(state, () => ({ tiles: [{ total: "revenue" }], compare: false })),
      branch,
      groups,
    };
    for (const [name, part] of Object.entries(parts)) {
      stops.push(part.start());
      notes.push(() => part.offlineNote.value);
      errors[name] = () => part.error.value;
    }
  }
  if (kind !== "totals") {
    const { state } = open(`${base}/orders`, false);
    const part = createRowsPart(state);
    stops.push(part.start());
    notes.push(() => part.offlineNote.value);
    errors.rows = () => state.queryError.value ?? state.metadataError.value;
  }
  await pass(1000);
  if (groups?.rows.value[0]?.kind === "group") groups.toggle(groups.rows.value[0]);
  await pass(1000);
  return {
    states,
    tables,
    groups,
    paid,
    branch,
    refresh: () => states.forEach((state) => state.query()),
    notes: () => notes.map((note) => note()).filter(Boolean),
    /** The parts with an error, and its name or its text. */
    errors: () =>
      Object.fromEntries(
        Object.entries(errors).flatMap(([name, error]) => {
          const now = error();
          return now ? [[name, now.name === "Error" ? now.message : now.name]] : [];
        }),
      ),
  };
}

const isPaid = ({ what }: Asked) => what.includes("isPaid");
const isOrders = ({ what }: Asked) => what.startsWith("orders");
const inTurns = ({ at }: Asked) => at % 6000 < 3000;
const after = { status: 503, retryAfter: "1" };
const all = () => true;
const allButMeta = ({ what }: Asked) => !what.endsWith("meta");

/** Which requests fail and how, and whether the page is offline after a minute. */
const cases: [string, (asked: Asked) => boolean, Fault, ("offline" | "online")?][] = [
  ["one part has no answer, for good", isPaid, "lost"],
  ["one part says 502, for good", isPaid, 502],
  ["one part says 503 and when to come again", isPaid, after],
  ["one part says 500", isPaid, 500],
  ["one part says 429", isPaid, 429],
  ["the other table has no answer, for good", isOrders, "lost"],
  ["the other table says 502, for good", isOrders, 502],
  ["each second request has no answer", ({ nth }) => nth % 2 === 0, "lost"],
  ["a proxy says 200 and 502 in turns", ({ nth }) => nth % 2 === 0, 502],
  ["three seconds there, three seconds gone", inTurns, "lost"],
  ["the same with 502", inTurns, 502],
  ["only the question has no answer", ({ what }) => what.endsWith("meta"), "lost"],
  ["everything is gone", all, "lost", "offline"],
  ["a proxy says 502 to everything", all, 502, "offline"],
  ["a proxy says 504 to everything", all, 504, "offline"],
  ["a proxy says 502 to all but the question", allButMeta, 502, "online"],
  ["a proxy says 503 to all but the question, and when to come again", allButMeta, after, "online"],
  ["one part gives up, for good", isPaid, "gives up"],
  ["each second request gives up", ({ nth }) => nth % 2 === 0, "gives up"],
  ["everything gives up", all, "gives up", "offline"],
  ["everything is back after 20 seconds", ({ at }) => at < 20_000, "lost"],
  ["the same with 502", ({ at }) => at < 20_000, 502],
];
/**
 * Loading the page takes 15 requests at most, with the question. It may do so five times in the first
 * minute, and then once in a minute.
 */
const MOST = 5 * 15 + 1;

describe.each([
  ["totals", 1],
  ["totals", 30],
  ["rows", 1],
  ["two tables", 30],
] as const)("%s, a failure after %i ms: a minute", (kind, ms) => {
  describe.each([
    ["without a store", false],
    ["with a store on the device", true],
  ])("%s", (_, hasStore) => {
    it.each(cases)("%s", async (_, isWrong, fault, end) => {
      failMs = ms;
      const page = await openPage(kind, hasStore);
      expect([page.errors(), page.notes()]).toEqual([{}, []]);
      goWrong((asked) => (isWrong(asked) ? fault : undefined));
      page.refresh();
      await pass(60_000);
      expect(sent.length).toBeLessThan(MOST);
      if (end) expect(isCut()).toBe(end === "offline");
      if (isWrong === isPaid) {
        expect(losses).toBe(0);
        expect(Object.keys(page.errors()).filter((part) => part !== "paid")).toEqual([]);
      }

      // Offline, it heals by itself, and so do data from the device; an error of its own waits for the
      // user, as ever.
      const hasFailed = !isCut() && Object.keys(page.errors()).length > 0;
      goWrong(() => undefined);
      if (hasFailed) page.refresh();
      await pass(61_000);
      expect([isCut(), page.errors(), page.notes()]).toEqual([false, {}, []]);
      expect(sent.length).toBeLessThan(MOST);
    });
  });
});

describe("from the start of the page", () => {
  it.each(cases)("%s", async (_, isWrong, fault) => {
    goWrong((asked) => (isWrong(asked) ? fault : undefined));
    const page = await openPage("two tables", false);
    await pass(60_000);
    expect(sent.length).toBeLessThan(MOST);
    const wasCut = isCut();
    goWrong(() => undefined);
    if (!wasCut) page.refresh();
    await pass(61_000);
    expect(isCut()).toBe(false);
  });
});

it.each(Array.from({ length: 12 }, (_, i) => i + 1))(
  "any mixture of answers: no more in a minute (%i)",
  async (seed) => {
    let last = seed * 7919;
    const random = () => (last = (last * 48_271) % 2_147_483_647) / 2_147_483_647;
    const faults = [
      "lost",
      "gives up",
      502,
      503,
      500,
      after,
      undefined,
      undefined,
      undefined,
    ] as const;
    const page = await openPage("two tables", seed % 2 === 0);
    goWrong(() => {
      failMs = 1 + Math.floor(random() * 60);
      return faults[Math.floor(random() * faults.length)];
    });
    page.refresh();
    for (let minute = 0; minute < 3; minute++) {
      const before = sent.length;
      await pass(60_000);
      expect(sent.length - before).toBeLessThan(MOST);
    }
  },
);

// WHY: a page that was opened, or refreshed, while a proxy had nobody behind it kept its errors until
// the user asked each part again.
describe.each([
  ["no answer", "lost"],
  ["502", 502],
  ["503", 503],
  ["504", 504],
] as const)("the service is gone for 20 seconds, with %s to everything", (_, fault) => {
  it.each(["totals", "rows", "two tables"] as const)(
    "%s: a note, no error, and all is back by itself",
    async (kind) => {
      const page = await openPage(kind, false);
      goWrong(() => fault);
      page.refresh();
      await pass(20_000);
      // One for each table.
      const count = kind === "two tables" ? 2 : 1;
      expect([isCut(), page.errors(), page.notes().length]).toEqual([true, {}, count]);
      goWrong(() => undefined);
      // The longest pause that has begun by then.
      await pass(21_000);
      expect([isCut(), page.errors(), page.notes()]).toEqual([false, {}, []]);
      expect(sent.length).toBeLessThan(20);
    },
  );

  it("from the start of the page: back by itself, too", async () => {
    goWrong(() => fault);
    const page = await openPage("two tables", false);
    await pass(18_000);
    expect(new Set(Object.values(page.errors()))).toEqual(new Set(["OfflineError"]));
    goWrong(() => undefined);
    await pass(21_000);
    expect([isCut(), page.errors(), page.notes()]).toEqual([false, {}, []]);
  });

  it("the user asks at once: all is back at once", async () => {
    const page = await openPage("two tables", false);
    goWrong(() => fault);
    page.refresh();
    await pass(20_000);
    goWrong(() => undefined);
    void retryNow();
    await pass(1000);
    expect([isCut(), page.errors(), page.notes()]).toEqual([false, {}, []]);
    expect(sent.length).toBeLessThan(20);
  });
});

it.each([
  ["everything is gone", () => "lost"],
  ["a proxy says 502 to everything", () => 502],
  ["a proxy says 200 and 502 in turns", ({ nth }) => (nth % 2 === 0 ? 502 : undefined)],
  ["three seconds there, three seconds gone", (asked) => (inTurns(asked) ? 502 : undefined)],
] as [string, Wrong][])(
  "a user who presses the button again and again: %s, a minute",
  async (_, how) => {
    for (const hasStore of [false, true]) {
      const page = await openPage("two tables", hasStore);
      goWrong(how);
      page.refresh();
      for (let i = 0; i < 120; i++) {
        void retryNow();
        await pass(500);
      }
      // Beside those of the page: a question each 5 seconds, and what loads after an answer.
      expect(sent.length).toBeLessThan(MOST);
    }
  },
);

it("a user who changes the filter again and again: what the page cancels is no sign of a loss", async () => {
  const page = await openPage("two tables", false);
  goWrong(() => undefined);
  for (let i = 0; i < 12; i++) {
    for (const state of page.states) {
      state.filters.value = { country: [{ type: "eq", value: [i % 2 ? "DE" : "FR"] }] };
      state.query();
    }
    await vi.advanceTimersByTimeAsync(5);
  }
  await pass(2000);
  expect(sent.length).toBeGreaterThan(30);
  expect(sent.filter(({ what }) => what.endsWith("meta"))).toEqual([]);
  expect([losses, page.errors(), page.notes()]).toEqual([0, {}, []]);
});

it("a table whose definition gets no answer asks for it once more when the server is there", async () => {
  goWrong(({ what, nth }) => (what === "orders meta" && nth === 0 ? "lost" : undefined));
  expect((await openPage("rows", false)).errors()).toEqual({});
  // The definition, the question whether the server is there, the definition again, the rows.
  const meta = "orders meta";
  expect(sent.map(({ what }) => what)).toEqual([meta, meta, meta, "orders rows"]);

  let count = 0;
  goWrong(({ what }) => (what === meta && ++count % 2 ? "lost" : undefined));
  expect((await openPage("rows", false)).errors()).toEqual({ rows: "TransportError" });
  await pass(60_000);
  expect(sent).toHaveLength(4);
});

it("back again, only what was read before the loss is asked for", async () => {
  const page = await openPage("two tables", false);
  goWrong(() => "lost");
  page.refresh();
  await pass(1000);
  wrong = () => undefined;
  await pass(3000);
  wrong = () => "lost";
  page.refresh();
  await pass(500);
  expect(isCut()).toBe(true);
  // It answers again, but the last loss was a moment ago: the page waits.
  goWrong(() => undefined);
  page.paid!.refresh();
  await pass(500);
  expect([isCut(), sent.some(isPaid)]).toEqual([true, true]);
  sent = [];
  await pass(5000);
  expect([isCut(), page.errors(), page.notes()]).toEqual([false, {}, []]);
  const asked = sent.map(({ what }) => what);
  expect(asked).toEqual(expect.arrayContaining(["orders rows", "sales by country,currency"]));
  expect(sent.filter(isPaid)).toEqual([]);

  // The same when the user has loaded everything anew meanwhile.
  wrong = () => "lost";
  page.refresh();
  await pass(500);
  goWrong(() => undefined);
  page.refresh();
  await pass(500);
  expect(isCut()).toBe(true);
  sent = [];
  await pass(10_000);
  expect([isCut(), page.errors(), page.notes()]).toEqual([false, {}, []]);
  expect(sent.map(({ what }) => what)).toEqual(["orders meta"]);
});

// WHY: a page with totals whose definition was refused stayed empty, without a word and a way on.
describe("the definition of the table is refused", () => {
  const isMeta = ({ what }: Asked) => what.endsWith("meta");
  const metas = () => sent.filter(isMeta).length;

  it.each([
    ["429", 429, [0, 1000, 3000]],
    ["503 and when to come again", { status: 503, retryAfter: "2" }, [0, 2000, 4000]],
  ] as [string, Fault, number[]][])(
    "with %s: it is waited for, and all is there without a word",
    async (_, fault, times) => {
      for (const kind of ["totals", "rows"] as const) {
        goWrong((asked) => (isMeta(asked) && metas() <= 2 ? fault : undefined));
        const page = await openPage(kind, false);
        await pass(8000);
        expect(page.errors()).toEqual({});
        expect(losses).toBe(0);
        const at = sent.filter(isMeta).map((asked) => asked.at);
        expect(at).toHaveLength(3);
        for (const [i, time] of times.entries()) expect(at[i]! - time).toBeLessThan(200);
        expect(sent.length).toBeGreaterThan(3);
      }
    },
  );

  it.each([
    ["429", 429, 4],
    ["500", 500, 1],
    ["403", 403, 1],
  ])("with %s for good: each part says so, and asks for it again", async (_, fault, count) => {
    goWrong((asked) => (isMeta(asked) ? fault : undefined));
    const page = await openPage("totals", false);
    await pass(10_000);
    const [state] = page.states;
    const parts = ["paid", "tiles", "branch", "groups"];
    expect(Object.keys(page.errors())).toEqual(parts);
    expect(new Set(Object.values(page.errors())).size).toBe(1);
    expect([state!.loading.value, sent.length]).toEqual([false, count]);

    // Again refused: the same words, and one more round for all parts.
    const again = [
      () => page.groups!.refresh(),
      () => page.paid!.refresh(),
      () => page.refresh(),
      () => void state!.queryImmediate(),
    ];
    for (const ask of again) {
      sent = [];
      void ask();
      expect(page.errors()).toEqual({});
      await pass(20_000);
      expect(Object.keys(page.errors())).toEqual(parts);
      // One that has just been refused three times is not waited for again.
      expect(sent.length).toBeGreaterThan(0);
      expect(sent.length).toBeLessThanOrEqual(count);
    }
    goWrong(() => undefined);
    void page.paid!.refresh();
    await pass(1000);
    expect([page.errors(), metas()]).toEqual([{}, 1]);
    expect(page.groups!.rows.value.length).toBeGreaterThan(0);
    expect(page.paid!.points.value.length).toBeGreaterThan(0);
    // The definition, and each part once.
    expect(sent.length).toBeLessThan(10);
  });

  it("the rows load once when the user asks again", async () => {
    goWrong(() => 500);
    const page = await openPage("rows", false);
    expect(Object.keys(page.errors())).toEqual(["rows"]);
    goWrong(() => undefined);
    page.refresh();
    await pass(1000);
    expect([page.errors(), sent.map(({ what }) => what)]).toEqual([
      {},
      ["orders meta", "orders rows"],
    ]);
  });

  it("a page that is left while it waits asks no more; one that comes back asks anew", async () => {
    goWrong((asked) => (isMeta(asked) ? 429 : undefined));
    const page = await openPage("rows", false);
    const count = sent.length;
    for (const stop of stops.splice(1)) stop();
    await pass(20_000);
    expect(sent).toHaveLength(count);
    goWrong(() => undefined);
    stops.push(page.tables[0]!.start());
    await pass(1000);
    expect([page.errors(), page.states[0]!.results.value.length > 0]).toEqual([{}, true]);
  });
});

describe("another question for a chart", () => {
  /** Its own request: the groups inside of the countries have a second field. */
  const isChannel = ({ what }: Asked) => /by channel(,currency)?$/u.test(what);

  it.each([
    ["has no answer, for good", "lost"],
    ["gets a 502, for good", 502],
    ["gets a 500", 500],
    ["gets a 429", 429],
  ] as [string, Fault][])(
    "%s: an error of this chart alone, and nothing else loads",
    async (_, fault) => {
      for (const hasStore of [false, true]) {
        const page = await openPage("two tables", hasStore);
        const { branch } = page;
        // On a busy computer the first page is not there yet, and has no choices.
        for (let i = 0; i < 50 && branch!.points.value.length === 0; i++) await pass(100);
        const before = branch!.points.value.map(({ label }) => label);
        goWrong((asked) => (isChannel(asked) ? fault : undefined));
        branch!.setBy("channel");
        await pass(60_000);
        expect([branch!.title.value, branch!.points.value]).toEqual(["Revenue by channel", []]);
        expect(Object.keys(page.errors())).toEqual(["branch"]);
        expect([losses, isCut(), page.notes()]).toEqual([0, false, []]);
        // Itself, at a 429 three times more, and the question whether the server is there.
        const others = sent.filter((asked) => !isChannel(asked)).map(({ what }) => what);
        expect(others.filter((what) => !what.endsWith("meta"))).toEqual([]);
        expect(sent.length).toBeLessThan(8);

        sent = [];
        branch!.setBy("branch");
        await pass(1000);
        expect(page.errors()).toEqual({});
        expect(branch!.points.value.map(({ label }) => label)).toEqual(before);
        expect(sent.length).toBeLessThanOrEqual(2);

        goWrong(() => undefined);
        branch!.setBy("channel");
        await pass(1000);
        expect([page.errors(), branch!.points.value.length > 1]).toEqual([{}, true]);
      }
    },
  );

  it("the user goes to and fro: each time it is asked, and no more", async () => {
    const page = await openPage("two tables", false);
    goWrong((asked) => (isChannel(asked) ? "lost" : undefined));
    for (let i = 0; i < 20; i++) {
      page.branch!.setBy(i % 2 === 0 ? "channel" : "branch");
      await pass(1000);
    }
    expect([losses, page.errors()]).toEqual([0, {}]);
    expect(sent.length).toBeLessThan(50);
  });
});

/** Every failure is followed by a sign of the server. */
const everySecond = () => goWrong(({ nth }) => (nth % 2 === 0 ? "lost" : undefined));

describe("requests that follow each other", () => {
  it("a window table that is scrolled each second asks for each place, and little more", async () => {
    const page = await openPage("rows", false);
    const [state] = page.states;
    state!.navMode.value = "window";
    state!.viewportRowCount.value = 10;
    state!.query();
    await pass(1000);
    everySecond();
    for (let i = 0; i < 20; i++) {
      state!.topIndex.value = (i * 17) % 110;
      void state!.loadRange(state!.topIndex.value, 10);
      await pass(1000);
    }
    expect(sent.length).toBeLessThan(40);
  });

  it("all groups are opened, one request after the other", async () => {
    const page = await openPage("totals", false);
    everySecond();
    void page.groups!.openAll();
    await pass(60_000);
    expect(sent.length).toBeLessThan(MOST);
  });

  it("an export ends with a reason, and does not start again", async () => {
    const page = await openPage("rows", false);
    everySecond();
    let failure: unknown;
    createTableExport(page.states[0]!)
      .exportRows()
      .catch((error: unknown) => (failure = error));
    await pass(60_000);
    expect(failure).toMatchObject({ name: "TransportError" });
    expect(sent.length).toBeLessThan(10);
  });
});
