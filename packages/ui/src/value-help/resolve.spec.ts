import type { Client } from "@atscript/db-client";
import { serializeAnnotatedType } from "@atscript/typescript/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  resetDefaultClientFactory,
  setDefaultClientFactory,
  type ClientFactory,
} from "../client-factory";
import { resetValueHelpCache, resolveValueHelp } from "./resolve";

async function buildSerialized() {
  const { Author } = await import("../__tests__/fixtures/value-help-target.as");
  return serializeAnnotatedType(Author);
}

function buildMetaResponse(serialized: unknown) {
  return {
    searchable: true,
    vectorSearchable: false,
    searchIndexes: [],
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [], pages: [], one: [] },
    actions: [],
    relations: [],
    fields: {
      id: { sortable: true, filterable: true },
      name: { sortable: true, filterable: true },
      bio: { sortable: false, filterable: false },
      email: { sortable: false, filterable: false },
      country: { sortable: false, filterable: false },
    },
    type: serialized,
  };
}

function makeFactory(metaImpl: () => Promise<unknown>): {
  factory: ClientFactory;
  metaSpy: ReturnType<typeof vi.fn>;
} {
  const metaSpy = vi.fn(metaImpl);
  const factory: ClientFactory = () =>
    ({
      meta: metaSpy,
      invalidateMeta: vi.fn(),
    }) as unknown as Client;
  return { factory, metaSpy };
}

// The meta cache lives only in the browser — `packages/ui` tests run in node.
beforeEach(() => {
  vi.stubGlobal("window", {});
});

afterEach(() => {
  resetValueHelpCache();
  resetDefaultClientFactory();
  vi.unstubAllGlobals();
});

describe("resolveValueHelp", () => {
  it("first call fetches /meta and extracts resolved shape", async () => {
    const serialized = await buildSerialized();
    const { factory, metaSpy } = makeFactory(async () => buildMetaResponse(serialized));
    setDefaultClientFactory(factory);

    const resolved = await resolveValueHelp("/authors");

    expect(metaSpy).toHaveBeenCalledTimes(1);
    expect(resolved.url).toBe("/authors");
    expect(resolved.primaryKeys).toEqual(["id"]);
    expect(resolved.labelField).toBe("name");
    expect(resolved.descrField).toBe("bio");
    expect(resolved.attrFields).toEqual(["email", "country"]);
    expect(resolved.filterableFields.toSorted()).toEqual(["id", "name"]);
    expect(resolved.sortableFields.toSorted()).toEqual(["id", "name"]);
    expect(resolved.searchable).toBe(true);
    expect(resolved.targetType).toBeDefined();
  });

  it("drops versionColumn from primaryKeys, filter/sort/attr fields", async () => {
    // `VersionedTarget` declares `version` as BOTH @meta.id AND @ui.dict.attr,
    // so the resolver's type-walk would otherwise put it in primaryKeys +
    // attrFields. The meta below also marks it filterable + sortable, so the
    // meta.fields loop would otherwise add it to those lists. Every assertion
    // below fails without the `versionColumn` skip — exercises both loops.
    const { VersionedTarget } = await import("../__tests__/fixtures/value-help-target.as");
    const meta = {
      searchable: true,
      vectorSearchable: false,
      searchIndexes: [],
      primaryKeys: ["id", "version"],
      preferredId: ["id"],
      crud: { query: [], pages: [], one: [] },
      actions: [],
      relations: [],
      fields: {
        id: { sortable: true, filterable: true },
        name: { sortable: true, filterable: true },
        version: { sortable: true, filterable: true },
      },
      type: serializeAnnotatedType(VersionedTarget),
      versionColumn: "version",
    };
    const { factory } = makeFactory(async () => meta);
    setDefaultClientFactory(factory);

    const resolved = await resolveValueHelp("/versioned");

    expect(resolved.primaryKeys).not.toContain("version");
    expect(resolved.filterableFields).not.toContain("version");
    expect(resolved.sortableFields).not.toContain("version");
    expect(resolved.attrFields).not.toContain("version");
  });

  it("second call returns cached promise without fetching", async () => {
    const serialized = await buildSerialized();
    const { factory, metaSpy } = makeFactory(async () => buildMetaResponse(serialized));
    setDefaultClientFactory(factory);

    const a = await resolveValueHelp("/authors");
    const b = await resolveValueHelp("/authors");

    expect(metaSpy).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
  });

  it("concurrent calls share the in-flight promise", async () => {
    const serialized = await buildSerialized();
    let resolveFn!: (v: unknown) => void;
    const { factory, metaSpy } = makeFactory(
      () =>
        new Promise((r) => {
          resolveFn = r;
        }),
    );
    setDefaultClientFactory(factory);

    const p1 = resolveValueHelp("/authors");
    const p2 = resolveValueHelp("/authors");

    expect(metaSpy).toHaveBeenCalledTimes(1);

    resolveFn(buildMetaResponse(serialized));
    const [r1, r2] = await Promise.all([p1, p2]);

    expect(r1).toBe(r2);
    expect(metaSpy).toHaveBeenCalledTimes(1);
  });

  it("rejected fetch evicts the cache entry so retries work", async () => {
    const serialized = await buildSerialized();
    let callCount = 0;
    const { factory, metaSpy } = makeFactory(async () => {
      callCount++;
      if (callCount === 1) throw new Error("network");
      return buildMetaResponse(serialized);
    });
    setDefaultClientFactory(factory);

    await expect(resolveValueHelp("/authors")).rejects.toThrow("network");
    const retried = await resolveValueHelp("/authors");

    expect(metaSpy).toHaveBeenCalledTimes(2);
    expect(retried.labelField).toBe("name");
  });

  // Why: a host with its own factory (a form's or table's `clientFactory`)
  // resolving in a locale nothing created an entry for yet got a client from
  // the app-wide default instead — another transport, another auth.
  it("builds a new entry with the caller's clientFactory, in the caller's locale", async () => {
    const serialized = await buildSerialized();
    const fallback = makeFactory(async () => buildMetaResponse(serialized));
    setDefaultClientFactory(fallback.factory);
    const own = makeFactory(async () => buildMetaResponse(serialized));
    const calls: unknown[][] = [];
    const clientFactory: ClientFactory = (...args) => {
      calls.push(args);
      return own.factory(...args);
    };

    await resolveValueHelp("/authors", {
      clientFactory,
      texts: { locale: () => "de", merge: () => {} },
    });

    expect(calls).toEqual([["/authors", { locale: "de" }]]);
    expect(own.metaSpy).toHaveBeenCalledTimes(1);
    expect(fallback.metaSpy).not.toHaveBeenCalled();
  });
});
