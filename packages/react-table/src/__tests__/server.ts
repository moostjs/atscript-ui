import {
  serializeAnnotatedType,
  type TAtscriptAnnotatedType,
  type TAtscriptTypeObject,
} from "@atscript/typescript/utils";
import type { ClientFactory, MetaResponse } from "@atscript/ui";
import { vi } from "vitest";
import { Product } from "./fixtures/products.as";

export type ProductRow = {
  id: string;
  name: string;
  price: number;
  status: "on" | "off";
  tags: string[];
};

export const products = (count: number): ProductRow[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `p${i}`,
    name: `Product ${i}`,
    price: i + 1,
    status: i % 2 === 0 ? "on" : "off",
    tags: ["new", `t${i}`],
  }));

function metaOf(type: TAtscriptAnnotatedType, actions: MetaResponse["actions"]): MetaResponse {
  const names = [...(type as TAtscriptAnnotatedType<TAtscriptTypeObject>).type.props.keys()].filter(
    (n) => n !== "id",
  );
  return {
    type: serializeAnnotatedType(type),
    fields: Object.fromEntries(names.map((n) => [n, { sortable: true, filterable: true }])),
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [], pages: [], one: [] },
    actions,
    searchable: true,
    vectorSearchable: false,
    searchIndexes: [],
    relations: [],
  } as MetaResponse;
}

let tables = 0;

/** A table's endpoint without a server: what it was asked, and rows by page. */
export function server(
  rows: object[] = products(60),
  actions: MetaResponse["actions"] = [],
  type = Product as unknown as TAtscriptAnnotatedType,
) {
  const meta = vi.fn(async () => metaOf(type, actions));
  const pages = vi.fn(async (_query: unknown, page: number, size: number) => ({
    data: rows.slice((page - 1) * size, page * size),
    count: rows.length,
    page,
    itemsPerPage: size,
    pages: Math.ceil(rows.length / size),
  }));
  const clientFactory = (() => ({ meta, pages })) as unknown as ClientFactory;
  // The metadata is shared by address: each test has its own.
  return { url: `/db/products-${++tables}`, meta, pages, clientFactory };
}
