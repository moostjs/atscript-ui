import { DbSpace } from "@atscript/db";
import { syncSchema } from "@atscript/db/sync";
import { BetterSqlite3Driver, SqliteAdapter, type TSqliteDriver } from "@atscript/db-sqlite";
import { describe, expect, it } from "vite-plus/test";
import { NodeSqliteDriver } from "../server/node-sqlite-driver";
import { SalesTable } from "../server/schemas/sales.as";
import { UsersTable } from "../server/schemas/users.as";
import { RolesTable } from "../server/schemas/roles.as";
import { CustomersTable } from "../server/schemas/customers.as";
import { CitiesTable } from "../server/schemas/cities.as";
import { seedCustomers, seedRoles, seedSales, seedUsers } from "../server/seed";

const drivers = (): TSqliteDriver[] => [
  new NodeSqliteDriver(":memory:"),
  new BetterSqlite3Driver(":memory:"),
];

/** What each driver answers; `Error` for one that throws. */
function both(ask: (driver: TSqliteDriver) => unknown): [node: unknown, native: unknown] {
  const [node, native] = drivers().map((driver) => {
    try {
      return ask(driver);
    } catch {
      return Error;
    } finally {
      driver.close();
      driver.close();
    }
  });
  return [node, native];
}

describe("NodeSqliteDriver answers as the driver of better-sqlite3", () => {
  const table = (driver: TSqliteDriver) =>
    driver.exec("CREATE TABLE t (id INTEGER PRIMARY KEY, a, b TEXT); CREATE INDEX i ON t (a)");

  it.each([
    ["undefined and null", [undefined, null]],
    ["numbers", [1, 1.5]],
    ["a bigint", [2n ** 60n, 1n]],
    ["a buffer", [Buffer.from([1, 2]), "x"]],
    ["a boolean", [true, "x"]],
    ["a date", [new Date(0), "x"]],
    ["an object", [{ a: 1 }, "x"]],
  ])("binds %s", (_name, params) => {
    const [node, native] = both((driver) => {
      table(driver);
      const run = driver.run("INSERT INTO t (a, b) VALUES (?, ?)", params);
      const row = driver.get("SELECT * FROM t", undefined, { bigInts: true })!;
      return { run, row, proto: Object.getPrototypeOf(row) === Object.prototype };
    });
    expect(node).toEqual(native);
  });

  it("reads a row with and without bigints, none as null, and keeps no old statement", () => {
    const [node, native] = both((driver) => {
      table(driver);
      const insert = "INSERT INTO t (a) VALUES (?)";
      const out: unknown[] = [driver.get("SELECT * FROM t"), driver.all("SELECT * FROM t")];
      out.push(driver.run(insert, [5], { bigInts: true }), driver.run(insert, [6]));
      out.push(driver.all("SELECT a FROM t", [], { bigInts: true }), driver.all("SELECT a FROM t"));
      driver.exec("ALTER TABLE t ADD COLUMN c DEFAULT 7");
      out.push(driver.all("SELECT * FROM t"));
      driver.registerFunction!("twice", (n: number) => n * 2, { deterministic: true });
      out.push(driver.get("SELECT twice(a) AS x FROM t WHERE id = ?", [1]));
      driver.exec("BEGIN IMMEDIATE");
      driver.run("DELETE FROM t");
      driver.exec("ROLLBACK");
      out.push(driver.get("SELECT count(*) AS n FROM t"));
      return out;
    });
    expect(node).toEqual(native);
  });

  it("gives the same sales, totals by month and errors through the adapter", async () => {
    const answers = [];
    for (const driver of drivers()) {
      const space = new DbSpace(() => new SqliteAdapter(driver));
      const types = [RolesTable, UsersTable, CitiesTable, CustomersTable, SalesTable];
      await syncSchema(space, types, { force: true });
      const sales = space.getTable(SalesTable);
      const users = space.getTable(UsersTable);
      await space.getTable(RolesTable).insertMany(seedRoles() as never);
      const people = await seedUsers();
      await users.insertMany(
        people.map((user) => ({
          ...user,
          createdAt: 1,
          lastLoginAt: 1,
          password: "",
          salt: "",
        })) as never,
      );
      await space
        .getTable(CustomersTable)
        .insertMany(seedCustomers().map((customer) => ({ ...customer, createdAt: 1 })) as never);
      await sales.insertMany(seedSales().slice(0, 500) as never);
      const failed = await users
        .insertMany([{ ...people[0]!, username: "new" }, people[0]!] as never)
        .then(
          () => "none",
          (error: Error) => error.name,
        );
      answers.push({
        failed,
        users: await users.findMany({ filter: {}, controls: {} }),
        rows: await sales.findMany({ filter: { channel: "web" }, controls: { $limit: 20 } }),
        months: await sales.aggregate({
          filter: {},
          controls: {
            $groupBy: ["month", "currency"],
            $select: [
              { $bucket: "month", $field: "soldAt", $as: "month" },
              "currency",
              { $fn: "sum", $field: "revenue", $as: "sum" },
            ],
          },
        } as never),
      });
      await space.close?.();
    }
    expect((answers[0]!.months as unknown[]).length).toBeGreaterThan(3);
    expect(answers[0]).toEqual(answers[1]);
  });
});
