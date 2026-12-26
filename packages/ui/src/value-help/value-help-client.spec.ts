import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  defineAnnotatedType,
  serializeAnnotatedType,
  type TAtscriptAnnotatedType,
} from "@atscript/typescript/utils";
import * as formats from "../__tests__/fixtures/value-help-formats.as";
import { resetMetaCache } from "../shared/meta-cache";
import { escapeRegex } from "../shared/str";
import {
  ValueHelpClient,
  invalidateValueHelpCache,
  setValueHelpCacheTtl,
  valueHelpSelect,
} from "./value-help-client";
import { clientStore } from "./client-store";
import type { ResolvedValueHelp } from "./resolve";
import { valueHelpSource } from "./source";
import type { ValueHelpInfo } from "./types";

function resolved(over: Partial<ResolvedValueHelp> = {}): ResolvedValueHelp {
  return {
    url: "/attribute-values",
    primaryKeys: ["attribute", "value"],
    labelField: "label",
    descrField: undefined,
    attrFields: [],
    filterableFields: ["attribute", "value", "label", "id", "name", "code", "price"],
    sortableFields: [],
    searchable: false,
    targetType: undefined as never,
    ...over,
  };
}

function setup() {
  const query = vi.fn().mockResolvedValue([]);
  return { query, vh: new ValueHelpClient({ query } as never) };
}

describe("ValueHelpClient.search", () => {
  it("sends the static filter alone when there is no search text", async () => {
    const { query, vh } = setup();
    const filter = { attribute: { $eq: "color" } };
    await vh.search(resolved(), { filter: filter as never });
    expect(query).toHaveBeenCalledWith({
      filter,
      controls: { $select: ["attribute", "value", "label"], $limit: 20 },
    });
  });

  it("ANDs the static filter with the non-searchable $or search, matching exactly on the value field", async () => {
    const { query, vh } = setup();
    const filter = { attribute: { $eq: "color" } };
    await vh.search(resolved(), { text: "bl", filter: filter as never, valueField: "value" });
    const arg = query.mock.calls[0][0];
    expect(arg.filter.$and[0]).toEqual(filter);
    const or = arg.filter.$and[1].$or;
    // regex over the select fields except the exact-match key …
    expect(or).toContainEqual({ attribute: { $regex: "/^bl/i" } });
    expect(or).toContainEqual({ label: { $regex: "/^bl/i" } });
    expect(or).not.toContainEqual({ value: { $regex: "/^bl/i" } });
    // … and an exact match on `value`, not on primaryKeys[0] (`attribute`)
    expect(or).toContainEqual({ value: "bl" });
    expect(or).not.toContainEqual({ attribute: "bl" });
  });

  // WHY: the search built its own `$and`, nesting the scope's; it ANDs with `mergeFilters`, the
  // one AND of every filter the UI sends — the scope's clauses and the search in one `$and`.
  it("ANDs the scope's clauses and the search into one $and through mergeFilters", async () => {
    const { query, vh } = setup();
    const filter = {
      $and: [{ value: { $in: ["red", "blue"] } }, { value: { $in: ["blue", "green"] } }],
    };
    await vh.search(resolved(), { text: "bl", filter: filter as never, valueField: "value" });
    const and = query.mock.calls[0][0].filter.$and;
    expect(and.slice(0, 2)).toEqual([
      { value: { $in: ["red", "blue"] } },
      { value: { $in: ["blue", "green"] } },
    ]);
    expect(and[2]).toHaveProperty("$or");
  });

  // WHY: a long key beyond 2^53 searched through Number() would match another row (since 0.1.205).
  it("matches a decimal / long key exactly on the typed text, never a rounded number", async () => {
    const { query, vh } = setup();
    const targetType = defineAnnotatedType("object")
      .prop("id", defineAnnotatedType().designType("long" as never).$type)
      .prop("name", defineAnnotatedType().designType("string").$type).$type;
    await vh.search(resolved({ primaryKeys: ["id"], labelField: "name", targetType }), {
      text: "9007199254740993",
    });
    const or = query.mock.calls[0][0].filter.$or;
    expect(or).toContainEqual({ id: "9007199254740993" });
  });

  // WHY: the server refuses `$regex` on a decimal / long / fractional number and a key value
  // of the wrong kind — with 400 for the whole `$or` (since 0.1.205).
  describe("typed by the target fields' storage kinds", () => {
    const prop = (designType: string) =>
      defineAnnotatedType().designType(designType as never).$type;
    const target = (...props: [string, string][]) => {
      const t = defineAnnotatedType("object");
      for (const [name, designType] of props) t.prop(name, prop(designType));
      return t.$type;
    };

    it("text against a long key: no key condition, text matching on the string fields only", async () => {
      const { query, vh } = setup();
      const targetType = target(["id", "long"], ["name", "string"], ["price", "decimal"]);
      await vh.search(
        resolved({ primaryKeys: ["id"], labelField: "name", descrField: "price", targetType }),
        { text: "Acme" },
      );
      expect(query.mock.calls[0][0].filter).toEqual({ $or: [{ name: { $regex: "/^Acme/i" } }] });
    });

    it("a long id beside a committed unique code: no $regex on the long", async () => {
      const { query, vh } = setup();
      const targetType = target(["id", "long"], ["code", "string"], ["name", "string"]);
      await vh.search(resolved({ primaryKeys: ["id"], labelField: "name", targetType }), {
        text: "AB",
        valueField: "code",
      });
      expect(query.mock.calls[0][0].filter).toEqual({
        $or: [{ name: { $regex: "/^AB/i" } }, { code: { $regex: "/^AB/i" } }],
      });
    });

    it("the key value is typed: integer text for a long, numeric text for a decimal, a number", async () => {
      const { query, vh } = setup();
      const run = async (designType: string, text: string) => {
        query.mockClear();
        await vh.search(
          resolved({
            primaryKeys: ["id"],
            labelField: "id",
            targetType: target(["id", designType]),
          }),
          { text },
        );
        return query.mock.calls[0]?.[0].filter;
      };
      expect(await run("long", "9007199254740993")).toEqual({ $or: [{ id: "9007199254740993" }] });
      expect(await run("decimal", "12.50")).toEqual({ $or: [{ id: "12.50" }] });
      expect(await run("number", "7")).toEqual({ $or: [{ id: 7 }] });
    });

    // WHY: `00` did not find the key `0042`, and `a-7` not `A-7`.
    it("a key that is a text is matched by its beginning, exactly where the server takes no $regex", async () => {
      const { query, vh } = setup();
      const dictionary = {
        primaryKeys: ["id"],
        labelField: "id",
        targetType: target(["id", "string"]),
      };
      await vh.search(resolved(dictionary), { text: "a-7" });
      await vh.search(resolved({ ...dictionary, filterOps: { id: ["$eq"] } }), { text: "a-7" });
      expect(query.mock.calls.map(([q]) => q.filter.$or)).toEqual([
        [{ id: { $regex: "/^a-7/i" } }],
        [{ id: "a-7" }],
      ]);
    });

    // WHY: `Ac` was compared with a GUID key; the server refused the whole search (400), and the
    // matches by label with it.
    describe("a key with a format, where the server takes no $regex for it", () => {
      const UUID = "5a1ad000-0000-4000-8000-000000000001";
      const byName = (text: string) => ({ name: { $regex: `/^${text}/i` } });

      async function searched(targetType: TAtscriptAnnotatedType, text: string, ops?: string[]) {
        const { query, vh } = setup();
        const dictionary = { primaryKeys: ["id"], labelField: "name", targetType };
        await vh.search(resolved({ ...dictionary, ...(ops && { filterOps: { id: ops } }) }), {
          text,
        });
        return query.mock.calls[0][0].filter.$or;
      }

      it.each([
        ["UuidKeyed", UUID, ["Ac", UUID.slice(0, 8), `${UUID}0`]],
        ["UuidKeyed", UUID.toUpperCase(), []],
        ["NullableUuidKeyed", UUID, ["Ac"]],
        ["DateKeyed", "2026-02-28", ["2026", "2026-02-30", "02/28/2026", "28 February 2026"]],
        ["DayKeyed", "2026-02-28", ["2026", "2026-02-30", "02/28/2026", "28 February 2026"]],
        ["DayKeyed", "2028-02-29", ["2027-02-29", "28-02-29"]],
        ["IsoDateKeyed", "1970-01-01T00:00:00Z", ["2026-02-28", "2026-02-30T00:00:00Z"]],
        ["IsoDateKeyed", "2026-02-28T10:00:00.5+02:00", ["2026-02-28T25:00:00Z"]],
        ["Ipv4Keyed", "10.0.0.1", ["10.0", "Ac"]],
        ["IpKeyed", "fe80::1", ["Ac"]],
      ] as const)("%s: `%s` whole, else by the label alone", async (name, whole, others) => {
        const type = formats[name];
        expect(await searched(type, whole, ["$eq"])).toContainEqual({ id: whole });
        expect(await searched(type, ` ${whole} `, ["$eq"])).toContainEqual({ id: whole });
        for (const text of others) {
          expect(await searched(type, text, ["$eq"])).toEqual([byName(escapeRegex(text))]);
        }
      });

      it.each(["UuidKeyed", "DateKeyed", "DayKeyed"] as const)(
        "%s: by its beginning where the server takes $regex, as any text",
        async (name) => {
          expect(await searched(formats[name], "20")).toEqual([
            byName("20"),
            { id: { $regex: "/^20/i" } },
          ]);
        },
      );

      it.each(["PatternKeyed", "EmailKeyed"] as const)(
        "%s: a text for the database, compared as typed",
        async (name) => {
          expect(await searched(formats[name], "Ac", ["$eq"])).toEqual([
            byName("Ac"),
            { id: "Ac" },
          ]);
        },
      );

      // MongoDB keeps it as an ObjectId, which no pattern matches; its `/meta` does not say so.
      it("an ObjectId: whole, never by its beginning", async () => {
        const id = defineAnnotatedType().designType("string").tags("objectId", "mongo");
        id.annotate("expect.pattern", { pattern: "^[a-fA-F0-9]{24}$" }, true);
        const type = defineAnnotatedType("object")
          .prop("id", id.$type)
          .prop("name", prop("string")).$type;
        const whole = "507f1f77bcf86cd799439011";
        expect(await searched(type, "Ac")).toEqual([byName("Ac")]);
        expect(await searched(type, whole)).toEqual([byName(whole), { id: whole }]);
      });
    });

    it("text no field can match sends no request and finds nothing", async () => {
      const { query, vh } = setup();
      const targetType = target(["id", "long"], ["amount", "decimal"]);
      const r = await vh.search(
        resolved({ primaryKeys: ["id"], labelField: "amount", targetType }),
        { text: "1.5" },
      );
      expect(r).toEqual({ items: [] });
      expect(query).not.toHaveBeenCalled();
    });
  });

  it("selects the value field even when it is not a key or label (unique non-PK)", async () => {
    const { query, vh } = setup();
    await vh.search(resolved({ primaryKeys: ["id"], labelField: "name" }), { valueField: "code" });
    expect(query.mock.calls[0][0].controls.$select).toEqual(["id", "name", "code"]);
  });

  it("keeps $search server-side and AND-able with the static filter", async () => {
    const { query, vh } = setup();
    const filter = { attribute: { $eq: "color" } };
    await vh.search(resolved({ searchable: true }), { text: "bl", filter: filter as never });
    expect(query).toHaveBeenCalledWith({
      filter,
      controls: { $select: ["attribute", "value", "label"], $limit: 20, $search: "bl" },
    });
  });

  // Since 0.1.190 `select` adds fields; before, it replaced the computed ones.
  it("`select` adds to the fields always read — it cannot drop the committed field", async () => {
    const { query, vh } = setup();
    await vh.search(resolved({ primaryKeys: ["id"], labelField: "name" }), {
      valueField: "code",
      select: ["extra", "name"],
    });
    expect(query.mock.calls[0][0].controls.$select).toEqual(["id", "name", "code", "extra"]);
  });

  it("the binding's committed field, columns and fill targets are selected; the search fields stay the dictionary's", async () => {
    const { query, vh } = setup();
    const info = {
      targetField: "value",
      columns: ["value", "region"],
      fill: [
        { local: "colorName", target: "label" },
        { local: "hex", target: "hex" },
      ],
    };
    await vh.search(resolved(), { info, text: "bl" });
    const arg = query.mock.calls[0][0];
    expect(arg.controls.$select).toEqual(["attribute", "value", "label", "region", "hex"]);
    // `info.targetField` is the exact-match key; the regex runs on key / label only
    expect(arg.filter.$or).toContainEqual({ value: "bl" });
    expect(arg.filter.$or).not.toContainEqual({ region: { $regex: "/^bl/i" } });
    expect(arg.filter.$or).not.toContainEqual({ hex: { $regex: "/^bl/i" } });
  });

  it("valueHelpSelect: the one select rule (attrs in filter mode)", () => {
    const r = resolved({ descrField: "descr", attrFields: ["group"] });
    expect(valueHelpSelect(r)).toEqual(["attribute", "value", "label", "descr"]);
    // the dictionary view (`valueHelpDictPaths`), then the committed field and the columns
    expect(valueHelpSelect(r, { targetField: "code", columns: ["kind"] }, "filter")).toEqual([
      "attribute",
      "value",
      "label",
      "group",
      "descr",
      "code",
      "kind",
    ]);
  });

  it("defaults the exact-match key to primaryKeys[0] (unchanged for single-key dictionaries)", async () => {
    const { query, vh } = setup();
    await vh.search(resolved({ primaryKeys: ["id"], labelField: "name" }), { text: "7" });
    expect(query.mock.calls[0][0].filter.$or).toContainEqual({ id: 7 });
  });
});

// WHY: the server answers a filter or a read naming one refused field with 400 for the whole
// request, so typing into such a picker failed.
describe("a dictionary with fields the server refuses", () => {
  const text = (...metadata: string[]) => {
    const t = defineAnnotatedType().designType("string");
    for (const key of metadata) t.annotate(key as never, true as never);
    return t.$type;
  };
  const open = { sortable: true, filterable: true };
  const setOnly = { sortable: false, filterable: false, writeOnly: true };
  const unfilterable = { sortable: true, filterable: false };

  /** The binding's source over a dictionary with `props`, served with `fields`. */
  async function source(
    props: Record<string, ReturnType<typeof text>>,
    fields: Record<string, unknown>,
    binding?: Partial<ValueHelpInfo>,
  ) {
    const type = defineAnnotatedType("object", "Dict");
    for (const name in props) type.prop(name, props[name]!);
    const query = vi.fn().mockResolvedValue([]);
    const client = {
      meta: async () => ({
        searchable: false,
        primaryKeys: ["id"],
        relations: [],
        actions: [],
        fields,
        type: serializeAnnotatedType(type.$type),
      }),
      query,
      invalidateMeta: () => {},
    };
    const vh = valueHelpSource(
      { url: "/dict", targetField: "id", ...binding },
      { clientFactory: () => client as never },
    );
    return { vh, resolved: await vh.resolve(), request: () => query.mock.calls.at(-1)?.[0], query };
  }

  beforeEach(() => vi.stubGlobal("window", {}));
  afterEach(() => {
    resetMetaCache();
    vi.unstubAllGlobals();
  });

  it("a write-only first string field: the next readable one is the text, read and searched", async () => {
    const d = await source(
      { id: text("meta.id"), password: text("db.writeOnly"), hidden: text(), name: text() },
      { id: open, password: setOnly, name: open },
    );
    expect(d.resolved.labelField).toBe("name");
    await d.vh.search({});
    expect(d.request().controls.$select).toEqual(["id", "name"]);
    await d.vh.search({ text: "jo" });
    expect(d.request().filter).toEqual({
      $or: [{ name: { $regex: "/^jo/i" } }, { id: { $regex: "/^jo/i" } }],
    });
  });

  it("a column or fill the user may not read is left out of the read, and named once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const d = await source(
      { id: text("meta.id"), name: text(), limit: text("db.writeOnly") },
      { id: open, name: open, limit: setOnly, "address.city": open },
      {
        columns: ["name", "margin"],
        fill: ["limit", "margin", "address"].map((target) => ({ local: target, target })),
      },
    );
    await d.vh.search({});
    await d.vh.search({ text: "jo" });
    expect(d.request().controls.$select).toEqual(["id", "name", "address"]);
    expect(warn.mock.calls).toEqual([
      [expect.stringContaining('/dict does not list "margin", "limit"')],
    ]);
    warn.mockRestore();
  });

  it("no readable string field: the key is the text", async () => {
    const d = await source(
      { id: text("meta.id"), password: text("db.writeOnly") },
      { id: open, password: setOnly },
    );
    expect(d.resolved.labelField).toBe("id");
    await d.vh.search({ text: "jo" });
    expect(d.request()).toEqual({
      filter: { $or: [{ id: { $regex: "/^jo/i" } }] },
      controls: { $select: ["id"], $limit: 20 },
    });
  });

  it("an unreadable description or attribute is left out", async () => {
    const d = await source(
      {
        id: text("meta.id"),
        name: text("ui.dict.label"),
        secret: text("ui.dict.descr", "db.writeOnly"),
        hidden: text("ui.dict.attr"),
        city: text("ui.dict.attr"),
      },
      { id: open, name: open, secret: setOnly, city: open },
    );
    expect(d.resolved.descrField).toBeUndefined();
    expect(d.resolved.attrFields).toEqual(["city"]);
    await d.vh.search({ text: "jo", mode: "filter" });
    expect(d.request().controls.$select).toEqual(["id", "name", "city"]);
  });

  it("an unfilterable label: still read, searched by the fields that take a filter", async () => {
    const d = await source(
      { id: text("meta.id"), name: text("ui.dict.label"), descr: text("ui.dict.descr") },
      { id: open, name: unfilterable, descr: open },
    );
    expect(d.resolved.labelField).toBe("name");
    await d.vh.search({ text: "jo" });
    expect(d.request().controls.$select).toEqual(["id", "name", "descr"]);
    expect(d.request().filter).toEqual({
      $or: [{ descr: { $regex: "/^jo/i" } }, { id: { $regex: "/^jo/i" } }],
    });
  });

  it("a field whose filterOps lack the operator the search sends is left out", async () => {
    const props = {
      id: text("meta.id"),
      name: text("ui.dict.label"),
      descr: text("ui.dict.descr"),
    };
    const only = (...filterOps: string[]) => ({ ...open, filterOps });

    const noRegex = await source(props, {
      id: only("$eq", "$in"),
      name: only("$eq", "$in"),
      descr: only("$regex"),
    });
    await noRegex.vh.search({ text: "jo" });
    expect(noRegex.request().controls.$select).toEqual(["id", "name", "descr"]);
    expect(noRegex.request().filter).toEqual({
      $or: [{ descr: { $regex: "/^jo/i" } }, { id: "jo" }],
    });

    resetMetaCache();
    const none = await source(props, { id: only("$in"), name: only("$eq"), descr: unfilterable });
    expect(await none.vh.search({ text: "jo" })).toEqual({ items: [] });
    expect(none.query).not.toHaveBeenCalled();
  });

  it("a table with one hidden field: only that one is left out", async () => {
    const d = await source(
      { id: text("meta.id"), name: text("ui.dict.label"), descr: text("ui.dict.descr") },
      { id: open, name: open },
    );
    await d.vh.search({ text: "jo" });
    expect(d.request().controls.$select).toEqual(["id", "name"]);
    expect(d.request().filter).toEqual({
      $or: [{ name: { $regex: "/^jo/i" } }, { id: { $regex: "/^jo/i" } }],
    });
  });

  // WHY: a value-help controller serves `@ui.dict.filterable` as a hint and filters by any field;
  // read as a gate, a dictionary that marks no field found nothing.
  describe("/meta marks no field filterable → every candidate is searched", () => {
    const props = () => ({
      id: text("meta.id"),
      name: text("ui.dict.label"),
      descr: text("ui.dict.descr"),
    });
    const all = {
      $or: [
        { name: { $regex: "/^jo/i" } },
        { descr: { $regex: "/^jo/i" } },
        { id: { $regex: "/^jo/i" } },
      ],
    };

    it.each([
      ["all marked false", { id: unfilterable, name: unfilterable, descr: unfilterable }],
      ["entries without the mark", { id: {}, name: {}, descr: {} }],
    ])("%s", async (_name, fields) => {
      const d = await source(props(), fields);
      await d.vh.search({ text: "jo" });
      expect(d.request().filter).toEqual(all);
    });

    it.each([
      ["no `fields`", undefined],
      ["empty `fields`", {}],
    ])("%s: nothing is known unreadable either", async (_name, fields) => {
      const d = await source({ ...props(), name: text() }, fields as never);
      expect(d.resolved.labelField).toBe("name");
      await d.vh.search({ text: "jo" });
      expect(d.request().filter).toEqual(all);
    });

    it("a numeric dictionary: the typed key", async () => {
      const num = (...metadata: string[]) => {
        const t = defineAnnotatedType().designType("number");
        for (const key of metadata) t.annotate(key as never, true as never);
        return t.$type;
      };
      const d = await source(
        { id: num("meta.id"), q: num("ui.dict.label") },
        { id: unfilterable, q: unfilterable },
      );
      await d.vh.search({ text: "2024" });
      expect(d.request().filter).toEqual({ $or: [{ id: 2024 }] });
    });
  });

  it("an entry without the mark next to a marked one counts as filterable", async () => {
    const d = await source(
      { id: text("meta.id"), name: text("ui.dict.label"), descr: text("ui.dict.descr") },
      { id: open, name: {}, descr: unfilterable },
    );
    await d.vh.search({ text: "jo" });
    expect(d.request().filter).toEqual({
      $or: [{ name: { $regex: "/^jo/i" } }, { id: { $regex: "/^jo/i" } }],
    });
  });
});

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("ValueHelpClient search sharing", () => {
  const rows = [{ attribute: "color", value: "red", label: "Red" }];
  function deferredClient() {
    const pending: Array<{ resolve: (v: unknown) => void; reject: (e: unknown) => void }> = [];
    const query = vi.fn(
      () =>
        new Promise((resolve, reject) => {
          pending.push({ resolve, reject });
        }),
    );
    return { query, pending, client: { query } as never };
  }

  beforeEach(() => {
    vi.stubGlobal("window", {});
    invalidateValueHelpCache();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    setValueHelpCacheTtl(5000);
  });

  it("N identical searches on one client share one request; each caller gets its own array", async () => {
    const { query, pending, client } = deferredClient();
    const calls = Array.from({ length: 50 }, () =>
      new ValueHelpClient(client).search(resolved(), { valueField: "value" }),
    );
    expect(query).toHaveBeenCalledTimes(1);
    pending[0]!.resolve(rows);
    const results = await Promise.all(calls);
    expect(results[0]!.items).toEqual(rows);
    expect(results[0]!.items).not.toBe(results[1]!.items);
    expect(results[0]!.items[0]).toBe(results[1]!.items[0]);
  });

  it("reuses a settled result within the TTL; differing text / limit / filter / mode do not share", async () => {
    const query = vi.fn().mockResolvedValue(rows);
    const vh = new ValueHelpClient({ query } as never);
    await vh.search(resolved(), { text: "re" });
    await vh.search(resolved(), { text: "re" });
    expect(query).toHaveBeenCalledTimes(1);
    await vh.search(resolved(), { text: "r" });
    await vh.search(resolved(), { text: "re", limit: 5 });
    await vh.search(resolved(), { text: "re", filter: { attribute: "size" } as never });
    await vh.search(resolved(), { text: "re", mode: "filter", select: ["region"] });
    expect(query).toHaveBeenCalledTimes(5);
  });

  // WHY: a settled search was only dropped when the same text was searched again, so every text typed
  // kept its rows for the session.
  it("drops settled searches past the TTL when another one is asked", async () => {
    let time = 0;
    const clock = vi.spyOn(performance, "now").mockImplementation(() => time);
    try {
      const client = { query: vi.fn().mockResolvedValue(rows) } as never;
      const vh = new ValueHelpClient(client);
      for (const text of ["a", "b", "c"]) await vh.search(resolved(), { text });
      expect(clientStore(client).searches.size).toBe(3);
      time = 6000;
      await vh.search(resolved(), { text: "d" });
      expect(clientStore(client).searches.size).toBe(1);
    } finally {
      clock.mockRestore();
    }
  });

  it("different Client instances never share", async () => {
    const a = vi.fn().mockResolvedValue(rows);
    const b = vi.fn().mockResolvedValue(rows);
    await new ValueHelpClient({ query: a } as never).search(resolved());
    await new ValueHelpClient({ query: b } as never).search(resolved());
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it("TTL 0 shares only in-flight searches; a negative TTL shares nothing", async () => {
    setValueHelpCacheTtl(0);
    const query = vi.fn().mockResolvedValue(rows);
    const vh = new ValueHelpClient({ query } as never);
    await Promise.all([vh.search(resolved()), vh.search(resolved())]);
    expect(query).toHaveBeenCalledTimes(1);
    await vh.search(resolved());
    expect(query).toHaveBeenCalledTimes(2);
    setValueHelpCacheTtl(-1);
    await Promise.all([vh.search(resolved()), vh.search(resolved())]);
    expect(query).toHaveBeenCalledTimes(4);
  });

  it("a failed search is not cached — the next call retries", async () => {
    const query = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue(rows);
    const vh = new ValueHelpClient({ query } as never);
    await expect(vh.search(resolved())).rejects.toThrow("down");
    await expect(vh.search(resolved())).resolves.toEqual({ items: rows });
    expect(query).toHaveBeenCalledTimes(2);
  });

  it("invalidateValueHelpCache(client) and resetMetaCache() force a refetch, also past an in-flight request", async () => {
    const { query, pending, client } = deferredClient();
    const vh = new ValueHelpClient(client);
    const first = vh.search(resolved());
    invalidateValueHelpCache(client);
    const second = vh.search(resolved());
    expect(query).toHaveBeenCalledTimes(2);
    pending[0]!.resolve(rows);
    pending[1]!.resolve(rows);
    await Promise.all([first, second]);
    await flush();
    resetMetaCache();
    const third = vh.search(resolved());
    expect(query).toHaveBeenCalledTimes(3);
    pending[2]!.resolve(rows);
    await third;
  });

  it("never shares without a browser window (server rendering serves many viewers)", async () => {
    vi.unstubAllGlobals();
    const query = vi.fn().mockResolvedValue(rows);
    const vh = new ValueHelpClient({ query } as never);
    await Promise.all([vh.search(resolved()), vh.search(resolved())]);
    expect(query).toHaveBeenCalledTimes(2);
  });
});
