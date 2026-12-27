import { metaSerializeOptions, serializeMetaType } from "@atscript/db/meta";
import { syncSchema } from "@atscript/db/sync";
import { createAdapter } from "@atscript/db-sqlite";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import type { ClientFactory, MetaResponse } from "@atscript/ui";
import type { AggregateQuery, FilterExpr } from "@uniqu/core";
import { parseUrl } from "@uniqu/url";
import { buildUrl } from "@uniqu/url/builder";
import { vi } from "vitest";
import { Sale } from "./fixtures/sales.as";

export interface SaleRow {
  id: number;
  country?: string;
  channel: "web" | "store";
  soldAt: number;
  /** `2026-03`; the server tells of it only when the first row has one. */
  soldMonth?: string;
  currency: string;
  revenue: string;
  score: number;
}

/** 24 sales: Germany in euros and dollars, France and the ones without a country in euros. */
export const saleRows = (): SaleRow[] =>
  Array.from({ length: 24 }, (_, i) => ({
    id: i + 1,
    country: ["DE", "FR", undefined][i % 3],
    channel: i % 2 ? "store" : "web",
    soldAt: Date.UTC(2026, i % 4, 15),
    currency: i % 12 === 0 ? "USD" : "EUR",
    revenue: `${100 + i}`,
    score: i % 5,
  }));

const FLAGS = { sortable: true, filterable: true, groupable: true };
/** The address it is sent in, read as a server does. */
const read = (query: unknown) => {
  const { filter, controls } = parseUrl(buildUrl(query as never));
  const { $search: _, ...rest } = controls as Record<string, unknown>;
  return { filter: filter as FilterExpr, controls: rest };
};

let tables = 0;

/** The endpoint of a table in a real database, whose answers a test can hold back or refuse. */
export async function salesServer(rows: SaleRow[] = saleRows()) {
  const space = createAdapter(":memory:");
  await syncSchema(space, [Sale as never], { force: true });
  const table = space.getTable(Sale as never);
  await table.insertMany(rows as never);
  const names = ["id", "country", "channel", "soldAt", "currency", "revenue", "score"];
  if (rows[0]?.soldMonth) names.push("soldMonth");
  const fields = Object.fromEntries(names.map((name) => [name, FLAGS]));
  const response = {
    type: serializeMetaType(Sale as unknown as TAtscriptAnnotatedType, metaSerializeOptions()),
    fields: { ...fields, soldAt: { ...FLAGS, bucketable: true } },
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [], pages: [], one: [] },
    actions: [],
    searchable: true,
    vectorSearchable: false,
    searchIndexes: [],
    relations: [],
    aggregateFns: ["sum", "avg", "min", "max", "count", "countDistinct"],
    bucketUnits: ["day", "month", "year"],
  } as unknown as MetaResponse;

  let held: (() => void)[] | null = null;
  let failure: Error | null = null;
  const gate = {
    close: () => void (held = []),
    open() {
      const waiting = held ?? [];
      held = null;
      for (const go of waiting) go();
    },
    fail: (error: Error | null) => void (failure = error),
  };
  const meta = vi.fn(async () => response);
  const aggregate = vi.fn(async (query: AggregateQuery, _options?: { signal: AbortSignal }) => {
    const error = failure;
    if (held) await new Promise<void>((resolve) => held!.push(resolve));
    if (error) throw error;
    const { filter, controls } = read(query);
    return table.aggregate({ filter, controls: { $groupBy: [], ...controls } } as never);
  });
  const pages = vi.fn(async (query: unknown, page: number, size: number) => {
    const { filter, controls } = read(query);
    const all = await table.findMany({ filter, controls } as never);
    return {
      data: all.slice((page - 1) * size, page * size),
      count: all.length,
      page,
      itemsPerPage: size,
      pages: Math.ceil(all.length / size),
    };
  });
  const clientFactory = (() => ({ meta, aggregate, pages })) as unknown as ClientFactory;
  return { url: `/db/sales-${++tables}`, meta, aggregate, pages, clientFactory, gate };
}
