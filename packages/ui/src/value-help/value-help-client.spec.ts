import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineAnnotatedType } from "@atscript/typescript/utils";
import { resetMetaCache } from "../shared/meta-cache";
import {
  ValueHelpClient,
  invalidateValueHelpCache,
  setValueHelpCacheTtl,
  valueHelpSelect,
} from "./value-help-client";
import type { ResolvedValueHelp } from "./resolve";

function resolved(over: Partial<ResolvedValueHelp> = {}): ResolvedValueHelp {
  return {
    url: "/attribute-values",
    primaryKeys: ["attribute", "value"],
    labelField: "label",
    descrField: undefined,
    attrFields: [],
    filterableFields: [],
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
        $or: [{ name: { $regex: "/^AB/i" } }, { code: "AB" }],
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
      expect(await run("string", "7")).toEqual({ $or: [{ id: "7" }] });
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
