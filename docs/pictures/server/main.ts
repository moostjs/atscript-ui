import { createAdapter } from "@atscript/db-sqlite";
import { syncSchema } from "@atscript/db/sync";
import { AsDbController, TableController } from "@atscript/moost-db";
import { MoostHttp } from "@moostjs/event-http";
import { Moost } from "moost";
import { Customer } from "../shop/customer.as";
import { Order } from "../shop/order.as";
import { Sale } from "../shop/sale.as";
import * as data from "./data";

const db = createAdapter(":memory:");
const customers = db.getTable(Customer);
const orders = db.getTable(Order);
const sales = db.getTable(Sale);

@TableController(customers, "customers")
class CustomersController extends AsDbController<typeof Customer> {}

@TableController(orders, "orders")
class OrdersController extends AsDbController<typeof Order> {}

@TableController(sales, "sales")
class SalesController extends AsDbController<typeof Sale> {}

await syncSchema(db, [Customer, Order, Sale]);
await customers.insertMany(data.customers);
await orders.insertMany(data.orders);
await sales.insertMany(data.sales);

const silent = () => {};
const app = new Moost({
  globalPrefix: "api",
  logger: { ...console, log: silent, info: silent, debug: silent },
});
const http = app.adapter(new MoostHttp());
app.registerControllers(CustomersController, OrdersController, SalesController);
await app.init();
await http.listen(3000);
