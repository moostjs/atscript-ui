import { defineAnnotatedType, serializeAnnotatedType } from "@atscript/typescript/utils";
import type { ColumnDef, MetaResponse, TableDef } from "@atscript/ui";
import type { Client } from "@atscript/db-client";
import { vi } from "vitest";
import type { MainActionRequest, ReactiveTableState } from "../table/types";

/**
 * Build a simple MetaResponse for testing.
 * Creates an object type with the given field names (all string, sortable, filterable).
 */
export function createMockMeta(
  fieldNames: string[],
  opts?: { actions?: MetaResponse["actions"] },
): MetaResponse {
  const h = defineAnnotatedType("object");
  for (const name of fieldNames) {
    const prop = defineAnnotatedType().designType("string");
    prop.annotate("meta.label" as keyof AtscriptMetadata, name as never);
    h.prop(name, prop.$type);
  }
  const serialized = serializeAnnotatedType(h.$type);

  const fields: Record<string, { sortable: boolean; filterable: boolean }> = {};
  for (const name of fieldNames) {
    fields[name] = { sortable: true, filterable: true };
  }

  return {
    type: serialized,
    fields,
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [], pages: [], one: [] },
    actions: opts?.actions ?? [],
    searchable: false,
    vectorSearchable: false,
    searchIndexes: [],
    relations: [],
  };
}

/**
 * Create a mock client for testing.
 * Returns a client whose meta() returns the given MetaResponse
 * and pages() returns the given data/count.
 */
export function createMockClient(opts: {
  meta: MetaResponse;
  data?: Record<string, unknown>[];
  count?: number;
}): { client: Client; pagesFn: ReturnType<typeof vi.fn> } {
  const pagesFn = vi.fn().mockResolvedValue({
    data: opts.data ?? [],
    count: opts.count ?? opts.data?.length ?? 0,
    page: 1,
    itemsPerPage: 50,
    pages: 1,
  });
  return {
    client: {
      meta: () => Promise.resolve(opts.meta),
      pages: pagesFn,
    } as unknown as Client,
    pagesFn,
  };
}

/**
 * A deferred `pages()` mock: returns a `vi.fn` fetcher whose promise stays
 * pending until you call `resolve(...)`, letting a test assert mid-flight
 * state (keep-rows-until-settle, the `querying` flag) before the response
 * lands. The resolver fills in the fixed `page`/`itemsPerPage`/`pages` fields.
 */
export function deferredPages(): {
  fetchFn: ReturnType<typeof vi.fn>;
  resolve: (v: { data: unknown[]; count: number }) => void;
} {
  let resolveFetch!: (v: { data: unknown[]; count: number }) => void;
  const fetchFn = vi.fn(
    () =>
      new Promise<{
        data: unknown[];
        count: number;
        page: number;
        itemsPerPage: number;
        pages: number;
      }>((res) => {
        resolveFetch = (v) => res({ ...v, page: 1, itemsPerPage: 50, pages: 1 });
      }),
  );
  return { fetchFn, resolve: (v) => resolveFetch(v) };
}

/**
 * Minimal stub Client for tests that don't exercise fetch behaviour. Calling
 * `pages` returns an empty page; tests that need real fetch behaviour should
 * use `createMockClient` instead.
 */
export function stubClient(overrides?: Partial<Client>): Client {
  return {
    meta: () => Promise.resolve({} as never),
    pages: () => Promise.resolve({ data: [], count: 0, page: 1, itemsPerPage: 50, pages: 1 }),
    ...overrides,
  } as unknown as Client;
}

/** Create a minimal ColumnDef for testing. */
export function mockColumn(path: string, overrides?: Partial<ColumnDef>): ColumnDef {
  return {
    path,
    label: path,
    type: "text",
    sortable: true,
    filterable: true,
    nullable: false,
    order: 0,
    ...overrides,
  };
}

/** Generate `count` consecutive `{ id }` rows starting at `start`. */
export function rows(start: number, count: number): Record<string, unknown>[] {
  return Array.from({ length: count }, (_, i) => ({ id: start + i }));
}

/**
 * Create a minimal TableDef for testing. `fetchableFields` seeds from the
 * column paths plus any `fetchableExtra` paths — the latter models
 * `@ui.table.exclude` fields that are server-returnable (valid `selectWith`
 * targets) but never appear as columns.
 */
export function mockTableDef(columns: ColumnDef[], fetchableExtra: string[] = []): TableDef {
  return {
    type: defineAnnotatedType("object").$type,
    columns,
    flatMap: new Map(),
    fetchableFields: new Set([...columns.map((c) => c.path), ...fetchableExtra]),
    primaryKeys: ["id"],
    preferredId: ["id"],
    identifierFields: ["id"],
    crud: { query: [], pages: [], one: [] },
    canRemove: false,
    actions: { table: [], row: [], rows: [], default: {} },
    searchable: false,
    vectorSearchable: false,
    searchIndexes: [],
    relations: [],
  };
}

/** Build a `KeyboardEvent("keydown")` with sensible defaults. */
export function kbd(opts: Partial<KeyboardEventInit> & { key: string }): KeyboardEvent {
  return new KeyboardEvent("keydown", { cancelable: true, ...opts });
}

/** Capture all `requestMainAction` payloads against `state`; returns the captured array + a dispose. */
export function captureMainActions(state: ReactiveTableState): {
  captured: MainActionRequest[];
  dispose: () => void;
} {
  const captured: MainActionRequest[] = [];
  const dispose = state.registerMainActionListener((req) => captured.push(req));
  return { captured, dispose };
}

/**
 * Seed `windowCache`/`results`/`totalCount` from an in-memory rows array so
 * tests can exercise active-row + selection behaviour without a real fetch.
 */
export function seedWindowCache(
  state: ReactiveTableState,
  rows: Record<string, unknown>[],
  totalCount = rows.length,
) {
  if (rows.length > 0) {
    const cache = new Map<number, Record<string, unknown>>();
    rows.forEach((r, i) => cache.set(i, r));
    state.windowCache.value = cache;
    state.results.value = rows;
  }
  state.totalCount.value = totalCount;
}
