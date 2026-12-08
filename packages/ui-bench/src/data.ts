import type { ClientFactory, MetaResponse } from "@atscript/ui";
import type { Client, PageResult, TDbActionInfo } from "@atscript/db-client";
import { serializeAnnotatedType } from "@atscript/typescript/utils";
import { $, bool, date, email, labelled, literals, num, text, timestamp } from "./annotated";

/**
 * Deterministic in-memory table source, modeled on `createMockMeta` /
 * `createMockClient` (vue-table's test helpers): `/meta` is an annotated type
 * serialized like a server serves it, and `pages()` slices a seeded dataset
 * and resolves at once. Filters and sort are ignored.
 */

type Row = Record<string, unknown>;

export const TABLE_URL = "/bench/rows";
const ROW_COUNT = 10_000;
/** Rows per page of the paginated table scenario. */
export const PAGE_SIZE = 100;

/** mulberry32 — a tiny seeded PRNG, so every run renders the same rows. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ["Ada", "Alan", "Grace", "Linus", "Barbara", "Dennis", "Edsger", "Frances", "Ken"];
const LAST = ["Lovelace", "Turing", "Hopper", "Torvalds", "Liskov", "Ritchie", "Dijkstra", "Allen"];
const CITIES = ["Amsterdam", "Berlin", "Lisbon", "Oslo", "Prague", "Vienna", "Warsaw", "Zurich"];
const STREETS = ["Main St", "Oak Ave", "Elm Rd", "Pine Ln", "Lake Dr", "Hill Way"];
const TAGS = ["alpha", "beta", "gamma", "delta", "omega", "sigma", "kappa"];
const STATUSES = ["new", "active", "blocked", "archived"] as const;

const pick = <T>(rand: () => number, xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;

function buildRows(): Row[] {
  const rand = prng(20261208);
  const day0 = Date.UTC(2020, 0, 1);
  const out: Row[] = [];
  for (let i = 0; i < ROW_COUNT; i++) {
    const first = pick(rand, FIRST);
    const last = pick(rand, LAST);
    const created = new Date(day0 + Math.floor(rand() * 2000) * 86_400_000);
    const tagCount = 1 + Math.floor(rand() * 3);
    const tags: string[] = [];
    for (let t = 0; t < tagCount; t++) tags.push(pick(rand, TAGS));
    out.push({
      id: i + 1,
      name: `${first} ${last}`,
      email: `${first}.${last}${i}@example.com`.toLowerCase(),
      amount: Math.round(rand() * 1_000_000) / 100,
      status: pick(rand, STATUSES),
      active: rand() > 0.3,
      createdOn: created.toISOString().slice(0, 10),
      updatedAt: day0 + Math.floor(rand() * 2000 * 86_400_000),
      address: {
        street: `${1 + Math.floor(rand() * 200)} ${pick(rand, STREETS)}`,
        city: pick(rand, CITIES),
        zip: String(10_000 + Math.floor(rand() * 89_999)),
      },
      tags,
    });
  }
  return out;
}

function buildMeta(): MetaResponse {
  const address = $("object")
    .prop("street", text("Street").$type)
    .prop("city", text("City").$type)
    .prop("zip", text("Zip").$type);

  // Ten columns, one per default cell type: text, number, enum, boolean,
  // date, datetime, object (JSON) and array.
  const type = $("object")
    .prop("id", labelled($().designType("number").tags("int", "number"), "ID").$type)
    .prop("name", text("Name").$type)
    .prop("email", email("Email").$type)
    .prop("amount", num("Amount").$type)
    .prop("status", literals("Status", STATUSES).$type)
    .prop("active", bool("Active").$type)
    .prop("createdOn", date("Created").$type)
    .prop("updatedAt", timestamp("Updated").$type)
    .prop("address", labelled(address, "Address").$type)
    .prop(
      "tags",
      labelled($("array").of($().designType("string").tags("string").$type), "Tags").$type,
    );

  const scalar = { sortable: true, filterable: true };
  const structured = { sortable: false, filterable: false };
  const fields: MetaResponse["fields"] = {
    id: scalar,
    name: scalar,
    email: scalar,
    amount: scalar,
    status: scalar,
    active: scalar,
    createdOn: scalar,
    updatedAt: scalar,
    address: structured,
    tags: structured,
  };

  // Several row-level actions plus a rows-level one: `AsRowActions` renders
  // its dropdown-menu variant, not the single-button one.
  const actions: TDbActionInfo[] = [
    {
      name: "open",
      label: "Open",
      level: "row",
      processor: "navigate",
      value: "/bench/rows/$1",
      default: true,
    },
    {
      name: "approve",
      label: "Approve",
      level: "row",
      processor: "backend",
      value: "/bench/actions/approve",
      icon: "i-as-check",
      intent: "positive",
    },
    {
      name: "duplicate",
      label: "Duplicate",
      level: "row",
      processor: "backend",
      value: "/bench/actions/duplicate",
      icon: "i-as-copy",
    },
    {
      name: "archive",
      label: "Archive",
      level: "row",
      processor: "backend",
      value: "/bench/actions/archive",
      icon: "i-as-trash",
      intent: "negative",
      promptText: "Archive $1?",
    },
    {
      name: "star",
      label: "Star selected",
      level: "rows",
      processor: "backend",
      value: "/bench/actions/star",
      icon: "i-as-star",
    },
  ];

  return {
    type: serializeAnnotatedType(type.$type),
    fields,
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [], pages: [], one: [] },
    actions,
    searchable: false,
    vectorSearchable: false,
    searchIndexes: [],
    relations: [],
  };
}

const rows = buildRows();
const meta = buildMeta();

/** A fresh copy, as a parsed response body would be. */
const copyRow = (r: Row): Row => ({
  ...r,
  address: { ...(r.address as Row) },
  tags: [...(r.tags as string[])],
});

function pages(_query: unknown, page: number, size: number): Promise<PageResult<Row>> {
  const start = (page - 1) * size;
  return Promise.resolve({
    data: rows.slice(start, start + size).map(copyRow),
    count: rows.length,
    page,
    itemsPerPage: size,
    pages: Math.ceil(rows.length / size),
  });
}

const client = {
  meta: () => Promise.resolve(meta),
  pages,
} as unknown as Client;

/** The app-wide factory (`setDefaultClientFactory`): every table URL reads the dataset. */
export const benchClientFactory: ClientFactory = () => client;

/** The `id` of the first row of `page` (ids run from 1, in dataset order). */
export function firstIdOfPage(page: number): number {
  return (page - 1) * PAGE_SIZE + 1;
}
