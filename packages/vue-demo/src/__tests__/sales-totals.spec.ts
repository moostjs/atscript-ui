// @vitest-environment node

import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { MoostArbac, ArbacUserProviderToken } from "@aooth/arbac-moost";
import type { ArbacDbScope } from "@aooth/arbac-moost";
import type { TMetaResponse } from "@atscript/db";
import { syncSchema } from "@atscript/db/sync";
import { MoostHttp } from "@moostjs/event-http";
import { Moost, createProvideRegistry, createReplaceRegistry } from "moost";

// The controllers are bound to the database of `db.ts`: here it lives in memory.
vi.hoisted(() => {
  process.env.DEMO_DB_PATH = ":memory:";
});

import { registerDemoRoles } from "../server/auth/arbac-policy";
import type { DemoUserAttrs } from "../server/auth/arbac-scope";
import { DemoArbacUserProvider } from "../server/auth/arbac-user.provider";
import { SESSION_COOKIE } from "../server/auth/session-payload";
import { SessionService } from "../server/auth/session.service";
import { SalesController } from "../server/controllers/sales.controller";
import { customersTable, db, rolesTable, salesTable, usersTable } from "../server/db";
import { CustomersTable } from "../server/schemas/customers.as";
import { RolesTable } from "../server/schemas/roles.as";
import { SalesTable } from "../server/schemas/sales.as";
import { UsersTable } from "../server/schemas/users.as";
import { seedCustomers, seedRoles, seedSales, seedUsers } from "../server/seed";

type Row = Record<string, any>;
type Role = DemoUserAttrs["roleName"];

const http = new MoostHttp();
const sales = seedSales() as Row[];
/** The sales that the viewer may read. */
const seen = sales.filter((r) => r.country === "DE" || r.country === "FR");

beforeAll(async () => {
  await syncSchema(db, [RolesTable, UsersTable, CustomersTable, SalesTable], { force: true });
  await rolesTable.insertMany(seedRoles() as never);
  await usersTable.insertMany((await seedUsers()) as never);
  await customersTable.insertMany(seedCustomers() as never);
  await salesTable.insertMany(sales as never);

  const arbac = new MoostArbac<DemoUserAttrs, ArbacDbScope>();
  registerDemoRoles(arbac);
  const app = new Moost({ globalPrefix: "api" });
  app.setProvideRegistry(createProvideRegistry([MoostArbac, () => arbac]));
  app.setReplaceRegistry(createReplaceRegistry([ArbacUserProviderToken, DemoArbacUserProvider]));
  app.adapter(http);
  app.registerControllers(SalesController);
  await app.init();
});

async function get(role: Role, path: string) {
  const session = new SessionService().encode({
    userId: 1,
    username: role,
    roleId: 1,
    roleName: role,
    issuedAt: 0,
  });
  const response = await http.request(`/api/db/tables/sales/${path}`, {
    headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(session)}` },
  });
  return { status: response!.status, body: await response!.json() };
}

async function totals(role: Role, query: string): Promise<Row[]> {
  const { status, body } = await get(role, `query?${query}`);
  expect(status, JSON.stringify(body)).toBe(200);
  return body as Row[];
}

/** What a query for revenue, rows and customers per `field` and currency should give. */
function calculate(rows: Row[], field: string) {
  const groups = new Map<string, { cents: number; rows: number; customers: Set<number> }>();
  for (const row of rows) {
    const key = JSON.stringify([row[field] ?? null, row.currency]);
    let group = groups.get(key);
    if (!group) groups.set(key, (group = { cents: 0, rows: 0, customers: new Set() }));
    group.cents += Math.round(Number(row.revenue) * 100);
    group.rows++;
    group.customers.add(row.customerId);
  }
  return Object.fromEntries(
    [...groups].map(([key, g]) => [key, [g.cents, g.rows, g.customers.size]]),
  );
}

const TOTALS = "sum(revenue):revenue,count(*):rows,countDistinct(customerId):customers";

async function perGroup(role: Role, field: string) {
  const rows = await totals(role, `$select=${field},currency,${TOTALS}&$groupBy=${field},currency`);
  return Object.fromEntries(
    rows.map((r) => [
      JSON.stringify([r[field] ?? null, r.currency]),
      [Math.round(Number(r.revenue) * 100), r.rows, r.customers],
    ]),
  );
}

describe("sales: a table with totals over HTTP", () => {
  it("the same 3000 sales on every start, over two years and with empty countries", () => {
    expect(seedSales()).toEqual(sales);
    expect(sales).toHaveLength(3000);
    expect(new Date(sales[0]!.soldAt).toISOString().slice(0, 7)).toBe("2025-01");
    expect(new Date(sales.at(-1)!.soldAt).toISOString().slice(0, 7)).toBe("2026-12");
    expect(sales.some((r) => r.country === undefined)).toBe(true);
  });

  it("/meta serves the marks and what the database can do", async () => {
    const { body } = await get("admin", "meta");
    const meta = body as TMetaResponse;
    const props = (meta.type.type as unknown as { props: Record<string, { metadata: Row }> }).props;
    const marked = (key: string) =>
      Object.keys(props).filter((name) => props[name]!.metadata[key] === true);
    expect(marked("db.column.dimension")).toEqual([
      "soldAt",
      "country",
      "channel",
      "productLine",
      "sellerId",
      "customerId",
      "currency",
      "unit",
    ]);
    expect(marked("db.column.measure")).toEqual([
      "revenue",
      "price",
      "quantity",
      "parcels",
      "shippingCost",
    ]);
    expect(meta.aggregateFns).toEqual(expect.arrayContaining(["sum", "avg", "countDistinct"]));
    expect(meta.bucketUnits).toContain("month");
    expect(meta.fields.soldAt).toMatchObject({ groupable: true, bucketable: true });
  });

  it("totals per group and currency are those of the rows", async () => {
    for (const field of ["country", "channel", "sellerId"]) {
      expect(await perGroup("admin", field)).toEqual(calculate(sales, field));
    }
  });

  it("the viewer gets the totals of the rows that the role may read", async () => {
    const countries = await perGroup("viewer", "country");
    expect(countries).toEqual(calculate(seen, "country"));
    expect(Object.keys(countries).toSorted()).toEqual([
      '["DE","EUR"]',
      '["DE","USD"]',
      '["FR","EUR"]',
      '["FR","USD"]',
    ]);
    expect(await perGroup("viewer", "productLine")).toEqual(calculate(seen, "productLine"));
    expect(await totals("viewer", "$select=count(*):rows&$groupBy=")).toEqual([
      { rows: seen.length },
    ]);
    // A filter of the request does not open the other countries.
    expect(await totals("viewer", "country=US&$select=count(*):rows&$groupBy=")).toEqual([
      { rows: 0 },
    ]);
  });

  it("the price is hidden from the viewer: not in /meta, and no total over it", async () => {
    const { body } = await get("viewer", "meta");
    expect(Object.keys((body as TMetaResponse).fields)).not.toContain("price");
    expect(JSON.stringify((body as TMetaResponse).type)).not.toContain('"price"');

    const query = "query?$select=currency,avg(price):price&$groupBy=currency";
    expect((await get("admin", query)).status).toBe(200);
    const refused = await get("viewer", query);
    expect(refused.body).toMatchObject({
      statusCode: 400,
      code: "UNKNOWN_FIELD",
      params: { field: "price" },
    });
  });
});
