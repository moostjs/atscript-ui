import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DbSpace } from "@atscript/db";
import { createAdapter, SqliteAdapter } from "@atscript/db-sqlite";
import { AsPresetEntry } from "@atscript/moost-ui-presets";
import { UsersTable } from "./schemas/users.as";
import { RolesTable } from "./schemas/roles.as";
import { CategoriesTable } from "./schemas/categories.as";
import { ProductsTable } from "./schemas/products.as";
import { CustomersTable } from "./schemas/customers.as";
import { OrdersTable } from "./schemas/orders.as";
import { AuditLogTable } from "./schemas/audit-log.as";
import { TasksTable } from "./schemas/tasks.as";
import { TaskBoardView } from "./schemas/task-board.as";
import { AttributeValuesTable } from "./schemas/attribute-values.as";
import { CitiesTable } from "./schemas/cities.as";
import { OfficesTable } from "./schemas/offices.as";
import { PaymentsTable } from "./schemas/payments.as";
import { ReviewsTable } from "./schemas/reviews.as";
import { SalesTable } from "./schemas/sales.as";
import { WfStateRow } from "./schemas/wf-state.as";
import { NodeSqliteDriver } from "./node-sqlite-driver";
import { ONLINE } from "../online";

const DB_PATH = process.env.DEMO_DB_PATH ?? ".data/demo.db";
// A fresh checkout has no `.data/` until `db:setup` runs; the specs import this module first.
mkdirSync(dirname(DB_PATH), { recursive: true });
export const db =
  ONLINE || process.env.DEMO_SQLITE === "node" ? nodeSpace() : createAdapter(DB_PATH);

/** The database without a native addon. */
function nodeSpace(): DbSpace {
  const driver = new NodeSqliteDriver(DB_PATH);
  // 32 MB in pages of 4 KB: then a write fails, before visitors fill the disk or the memory.
  if (ONLINE) driver.exec("PRAGMA max_page_count = 8192");
  return new DbSpace(() => new SqliteAdapter(driver), { onClose: () => driver.close() });
}

export const usersTable = db.getTable(UsersTable);
export const rolesTable = db.getTable(RolesTable);
export const categoriesTable = db.getTable(CategoriesTable);
export const productsTable = db.getTable(ProductsTable);
export const customersTable = db.getTable(CustomersTable);
export const ordersTable = db.getTable(OrdersTable);
export const auditLogTable = db.getTable(AuditLogTable);
export const tasksTable = db.getTable(TasksTable);
export const taskBoardView = db.getView(TaskBoardView);
export const attributeValuesTable = db.getTable(AttributeValuesTable);
export const citiesTable = db.getTable(CitiesTable);
export const officesTable = db.getTable(OfficesTable);
export const paymentsTable = db.getTable(PaymentsTable);
export const reviewsTable = db.getTable(ReviewsTable);
export const salesTable = db.getTable(SalesTable);
export const presetsTable = db.getTable(AsPresetEntry);
export const wfStateTable = db.getTable(WfStateRow);
