// @vitest-environment node

import { beforeAll, expect, it, vi } from "vite-plus/test";
import {
  ArbacAuthorize,
  ArbacResource,
  ArbacUserProviderToken,
  AsArbacJsonValueHelpController,
  MoostArbac,
} from "@aooth/arbac-moost";
import type { ArbacDbScope } from "@aooth/arbac-moost";
import { Client } from "@atscript/db-client";
import { syncSchema } from "@atscript/db/sync";
import { Authenticate, MoostHttp } from "@moostjs/event-http";
import { Controller, Inherit, Moost, createProvideRegistry, createReplaceRegistry } from "moost";

// The controllers are bound to the database of `db.ts`: here it lives in memory.
vi.hoisted(() => {
  process.env.DEMO_DB_PATH = ":memory:";
});

import { registerDemoRoles } from "../server/auth/arbac-policy";
import type { DemoUserAttrs } from "../server/auth/arbac-scope";
import { DemoArbacUserProvider } from "../server/auth/arbac-user.provider";
import { SESSION_COOKIE } from "../server/auth/session-payload";
import { SessionGuard } from "../server/auth/session.guard";
import { SessionService } from "../server/auth/session.service";
import { CitiesController } from "../server/controllers/cities.controller";
import { SalesController } from "../server/controllers/sales.controller";
import { citiesTable, customersTable, db, rolesTable, salesTable, usersTable } from "../server/db";
import { CitiesTable } from "../server/schemas/cities.as";
import { CustomersTable } from "../server/schemas/customers.as";
import { RolesTable } from "../server/schemas/roles.as";
import { SalesTable } from "../server/schemas/sales.as";
import { UsersTable } from "../server/schemas/users.as";
import { seedCities, seedCustomers, seedRoles, seedSales, seedUsers } from "../server/seed";

/** A list of values from memory, with the rights of the cities. */
@Authenticate(SessionGuard)
@ArbacAuthorize()
@ArbacResource("cities")
@Inherit()
@Controller("db/lists/cities")
class CityList extends AsArbacJsonValueHelpController<typeof CitiesTable> {
  constructor(app: Moost) {
    super(CitiesTable, seedCities() as never, app);
  }
}

const http = new MoostHttp();
const sales = seedSales() as Record<string, any>[];
/** More than an address holds. */
const many = Array.from({ length: 4000 }, (_, i) => i + 1);

beforeAll(async () => {
  const types = [RolesTable, UsersTable, CustomersTable, CitiesTable, SalesTable];
  await syncSchema(db, types, { force: true });
  await rolesTable.insertMany(seedRoles() as never);
  await usersTable.insertMany((await seedUsers()) as never);
  await customersTable.insertMany(seedCustomers() as never);
  await citiesTable.insertMany(seedCities() as never);
  await salesTable.insertMany(sales as never);
  const arbac = new MoostArbac<DemoUserAttrs, ArbacDbScope>();
  registerDemoRoles(arbac);
  const app = new Moost({ globalPrefix: "api" });
  app.setProvideRegistry(createProvideRegistry([MoostArbac, () => arbac]));
  app.setReplaceRegistry(createReplaceRegistry([ArbacUserProviderToken, DemoArbacUserProvider]));
  app.adapter(http);
  app.registerControllers(CitiesController, SalesController, CityList);
  await app.init();
});

/** The client of the viewer, who may only read, and how it asked. */
function viewer(path: string) {
  const session = new SessionService().encode({
    userId: 1,
    username: "viewer",
    roleId: 1,
    roleName: "viewer",
    issuedAt: 0,
  });
  const asked: string[] = [];
  const client = new Client(`/api/db/${path}`, {
    headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(session)}` },
    fetch: async (input, init) => {
      const url = input as string;
      if (!url.endsWith("/meta")) asked.push(init?.method ?? "GET");
      return (await http.request(url, init))!;
    },
  });
  return { client, asked };
}

it("a reader sends a query that is too long for an address, with the limits of the role", async () => {
  const { client, asked } = viewer("tables/sales");
  const rows = (await client.query({
    filter: { id: { $in: many } },
    controls: { $limit: many.length },
  })) as Record<string, unknown>[];
  expect(asked).toEqual(["POST"]);
  const seen = sales.filter((row) => row.country === "DE" || row.country === "FR");
  expect(rows).toHaveLength(seen.length);
  expect(rows.some((row) => "price" in row)).toBe(false);
  const page = await client.pages({ filter: { id: { $in: many } }, controls: {} }, 1, 10);
  expect(page.count).toBe(seen.length);
  expect(asked).toEqual(["POST", "POST"]);
  await expect(client.remove(1 as never)).rejects.toMatchObject({ status: 403 });
});

it.each(["tables/cities", "lists/cities"])("a reader sends one to %s", async (path) => {
  const { client, asked } = viewer(path);
  const codes = seedCities().map((city) => (city as { code: string }).code);
  const unknown = many.map((i) => `none-${i}`);
  const rows = await client.query({
    filter: { code: { $in: [...unknown, codes[0]!] } },
    controls: {},
  } as never);
  expect(asked).toEqual(["POST"]);
  expect(rows).toHaveLength(1);
});
