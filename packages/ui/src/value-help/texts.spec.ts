import type { Client } from "@atscript/db-client";
import { serializeAnnotatedType } from "@atscript/typescript/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetDefaultClientFactory, setDefaultClientFactory } from "../client-factory";
import { resetMetaCache, setMetaCacheMaxEntries } from "../shared/meta-cache";
import { valueHelpKey } from "./extract-ref";
import { knownValueHelpCodes } from "./known-codes";
import { resolveValueHelp } from "./resolve";
import { valueHelpSource } from "./source";
import {
  loadValueHelpTexts,
  onValueHelpTexts,
  readValueHelpTexts,
  retryValueHelpTexts,
  valueHelpText,
} from "./texts";
import type { ValueHelpInfo } from "./types";
import { invalidateValueHelpCache, setValueHelpCacheTtl } from "./value-help-client";

type Row = Record<string, unknown>;

const ROWS: Record<string, Row[]> = {
  "/authors": [
    { id: 1, name: "Ann", bio: "x" },
    { id: 2, name: "Bob", bio: "y" },
    { id: 3, name: "", bio: "z" },
  ],
  "/regions": [
    { code: "N", name: "North", short: "No" },
    { code: "S", name: "South", short: "So" },
  ],
  "/categories": [{ id: 1, title: "Books" }],
  "/attribute-values": [{ attribute: "color", value: "red", label: "Red" }],
  "/attribute-options": [
    { id: 1, attribute: "color", value: "M", label: "Magenta" },
    { id: 2, attribute: "size", value: "M", label: "Medium" },
    { id: 3, attribute: "size", value: "L", label: "Large" },
  ],
};

const FIELDS: Record<string, Record<string, object>> = {
  "/authors": { id: {}, name: {}, bio: {}, email: {}, country: {} },
  "/regions": { code: {}, name: {}, short: {} },
  "/categories": { id: {}, title: {}, description: {} },
  "/attribute-values": { attribute: {}, value: {}, label: {} },
  "/attribute-options": { id: {}, attribute: {}, value: {}, label: {} },
};

/** Whether `row` matches a filter of field values, `$in` lists and `$and`. */
function matches(row: Row, filter: Row | undefined): boolean {
  return Object.entries(filter ?? {}).every(([key, cond]) => {
    if (key === "$and") return (cond as Row[]).every((f) => matches(row, f));
    const list = (cond as { $in?: unknown[] } | null)?.$in;
    return list ? list.includes(row[key]) : row[key] === cond;
  });
}

let queries: { url: string; locale?: string; request: { filter: Row; controls: Row } }[];
let failing: Set<string>;
let fieldOverrides: Record<string, Record<string, object>>;
/** `/meta` reads per URL; a URL in `metaFailing` answers 403. */
let metaCalls: Record<string, number>;
let metaFailing: Set<string>;
/** While set, a query waits for it (a request in flight). */
let gate: Promise<unknown> | undefined;

async function install() {
  const fixtures = await import("../__tests__/fixtures/value-help-target.as");
  const types: Record<string, unknown> = {
    "/authors": fixtures.Author,
    "/regions": fixtures.Region,
    "/categories": fixtures.Category,
    "/attribute-values": fixtures.AttributeValue,
    "/attribute-options": fixtures.AttributeOption,
  };
  setDefaultClientFactory(
    (url: string, options?: { locale?: string }) =>
      ({
        meta: async () => {
          metaCalls[url] = (metaCalls[url] ?? 0) + 1;
          if (metaFailing.has(url)) throw new Error("403");
          return {
            searchable: false,
            vectorSearchable: false,
            searchIndexes: [],
            primaryKeys: [],
            preferredId: [],
            crud: { query: [], pages: [], one: [] },
            actions: [],
            relations: [],
            fields: { ...FIELDS[url], ...fieldOverrides[url] },
            type: serializeAnnotatedType(types[url] as never),
          };
        },
        invalidateMeta: () => {},
        // the rows as they are when asked, answered once `gate` opens
        pages: async () => {
          const data = structuredClone(ROWS[url]);
          await gate;
          return { data, count: data.length, page: 1, itemsPerPage: 10, pages: 1 };
        },
        query: async (request: { filter: Row; controls: Row }) => {
          queries.push({ url, ...(options?.locale && { locale: options.locale }), request });
          const rows = ROWS[url].filter((row) => matches(row, request.filter));
          const answer = structuredClone(rows);
          await gate;
          if (failing.has(url)) throw new Error("403");
          return answer;
        },
      }) as unknown as Client,
  );
}

/** Lets the binding resolve, the tick's batch go out and its answer land. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const authors: ValueHelpInfo = { url: "/authors", targetField: "id" };
const regions: ValueHelpInfo = { url: "/regions", targetField: "code" };

beforeEach(async () => {
  // The meta cache (and so the texts) live only in the browser — these tests run in node.
  vi.stubGlobal("window", {});
  queries = [];
  failing = new Set();
  fieldOverrides = {};
  metaCalls = {};
  metaFailing = new Set();
  gate = undefined;
  await install();
});

afterEach(() => {
  resetMetaCache();
  resetDefaultClientFactory();
  vi.unstubAllGlobals();
});

describe("resolveValueHelp: the label of a binding", () => {
  it("is the dictionary's @ui.dict.label with its arrangement, textKey by default", async () => {
    expect((await resolveValueHelp("/authors")).label).toEqual({
      field: "name",
      arrangement: "textKey",
    });
    expect((await resolveValueHelp("/regions")).label).toEqual({
      field: "name",
      arrangement: "keyText",
    });
  });

  it("is not guessed: an undeclared dictionary has none, its picker keeps the first string field", async () => {
    const resolved = await resolveValueHelp("/categories");
    expect(resolved.label).toBeUndefined();
    expect(resolved.labelField).toBe("title");
  });

  it("@ui.valueHelp.label re-points it, for the picker too, keeping the dictionary's arrangement", async () => {
    const own = await resolveValueHelp("/regions", { info: { label: { field: "short" } } });
    expect(own.label).toEqual({ field: "short", arrangement: "keyText" });
    expect(own.labelField).toBe("short");
    const text = await resolveValueHelp("/regions", {
      info: { label: { field: "short", arrangement: "text" } },
    });
    expect(text.label).toEqual({ field: "short", arrangement: "text" });
    // the dictionary's own resolution is untouched
    expect((await resolveValueHelp("/regions")).labelField).toBe("name");
    // on an undeclared dictionary too
    expect(
      (await resolveValueHelp("/categories", { info: { label: { field: "description" } } })).label,
    ).toEqual({ field: "description", arrangement: "textKey" });
  });

  it("a label field the caller cannot read is no label", async () => {
    fieldOverrides["/regions"] = { name: { writeOnly: true }, short: { writeOnly: true } };
    const resolved = await resolveValueHelp("/regions");
    expect(resolved.label).toBeUndefined();
    const own = await resolveValueHelp("/regions", { info: { label: { field: "short" } } });
    expect(own.label).toBeUndefined();
  });

  // WHY: owner decision 2026-12-02 — an override the caller cannot read counts as absent.
  it("an unreadable @ui.valueHelp.label is absent: the dictionary's @ui.dict.label applies", async () => {
    // write-only for the caller
    fieldOverrides["/regions"] = { short: { writeOnly: true } };
    const hidden = await resolveValueHelp("/regions", {
      info: { label: { field: "short", arrangement: "text" } },
    });
    expect(hidden.label).toEqual({ field: "name", arrangement: "keyText" });
    // not in the served type (hidden by the server)
    const gone = await resolveValueHelp("/authors", { info: { label: { field: "nickname" } } });
    expect(gone.label).toEqual({ field: "name", arrangement: "textKey" });
    // not listed in `/meta` fields: the same rule as a table's columns
    delete fieldOverrides["/regions"];
    resetMetaCache();
    const { short: _short, ...listed } = FIELDS["/regions"];
    FIELDS["/regions"] = listed;
    try {
      const unlisted = await resolveValueHelp("/regions", { info: { label: { field: "short" } } });
      expect(unlisted.label).toEqual({ field: "name", arrangement: "keyText" });
    } finally {
      FIELDS["/regions"] = { ...listed, short: {} };
    }
  });

  it("resolves once per binding label", () => {
    const info = { label: { field: "short" } };
    expect(resolveValueHelp("/regions", { info })).toBe(resolveValueHelp("/regions", { info }));
    expect(resolveValueHelp("/regions")).toBe(resolveValueHelp("/regions"));
  });
});

describe("valueHelpText", () => {
  it("reads codes first, then their texts — one batched request per dictionary per tick", async () => {
    const heard = vi.fn();
    const off = onValueHelpTexts(heard);
    expect(valueHelpText(authors, 1)).toBeUndefined();
    await settle(); // the binding's label resolved
    expect(heard).toHaveBeenCalledWith(valueHelpKey(authors)); // only its views read again
    // several consumers in one tick
    expect(valueHelpText(authors, 1)).toBeUndefined();
    expect(valueHelpText(authors, 2)).toBeUndefined();
    expect(valueHelpText(authors, 1)).toBeUndefined();
    expect(valueHelpText(regions, "N")).toBeUndefined();
    await settle();
    expect(queries).toEqual([
      {
        url: "/authors",
        request: {
          filter: { id: { $in: [1, 2] } },
          controls: { $select: ["id", "name"], $limit: 4 },
        },
      },
    ]);
    await settle();
    expect(valueHelpText(authors, 1)).toEqual({ text: "Ann", arrangement: "textKey" });
    expect(valueHelpText(authors, 2)).toEqual({ text: "Bob", arrangement: "textKey" });
    expect(valueHelpText(regions, "N")).toBeUndefined();
    await settle();
    await settle();
    expect(valueHelpText(regions, "N")).toEqual({ text: "North", arrangement: "keyText" });
    // cached: no request again
    const asked = queries.length;
    valueHelpText(authors, 1);
    await settle();
    expect(queries).toHaveLength(asked);
    off();
  });

  it("a code no row holds, an empty text or a failed lookup show the code — asked once", async () => {
    valueHelpText(authors, 3);
    await settle();
    valueHelpText(authors, 3);
    valueHelpText(authors, 99);
    await settle();
    await settle();
    expect(valueHelpText(authors, 3)).toBeUndefined();
    expect(valueHelpText(authors, 99)).toBeUndefined();
    failing.add("/regions");
    valueHelpText(regions, "N");
    await settle();
    valueHelpText(regions, "N");
    await settle();
    await settle();
    expect(valueHelpText(regions, "N")).toBeUndefined();
    await settle();
    expect(queries.map((q) => q.url)).toEqual(["/authors", "/regions"]);
  });

  it("asks nothing without a declared label, for a composite-keyed dictionary or an empty code", async () => {
    const categories: ValueHelpInfo = { url: "/categories", targetField: "id" };
    const attrs: ValueHelpInfo = { url: "/attribute-values", targetField: "value" };
    for (let i = 0; i < 3; i++) {
      expect(valueHelpText(categories, 1)).toBeUndefined();
      expect(valueHelpText(attrs, "red")).toBeUndefined();
      expect(valueHelpText(authors, "")).toBeUndefined();
      expect(valueHelpText(authors, null)).toBeUndefined();
      await settle();
    }
    expect(queries).toEqual([]);
  });

  it("the binding's @ui.valueHelp.label reads its own field", async () => {
    const short: ValueHelpInfo = { ...regions, label: { field: "short", arrangement: "text" } };
    valueHelpText(short, "S");
    await settle();
    valueHelpText(short, "S");
    await settle();
    await settle();
    expect(queries[0].request.controls).toEqual({ $select: ["code", "short"], $limit: 2 });
    expect(valueHelpText(short, "S")).toEqual({ text: "So", arrangement: "text" });
  });

  it("picker searches fill the cache", async () => {
    await valueHelpSource(authors).search({});
    await loadValueHelpTexts(authors, [1, 2]);
    // the search alone: no lookup
    expect(queries).toHaveLength(1);
    expect(queries[0].request.controls).toMatchObject({ $select: ["id", "name", "bio"] });
    expect(valueHelpText(authors, 2)).toEqual({ text: "Bob", arrangement: "textKey" });
  });

  // WHY: 0.1.207 sent no `$limit`, so the service's default page size applied — a service
  // capping `$top` lower refused every lookup. Each request is bounded by its own codes.
  it("loadValueHelpTexts awaits the texts of many codes, 50 per request, each bounded by $limit", async () => {
    const many = Array.from({ length: 120 }, (_, i) => i + 1);
    await loadValueHelpTexts(authors, many);
    expect(queries.map((q) => (q.request.filter.id as { $in: unknown[] }).$in.length)).toEqual([
      50, 50, 20,
    ]);
    expect(queries.map((q) => q.request.controls.$limit)).toEqual([100, 100, 40]);
    expect(valueHelpText(authors, 1)?.text).toBe("Ann");
    // already known: resolves without a request
    await loadValueHelpTexts(authors, [1, 2]);
    expect(queries).toHaveLength(3);
  });

  it("a code that two loads at the same time need is asked for once", async () => {
    await Promise.all([
      loadValueHelpTexts(authors, [1, 2, 3]),
      loadValueHelpTexts(authors, [2, 3, 4]),
      Promise.resolve().then(() => loadValueHelpTexts(authors, [1, 4, 5])),
    ]);
    const asked = queries.flatMap((q) => (q.request.filter.id as { $in: number[] }).$in);
    expect(asked.toSorted((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
    expect(valueHelpText(authors, 2)?.text).toBe("Bob");
  });

  // WHY: every table action or delete dropped every text — labelled cells and fields
  // flashed to bare codes for a round trip.
  it("invalidateValueHelpCache keeps the texts on screen and reads them again once", async () => {
    await loadValueHelpTexts(authors, [1]);
    const metaReads = metaCalls["/authors"];
    const heard = vi.fn();
    const off = onValueHelpTexts(heard);
    ROWS["/authors"][0].name = "Annie";
    try {
      invalidateValueHelpCache();
      heard.mockClear();
      // stale, not gone: the old text, and its code queued for one read
      expect(valueHelpText(authors, 1)?.text).toBe("Ann");
      expect(valueHelpText(authors, 1)?.text).toBe("Ann");
      await settle();
      expect(queries).toHaveLength(2);
      expect(heard).toHaveBeenCalledWith(valueHelpKey(authors));
      expect(valueHelpText(authors, 1)?.text).toBe("Annie");
      // the binding's label is metadata: not resolved again
      expect(metaCalls["/authors"]).toBe(metaReads);
    } finally {
      ROWS["/authors"][0].name = "Ann";
      off();
    }
  });

  // WHY: a stale text the re-read no longer found stayed on screen — its views were told to
  // read again only when a text landed, not when one went.
  it("a stale text the re-read no longer finds goes: its views read again, the code shows alone", async () => {
    await loadValueHelpTexts(authors, [1]);
    const heard = vi.fn();
    const off = onValueHelpTexts(heard);
    const ann = ROWS["/authors"].shift()!;
    try {
      invalidateValueHelpCache();
      heard.mockClear();
      expect(valueHelpText(authors, 1)?.text).toBe("Ann");
      await settle();
      expect(queries).toHaveLength(2);
      expect(heard).toHaveBeenCalledWith(valueHelpKey(authors));
      expect(valueHelpText(authors, 1)).toBeUndefined();
    } finally {
      ROWS["/authors"].unshift(ann);
      off();
    }
  });

  // WHY: a second data drop while the first one's re-read was in flight left a view on the
  // code alone for good — neither landing told it to read again.
  it("two data drops while a re-read is in flight: the view ends showing the text", async () => {
    await loadValueHelpTexts(authors, [1]);
    // a view: reads again on every notice, keeps what it shows
    let shown: string | undefined;
    const read = () => (shown = valueHelpText(authors, 1)?.text);
    read();
    const off = onValueHelpTexts(read);
    let open!: () => void;
    gate = new Promise<void>((resolve) => (open = resolve));
    try {
      invalidateValueHelpCache(); // the view shows the stale text, its re-read goes out
      expect(shown).toBe("Ann");
      await settle();
      invalidateValueHelpCache(); // the stale slot is the re-read in flight: the code alone
      await settle();
      expect(queries).toHaveLength(3);
      gate = undefined;
      open();
      await settle();
      await settle();
      expect(shown).toBe("Ann");
    } finally {
      open();
      off();
    }
  });

  // WHY: the per-client branch dropped the failed labels of every URL — it only acted as a
  // boolean. A client's data drop turns only its texts stale.
  it("invalidateValueHelpCache(client) re-reads only that client's texts", async () => {
    await loadValueHelpTexts(authors, [1]);
    await loadValueHelpTexts(regions, ["N"]);
    ROWS["/authors"][0].name = "Annie";
    ROWS["/regions"][0].name = "Nord";
    try {
      invalidateValueHelpCache(valueHelpSource(authors).entry.client);
      expect(valueHelpText(authors, 1)?.text).toBe("Ann");
      expect(valueHelpText(regions, "N")?.text).toBe("North");
      await settle();
      expect(queries.map((q) => q.url)).toEqual(["/authors", "/regions", "/authors"]);
      expect(valueHelpText(authors, 1)?.text).toBe("Annie");
      expect(valueHelpText(regions, "N")?.text).toBe("North");
    } finally {
      ROWS["/authors"][0].name = "Ann";
      ROWS["/regions"][0].name = "North";
    }
  });

  it("picker table pages fill the cache (the dialog's and the dropdown's inner table)", async () => {
    await valueHelpSource(authors).pages({}, 1, 10);
    await settle();
    await loadValueHelpTexts(authors, [1, 2]);
    expect(queries).toEqual([]);
    expect(valueHelpText(authors, 1)).toEqual({ text: "Ann", arrangement: "textKey" });
  });

  it("asks nothing on a server render", () => {
    vi.unstubAllGlobals();
    expect(valueHelpText(authors, 1)).toBeUndefined();
    expect(queries).toEqual([]);
  });
});

describe("the texts cache", () => {
  // WHY: a dictionary whose `/meta` fails (403 / 404 / network) was asked again on every
  // render — a failed entry leaves the meta cache, and the verdict went with it.
  it("a dictionary whose /meta fails is asked once, until the cache is dropped", async () => {
    metaFailing.add("/regions");
    for (let i = 0; i < 5; i++) {
      expect(valueHelpText(regions, "N")).toBeUndefined();
      await loadValueHelpTexts(regions, ["S"]);
      await settle();
    }
    expect(metaCalls["/regions"]).toBe(1);
    expect(queries).toEqual([]);
    invalidateValueHelpCache();
    metaFailing.clear();
    valueHelpText(regions, "N");
    await settle();
    expect(metaCalls["/regions"]).toBe(2);
    await loadValueHelpTexts(regions, ["N"]);
    expect(valueHelpText(regions, "N")?.text).toBe("North");
  });

  // WHY: a search started before an invalidate answered after it and wrote the old texts
  // into the fresh cache, where they stayed and were never read again.
  it("rows read before a data drop are stale: shown, and read again by key", async () => {
    setValueHelpCacheTtl(-1);
    try {
      let open!: () => void;
      gate = new Promise<void>((resolve) => (open = resolve));
      const source = valueHelpSource(authors);
      await source.resolve();
      valueHelpText(authors, 2); // the binding's label resolves
      await settle();
      queries.length = 0;
      // read before the drop: Ann
      const search = source.search({});
      const page = source.pages({}, 1, 10);
      invalidateValueHelpCache();
      ROWS["/authors"][0].name = "Annie";
      expect(valueHelpText(authors, 1)).toBeUndefined();
      gate = undefined;
      open();
      await search;
      await page;
      await settle();
      await settle();
      // the code was asked by key once; the rows read before the drop did not answer it
      expect(queries.filter((q) => q.request.filter?.id)).toHaveLength(1);
      expect(valueHelpText(authors, 1)?.text).toBe("Annie");
    } finally {
      setValueHelpCacheTtl(5000);
      ROWS["/authors"][0].name = "Ann";
    }
  });

  // WHY: a failed lookup (one network blip) nulled every code of its chunk for the session.
  it("a failed lookup is no verdict: asked again after a while, not on every read", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    try {
      failing.add("/authors");
      await loadValueHelpTexts(authors, [1, 2]);
      expect(valueHelpText(authors, 1)).toBeUndefined();
      await vi.advanceTimersByTimeAsync(0);
      await loadValueHelpTexts(authors, [1]);
      expect(queries).toHaveLength(1);
      failing.clear();
      vi.advanceTimersByTime(30_000);
      await loadValueHelpTexts(authors, [1, 2]);
      expect(queries).toHaveLength(2);
      expect(valueHelpText(authors, 2)?.text).toBe("Bob");
    } finally {
      vi.useRealTimers();
    }
  });

  // WHY: after a time without a network the rows were back at once, their names 30 s later, and those
  // of a dictionary whose /meta had failed never.
  it("once the server answers again, what failed is asked for at once, and nothing else", async () => {
    failing.add("/authors");
    metaFailing.add("/regions");
    await loadValueHelpTexts(authors, [1]);
    await loadValueHelpTexts(regions, ["N"]);
    failing.clear();
    metaFailing.clear();
    const heard = vi.fn();
    const off = onValueHelpTexts(heard);
    retryValueHelpTexts();
    expect(heard).toHaveBeenCalledTimes(1);
    await Promise.all([loadValueHelpTexts(authors, [1]), loadValueHelpTexts(regions, ["N"])]);
    expect(valueHelpText(authors, 1)?.text).toBe("Ann");
    expect(valueHelpText(regions, "N")?.text).toBe("North");
    heard.mockClear();
    retryValueHelpTexts();
    off();
    expect(heard).not.toHaveBeenCalled();
  });

  it("readValueHelpTexts tells of a failed read, and asks again at once for what is missing", async () => {
    await loadValueHelpTexts(authors, [1]);
    failing.add("/authors");
    await expect(readValueHelpTexts(authors, [1, 2])).rejects.toThrow("403");
    // A cell asks for nothing meanwhile; one that has all its texts does not fail.
    expect(valueHelpText(authors, 2)).toBeUndefined();
    await readValueHelpTexts(authors, [1]);
    expect(queries).toHaveLength(2);

    failing.clear();
    const heard = vi.fn();
    const off = onValueHelpTexts(heard);
    await readValueHelpTexts(authors, [1, 2]);
    off();
    expect(queries.map(({ request }) => request.filter)).toEqual([
      { id: { $in: [1] } },
      { id: { $in: [2] } },
      { id: { $in: [2] } },
    ]);
    expect(valueHelpText(authors, 2)?.text).toBe("Bob");
    expect(heard).toHaveBeenCalledTimes(1);
    // The cells need not wait any more either.
    await loadValueHelpTexts(authors, [3]);
    expect(queries).toHaveLength(4);
  });

  it("readValueHelpTexts reads a /meta again that has failed", async () => {
    metaFailing.add("/authors");
    await loadValueHelpTexts(authors, [1]);
    await expect(readValueHelpTexts(authors, [1])).rejects.toThrow("403");
    metaFailing.clear();
    await readValueHelpTexts(authors, [1]);
    expect(valueHelpText(authors, 1)?.text).toBe("Ann");
  });

  it("a client that throws instead of rejecting does not hang loadValueHelpTexts", async () => {
    setDefaultClientFactory(
      () =>
        ({
          meta: async () => ({
            fields: { id: {}, name: {} },
            primaryKeys: ["id"],
            type: serializeAnnotatedType(
              (await import("../__tests__/fixtures/value-help-target.as")).Author as never,
            ),
          }),
          invalidateMeta: () => {},
          query: () => {
            throw new Error("offline");
          },
        }) as unknown as Client,
    );
    await expect(loadValueHelpTexts(authors, [1])).resolves.toBeUndefined();
    expect(valueHelpText(authors, 1)).toBeUndefined();
  });

  it("dropping the cache tells mounted views to read again", () => {
    const heard = vi.fn();
    const off = onValueHelpTexts(heard);
    invalidateValueHelpCache();
    resetMetaCache();
    expect(heard.mock.calls).toEqual([[undefined], [undefined]]); // every view reads again
    off();
  });

  it("keeps the 10000 most recently read texts per dictionary", async () => {
    await loadValueHelpTexts(authors, [1, 2]);
    expect(valueHelpText(authors, 1)?.text).toBe("Ann"); // read last: kept
    const many = Array.from({ length: 9_999 }, (_, i) => i + 10);
    await loadValueHelpTexts(authors, many);
    const asked = queries.length;
    // 1 was read more recently than 2: 2 went
    await loadValueHelpTexts(authors, [1]);
    expect(queries).toHaveLength(asked);
    await loadValueHelpTexts(authors, [2]);
    expect(queries).toHaveLength(asked + 1);
    expect(valueHelpText(authors, 2)?.text).toBe("Bob");
  });

  it("a known text that is asked for again is not the first to go", async () => {
    await loadValueHelpTexts(authors, [1, 2]);
    const many = Array.from({ length: 9_999 }, (_, i) => i + 10);
    // As the pages of an export: 1 is needed while many others come in.
    await Promise.all([loadValueHelpTexts(authors, [1]), loadValueHelpTexts(authors, many)]);
    expect(valueHelpText(authors, 1, { peek: true })?.text).toBe("Ann");
    expect(valueHelpText(authors, 2, { peek: true })).toBeUndefined();
  });
});

describe("a binding's scope", () => {
  const options = { url: "/attribute-options", targetField: "value" };
  const sizes: ValueHelpInfo = { ...options, filter: { attribute: "size" } };
  const colors: ValueHelpInfo = { ...options, filter: { attribute: "color" } };

  // WHY: texts were kept by key and label field only, and the lookup ignored the binding's
  // filter — "M" bound to the sizes showed the color "Magenta (M)".
  it("keys the texts by the binding's filter and ANDs it into the lookup", async () => {
    await loadValueHelpTexts(sizes, ["M", "L"]);
    await loadValueHelpTexts(colors, ["M"]);
    expect(valueHelpText(sizes, "M")?.text).toBe("Medium");
    expect(valueHelpText(sizes, "L")?.text).toBe("Large");
    expect(valueHelpText(colors, "M")?.text).toBe("Magenta");
    expect(queries.map((q) => q.request.filter)).toEqual([
      { $and: [{ attribute: "size" }, { value: { $in: ["M", "L"] } }] },
      { $and: [{ attribute: "color" }, { value: { $in: ["M"] } }] },
    ]);
  });

  // WHY: the lookup built its own `$and` of the scope and the codes; it ANDs with
  // `mergeFilters`, the one AND of every filter the UI sends — a scope on the key itself stays
  // a clause of its own next to the codes.
  it("ANDs a scope on the key itself with the codes through mergeFilters", async () => {
    const scoped: ValueHelpInfo = { ...options, filter: { value: { $in: ["M", "L"] } } };
    await loadValueHelpTexts(scoped, ["M"]);
    expect(queries.map((q) => q.request.filter)).toEqual([
      { $and: [{ value: { $in: ["M", "L"] } }, { value: { $in: ["M"] } }] },
    ]);
  });

  // WHY: first-row-wins showed one of several texts a code has.
  it("a code several rows hold with different texts shows alone", async () => {
    await loadValueHelpTexts(options, ["M", "L"]);
    expect(valueHelpText(options, "M")).toBeUndefined();
    expect(valueHelpText(options, "L")?.text).toBe("Large");
    await settle();
    expect(queries).toHaveLength(1); // a verdict: not asked again
  });

  it("a filter on host values reads by the dictionary's primary key only", async () => {
    const hosted: ValueHelpInfo = {
      ...options,
      hostFilter: [{ target: "attribute", local: "attribute" }],
    };
    const byId: ValueHelpInfo = { ...hosted, targetField: "id" };
    await loadValueHelpTexts(hosted, ["M"]);
    expect(valueHelpText(hosted, "M")).toBeUndefined();
    await settle();
    expect(queries).toEqual([]);
    await loadValueHelpTexts(byId, [2]);
    expect(valueHelpText(byId, 2)?.text).toBe("Medium");
  });

  it("picker rows feed only the binding they were read for", async () => {
    await valueHelpSource(colors).search({ filter: colors.filter });
    expect(queries).toHaveLength(1);
    await loadValueHelpTexts(colors, ["M"]);
    expect(queries).toHaveLength(1); // fed
    expect(valueHelpText(colors, "M")?.text).toBe("Magenta");
    await loadValueHelpTexts(sizes, ["M"]);
    expect(queries).toHaveLength(2); // its own scope: read by key
    expect(valueHelpText(sizes, "M")?.text).toBe("Medium");
  });
});

describe("reads that ask nothing or ask again", () => {
  // WHY: a draft filter chip re-worded on every keystroke sent one lookup per keystroke.
  // WHY: a table loads the texts of every page that lands; a column whose rows hold no code
  // (a `@ui.valueLabel` sibling wins, every value empty) must not read the dictionary at all.
  it("loading the texts of no code reads nothing, not even the /meta", async () => {
    await loadValueHelpTexts(authors, [null, undefined, ""]);
    await settle();
    expect(metaCalls["/authors"]).toBeUndefined();
    expect(queries).toEqual([]);
  });

  it("a peek reads only known texts: it never asks, picker rows answer it", async () => {
    for (const code of [1, 2, 3])
      expect(valueHelpText(authors, code, { peek: true })).toBeUndefined();
    await settle();
    await settle();
    expect(queries).toEqual([]);
    await valueHelpSource(authors).search({});
    expect(valueHelpText(authors, 2, { peek: true })?.text).toBe("Bob");
    expect(queries).toHaveLength(1); // the search
  });

  // WHY: a dictionary entry made again (LRU eviction, a locale switch) whose `/meta` failed
  // was evicted again; each read built a new client and store, its lookup landed, the view
  // re-rendered and read again — without end.
  it("a failing dictionary entry made again is asked once, not on every read", async () => {
    await loadValueHelpTexts(regions, ["N"]);
    expect(valueHelpText(regions, "N")?.text).toBe("North");
    setMetaCacheMaxEntries(1);
    try {
      await resolveValueHelp("/authors"); // evicts the dictionary's entry
      metaFailing.add("/regions");
      const meta = metaCalls["/regions"];
      const asked = queries.length;
      for (let i = 0; i < 5; i++) {
        valueHelpText(regions, "N");
        await settle();
      }
      await loadValueHelpTexts(regions, ["N"]);
      expect(metaCalls["/regions"]).toBe(meta + 1);
      expect(queries.length - asked).toBeLessThanOrEqual(1);
      expect(valueHelpText(regions, "N")).toBeUndefined();
    } finally {
      setMetaCacheMaxEntries();
    }
  });

  // WHY: the retry after a failed lookup came only with the next read: a table that does not
  // render again kept showing codes.
  it("a failed lookup tells its views to read again once it may ask again", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const heard = vi.fn();
    const off = onValueHelpTexts(heard);
    try {
      failing.add("/authors");
      await loadValueHelpTexts(authors, [1]);
      expect(valueHelpText(authors, 1)).toBeUndefined();
      heard.mockClear();
      failing.clear();
      vi.advanceTimersByTime(30_000);
      expect(heard).toHaveBeenCalledWith(valueHelpKey(authors));
      await loadValueHelpTexts(authors, [1]);
      expect(valueHelpText(authors, 1)?.text).toBe("Ann");
    } finally {
      off();
      vi.useRealTimers();
    }
  });

  it("a UI-locale switch reads the texts again through the new locale's client", async () => {
    let locale = "en";
    const texts = { locale: () => locale, merge: () => {} };
    await loadValueHelpTexts(regions, ["N"], { texts });
    expect(valueHelpText(regions, "N", { texts })?.text).toBe("North");
    locale = "de";
    // another client, its own texts: read again
    expect(valueHelpText(regions, "N", { texts })).toBeUndefined();
    await settle();
    await settle();
    expect(queries.map((q) => q.locale)).toEqual(["en", "de"]);
    expect(valueHelpText(regions, "N", { texts })?.text).toBe("North");
  });
});

describe("the one record of a code", () => {
  const options = { url: "/attribute-options", targetField: "value" };
  const sizes: ValueHelpInfo = { ...options, filter: { attribute: "size" } };

  it("is read by its key, with the fields the user may read, and shared with an equal read", async () => {
    const source = valueHelpSource(authors);
    const both = [source.record(1, ["name", "bio", "secret"]), source.record(1, ["name", "bio"])];
    expect(await Promise.all(both)).toEqual([ROWS["/authors"][0], ROWS["/authors"][0]]);
    await source.record(1, ["name", "bio"]);
    expect(queries).toHaveLength(1);
    expect(queries[0].request).toEqual({
      filter: { id: 1 },
      controls: { $select: ["id", "name", "bio"], $limit: 2 },
    });
    invalidateValueHelpCache();
    await source.record(1, ["name", "bio"]);
    expect(queries).toHaveLength(2);
  });

  it("keeps to the scope of the binding", async () => {
    expect(await valueHelpSource(sizes).record("M", ["label"])).toMatchObject({ label: "Medium" });
    expect(queries[0].request.filter).toEqual({ $and: [{ attribute: "size" }, { value: "M" }] });
  });

  // WHY: a code that is no key names several rows; the first would be a wrong record.
  it("is null for an unknown code and for one of several rows", async () => {
    expect(await valueHelpSource(authors).record(99)).toBeNull();
    expect(await valueHelpSource(options).record("M", ["label"])).toBeNull();
  });

  it("gives the text of the code to the tables", async () => {
    await loadValueHelpTexts(authors, [2]);
    ROWS["/authors"][1].name = "Rob";
    try {
      await valueHelpSource(authors).record(2, ["name"]);
      expect(valueHelpText(authors, 2)?.text).toBe("Rob");
    } finally {
      ROWS["/authors"][1].name = "Bob";
    }
  });

  it("rejects with the error of the server", async () => {
    failing.add("/authors");
    await expect(valueHelpSource(authors).record(1)).rejects.toThrow("403");
  });
});

describe("knownValueHelpCodes", () => {
  it("finds the codes the dictionary has, 50 per request, and knows their texts", async () => {
    const values = [2, 1, ...Array.from({ length: 58 }, (_, i) => 100 + i)];
    expect(await knownValueHelpCodes(authors, values)).toEqual(new Set(["1", "2"]));
    expect(queries.map(({ request }) => request.filter)).toEqual([
      { id: { $in: values.slice(0, 50) } },
      { id: { $in: values.slice(50) } },
    ]);
    queries = [];
    await loadValueHelpTexts(authors, [1, 2]);
    expect(valueHelpText(authors, 1)?.text).toBe("Ann");
    expect(queries).toEqual([]);
  });

  it("keeps to the filter of the binding", async () => {
    const colors: ValueHelpInfo = {
      url: "/attribute-options",
      targetField: "value",
      filter: { attribute: "color" },
    };
    expect(await knownValueHelpCodes(colors, ["M", "L"])).toEqual(new Set(["M"]));
  });

  it("rejects when the dictionary cannot be read", async () => {
    failing.add("/authors");
    await expect(knownValueHelpCodes(authors, [1])).rejects.toThrow("403");
  });
});
