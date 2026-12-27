import { rmSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const DB_PATH = process.env.DEMO_DB_PATH ?? ".data/demo.db";
const DB_DIR = dirname(DB_PATH);

rmSync(DB_PATH, { force: true });
rmSync(`${DB_PATH}-wal`, { force: true });
rmSync(`${DB_PATH}-shm`, { force: true });
mkdirSync(DB_DIR, { recursive: true });
console.log("🗑️  Removed existing database");

const { syncSchema } = await import("@atscript/db/sync");
const { db } = await import("./db");
const { UsersTable } = await import("./schemas/users.as");
const { RolesTable } = await import("./schemas/roles.as");
const { CategoriesTable } = await import("./schemas/categories.as");
const { ProductsTable } = await import("./schemas/products.as");
const { CustomersTable } = await import("./schemas/customers.as");
const { OrdersTable } = await import("./schemas/orders.as");
const { AuditLogTable } = await import("./schemas/audit-log.as");
const { TasksTable } = await import("./schemas/tasks.as");
const { AttributeValuesTable } = await import("./schemas/attribute-values.as");
const { CitiesTable } = await import("./schemas/cities.as");
const { OfficesTable } = await import("./schemas/offices.as");
const { PaymentsTable } = await import("./schemas/payments.as");
const { ReviewsTable } = await import("./schemas/reviews.as");
const { SalesTable } = await import("./schemas/sales.as");
const { AsPresetEntry } = await import("@atscript/moost-ui-presets");
const { atscriptModels } = await import("./atscript.models.gen");
const {
  seedRoles,
  seedUsers,
  seedCategories,
  seedProducts,
  seedCustomers,
  seedOrders,
  seedAuditLog,
  seedTasks,
  seedAttributeValues,
  seedCities,
  seedOffices,
  seedPayments,
  seedReviews,
  seedSales,
} = await import("./seed");

const result = await syncSchema(db, [...atscriptModels, AsPresetEntry], {
  force: true,
});
console.log(`✅ Schema synced: ${result.status}`);

const rolesT = db.getTable(RolesTable);
const usersT = db.getTable(UsersTable);
const categoriesT = db.getTable(CategoriesTable);
const productsT = db.getTable(ProductsTable);
const customersT = db.getTable(CustomersTable);
const ordersT = db.getTable(OrdersTable);
const auditLogT = db.getTable(AuditLogTable);
const tasksT = db.getTable(TasksTable);
const attributeValuesT = db.getTable(AttributeValuesTable);
const citiesT = db.getTable(CitiesTable);
const officesT = db.getTable(OfficesTable);
const paymentsT = db.getTable(PaymentsTable);
const reviewsT = db.getTable(ReviewsTable);
const salesT = db.getTable(SalesTable);

await rolesT.insertMany(seedRoles() as Record<string, unknown>[]);
await usersT.insertMany((await seedUsers()) as Record<string, unknown>[]);
await categoriesT.insertMany(seedCategories() as Record<string, unknown>[]);
await productsT.insertMany(seedProducts() as Record<string, unknown>[]);
await customersT.insertMany(seedCustomers() as Record<string, unknown>[]);
await ordersT.insertMany(seedOrders() as Record<string, unknown>[]);
await auditLogT.insertMany(seedAuditLog() as Record<string, unknown>[]);
await tasksT.insertMany(seedTasks() as Record<string, unknown>[]);
await attributeValuesT.insertMany(seedAttributeValues() as Record<string, unknown>[]);
await citiesT.insertMany(seedCities() as Record<string, unknown>[]);
await officesT.insertMany(seedOffices() as Record<string, unknown>[]);
await paymentsT.insertMany(seedPayments() as Record<string, unknown>[]);
await reviewsT.insertMany(seedReviews() as Record<string, unknown>[]);
await salesT.insertMany(seedSales() as Record<string, unknown>[]);
console.log(`✅ Demo DB ready at ${DB_PATH}`);
