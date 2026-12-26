import type { Client } from "@atscript/db-client";
import { metaSerializeOptions, serializeMetaType } from "@atscript/db/meta";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { createTableDef, resetMetaCache, type MetaResponse, type TableDef } from "@atscript/ui";
import { vi } from "vitest";
import { QvCustomer, QvOrder, QvProduct } from "./fixtures/quick-view.as";
import { stubClient } from "./table-helpers";

export type Row = Record<string, any>;

export const customers: Row[] = [
  {
    id: 1,
    name: "Harbour Lane",
    trade: "Design",
    city: "Hamburg",
    currency: "EUR",
    openAmount: "312",
    phone: "118",
  },
  { id: 2, name: "Oakmoor", trade: "Shop", currency: "EUR", openAmount: "4210.5", phone: "041" },
];
export const products: Row[] = [{ sku: "a/1", title: "Desk lamp", stock: 143 }];
export const orders: Row[] = [
  {
    id: 10,
    customerId: 1,
    productId: "a/1",
    resellerId: 2,
    resellerName: "Oak (old)",
    note: "Call",
  },
  { id: 11, customerId: 2, productId: "a/1", note: "" },
  { id: 12, customerId: 9, note: "Gone" },
];

/** The `/meta` of a table; without the fields in `hidden`, which this user may not see. */
export function metaOf(type: unknown, hidden: readonly string[] = []): MetaResponse {
  const served = structuredClone(
    serializeMetaType(type as TAtscriptAnnotatedType, metaSerializeOptions()),
  ) as any;
  const { props } = served.type;
  for (const field of hidden) delete props[field];
  const flags = { sortable: true, filterable: true };
  return {
    type: served,
    fields: Object.fromEntries(Object.keys(props).map((path) => [path, flags])),
    primaryKeys: [Object.keys(props)[0]],
    preferredId: [Object.keys(props)[0]],
    crud: { query: [], pages: [] },
    actions: [],
    relations: [],
    searchIndexes: [],
    searchable: false,
    vectorSearchable: false,
  } as unknown as MetaResponse;
}

const refusal = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

const pages = async () => ({
  data: orders.map((row) => ({ ...row })),
  count: orders.length,
  page: 1,
  itemsPerPage: 25,
  pages: 1,
});

/** The orders, with the tables their cells name. Reads of one record can be held back or fail. */
export function openOrders() {
  resetMetaCache();
  let held: (() => void)[] | null = null;
  const server = {
    hidden: [] as string[],
    /** An HTTP status, or 0 for no connection: what a read of a record answers. */
    status: 200,
    metaStatus: 200,
    close: () => void (held = []),
    open() {
      const waiting = held ?? [];
      held = null;
      for (const go of waiting) go();
    },
  };
  const tables: Record<string, { type: unknown; rows: Row[] }> = {
    "/api/customers": { type: QvCustomer, rows: customers },
    "/api/products": { type: QvProduct, rows: products },
  };
  /** Each read of one record: `[url, $select]`. */
  const reads: [string, string[]][] = [];
  const metas = vi.fn<(url: string) => void>();
  const clientFactory = (url: string) => {
    const table = tables[url]!;
    return stubClient({
      meta: async () => {
        metas(url);
        if (server.metaStatus !== 200) throw refusal(server.metaStatus);
        return metaOf(table.type, server.hidden);
      },
      query: async ({ filter, controls }: { filter: Row; controls: Row }) => {
        const [key, asked] = Object.entries(filter)[0]!;
        const isOne = controls.$limit === 2 && !(asked as Row)?.$in;
        if (isOne) {
          reads.push([url, controls.$select]);
          const { status } = server;
          if (held) await new Promise<void>((go) => held!.push(go));
          if (status !== 200) throw status ? refusal(status) : new TypeError("Failed to fetch");
        }
        const codes: unknown[] = (asked as Row)?.$in ?? [asked];
        return table.rows
          .filter((row) => codes.includes(row[key]))
          .map((row) =>
            Object.fromEntries(controls.$select.map((path: string) => [path, row[path]])),
          );
      },
    } as never) as Client;
  };
  const meta = metaOf(QvOrder);
  const def: TableDef = createTableDef(meta);
  return { server, clientFactory, meta, def, pages, reads, metas };
}
