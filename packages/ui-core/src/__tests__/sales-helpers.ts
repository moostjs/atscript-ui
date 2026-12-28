import { metaSerializeOptions, serializeMetaType } from "@atscript/db/meta";
import { createAdapter } from "@atscript/db-sqlite";
import { syncSchema } from "@atscript/db/sync";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import {
  createTableDef,
  getUiTexts,
  type MetaResponse,
  type PeriodUnit,
  type TableDef,
} from "@atscript/ui";
import type { TableGroupingInput } from "@atscript/ui-table";
import type { AggregateQuery, FilterExpr } from "@uniqu/core";
import { parseUrl } from "@uniqu/url";
import { buildUrl } from "@uniqu/url/builder";
import { vi } from "vitest";
import { cellLocaleOf, type CellLocale } from "../locale";
import { shallowRef, type Ref } from "../reactivity";
import { createTableCore, type TableCoreOptions } from "../table/table-state";
import type { ReactiveTableState } from "../table/types";
import { SaleRow } from "./fixtures/sales.as";
import { flushPromises, stubClient } from "./table-helpers";

export type Row = Record<string, any>;

const at = (iso: string) => Date.parse(iso);

export function saleRows(): Row[] {
  const countries = ["DE", "FR", "", undefined, "NL"];
  const cities = ["Bonn", undefined, "Ulm"];
  // Around both changes of the clock, and on both sides of midnight in Berlin.
  const times = [
    at("2026-03-31T21:59:59Z"),
    at("2026-03-31T22:00:00Z"),
    at("2026-02-28T23:00:00Z"),
    at("2026-02-28T22:59:59Z"),
    at("2026-10-25T00:30:00Z"),
    at("2026-10-25T01:30:00Z"),
    at("2026-10-31T23:00:00Z"),
    at("2026-10-31T22:59:59Z"),
    at("2025-12-31T23:00:00Z"),
    undefined,
    1000, // the first day of 1970 has no period
  ];
  return Array.from({ length: 120 }, (_, i) => ({
    id: i + 1,
    country: countries[i % 5],
    channel: i % 3 === 0 ? "shop" : "web",
    isPaid: i % 4 < 2,
    customerId: (i * 7) % 13,
    soldAt: times[i % 11],
    rate: ["9.50", "10", "0.1"][i % 3],
    address: { city: cities[i % 3] },
    branch: ["Berlin", "berlin", "BERLIN", "Jena"][i % 4],
    currency: ["EUR", "USD", "EUR", "JPY"][i % 4],
    revenue: ((i * 37) % 500) / 4 + "",
    fee: i % 6 === 0 ? undefined : i * 3,
    unit: i % 2 ? "kg" : "pcs",
    weight: i % 9,
    score: (i * 11) % 17,
  }));
}

/** `rows` in a real database, asked with an address as the client does it, its `/meta` and definition. */
export async function openSales(
  rows: Row[],
  bucketUnits: readonly PeriodUnit[] = ["day", "month", "year"],
) {
  const space = createAdapter(":memory:");
  await syncSchema(space, [SaleRow], { force: true });
  const table = space.getTable(SaleRow);
  await table.insertMany(rows as never);
  const flags = { sortable: true, filterable: true, groupable: true };
  const paths = [...Object.keys(rows[0]!).filter((p) => p !== "address"), "address.city"];
  const fields = Object.fromEntries(paths.map((p) => [p, flags]));
  const meta = {
    type: serializeMetaType(SaleRow as unknown as TAtscriptAnnotatedType, metaSerializeOptions()),
    fields: { ...fields, soldAt: { ...flags, bucketable: true } as never },
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [], pages: [] },
    actions: [],
    relations: [],
    searchIndexes: [],
    searchable: false,
    vectorSearchable: false,
    aggregateFns: ["sum", "avg", "min", "max", "count", "countDistinct", "first", "last"],
    bucketUnits,
  } as unknown as MetaResponse;
  const def: TableDef = createTableDef(meta);
  return {
    meta,
    def,
    insert: (more: Row[]) => table.insertMany(more as never),
    run: async (query: AggregateQuery): Promise<Row[]> => {
      const { filter, controls } = parseUrl(buildUrl(query as never));
      return table.aggregate({ filter, controls: { $groupBy: [], ...controls } } as never) as never;
    },
    find: (filter: FilterExpr): Promise<Row[]> => {
      const { filter: parsed } = parseUrl(buildUrl({ filter }));
      return table.findMany({ filter: parsed, controls: {} } as never) as never;
    },
  };
}

export type Sales = Awaited<ReturnType<typeof openSales>>;

export interface SalesTableOptions extends Pick<
  TableCoreOptions,
  "query" | "preset" | "clientFactory"
> {
  grouping?: TableGroupingInput | null;
  /** The app's ref, in place of `grouping`. */
  model?: Ref<TableGroupingInput | null | undefined>;
  def?: TableDef;
  /** The app's setting for its cells. */
  cells?: CellLocale;
}

/** A started table over `sales`, loaded unless `init` is left to the test. */
export async function startSales(sales: Sales, opts: SalesTableOptions = {}) {
  /** Each request for totals, in order. */
  const sent: { query: AggregateQuery; signal: AbortSignal }[] = [];
  /** Answers wait for `gate.open()` while it is closed. */
  let held: ((error?: Error) => void)[] | null = null;
  let failure: Error | null = null;
  const gate = {
    close: () => (held = []),
    open() {
      const waiting = held ?? [];
      held = null;
      for (const go of waiting) go();
    },
    fail: (error: Error | null) => (failure = error),
    /** How many answers wait. */
    held: () => held?.length ?? 0,
    /** Lets one of them go, or makes it an error. */
    answer: (at: number, error?: Error) => held!.splice(at, 1)[0]!(error),
  };
  const aggregate = vi.fn(async (query: AggregateQuery, { signal }: { signal: AbortSignal }) => {
    sent.push({ query, signal });
    let error = failure;
    if (held) error = (await new Promise<Error | undefined>((go) => held!.push(go))) ?? error;
    if (error) throw error;
    return sales.run(query);
  });
  const pages = vi.fn(async () => ({ data: [], count: 0, page: 1, itemsPerPage: 25, pages: 0 }));
  const model = opts.model ?? shallowRef(opts.grouping === undefined ? {} : opts.grouping);
  const table = createTableCore(
    {
      client: () => stubClient({ aggregate, pages } as never),
      clientFactory: opts.clientFactory,
      model: { grouping: model },
      query: { timeZone: "Europe/Berlin", weekStart: 1, queryRows: false, ...opts.query },
      preset: opts.preset,
    },
    { texts: getUiTexts(), cellLocale: opts.cells && cellLocaleOf(opts.cells) },
  );
  const stop = table.start();
  await table.internals.prepare();
  const load = async () => {
    table.internals.init(opts.def ?? sales.def);
    await settle();
  };
  return { ...table, stop, model, sent, gate, aggregate, pages, load };
}

/** Lets the requests of several levels, one after the other, be answered. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) await flushPromises();
}

/** How many requests for totals are sent together, tick by tick, from now on. */
export function bundlesOf({ grouped }: ReactiveTableState): number[] {
  const out: number[] = [];
  const { aggregate } = grouped;
  let isOpen = false;
  grouped.aggregate = (...args) => {
    if (!isOpen) {
      isOpen = true;
      out.push(0);
      queueMicrotask(() => (isOpen = false));
    }
    out[out.length - 1]!++;
    return aggregate(...args);
  };
  return out;
}

/**
 * Makes the server of a table one that takes `perSecond` requests in any second, and answers after 25
 * ms. With `stopTime()`: `run` lets the time go on until `work` is over.
 */
export function limitServer({ grouped }: ReactiveTableState, perSecond: number) {
  const { aggregate } = grouped;
  const taken: number[] = [];
  const seen = { sent: 0, refused: 0 };
  grouped.aggregate = async (query, options) => {
    const now = Date.now();
    seen.sent++;
    const isRefused = taken.filter((at) => at > now - 1000).length >= perSecond;
    if (isRefused) seen.refused++;
    else taken.push(now);
    await new Promise((resolve) => setTimeout(resolve, 25));
    options.signal.throwIfAborted();
    if (isRefused) throw Object.assign(new Error("Too many requests"), { status: 429 });
    return aggregate(query, options);
  };
  return {
    seen,
    run: async <T>(work: Promise<T>): Promise<T> => {
      let isOver = false;
      void work.catch(() => {}).then(() => (isOver = true));
      while (!isOver) {
        await vi.advanceTimersByTimeAsync(5);
        // The file is packed by the platform, whose streams know no fake timers.
        await new Promise((resolve) => setImmediate(resolve));
      }
      return work;
    },
  };
}
/** The time of a page stands still; that of the platform and of {@link settle} goes on. */
export const stopTime = () =>
  void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
