import { createAdapter } from "@atscript/db-sqlite";
import { syncSchema } from "@atscript/db/sync";
import {
  AsDbController,
  DbAction,
  DbActionID,
  DbActionIDs,
  InputForm,
  perRow,
  TableController,
} from "@atscript/moost-db";
import { AsPresetEntry, AsPresetsController } from "@atscript/moost-ui-presets";
import { MoostHttp, Post } from "@moostjs/event-http";
import { Moost } from "moost";
import { Customer, DocsCustomer } from "../shop/customer.as";
import { Postpone } from "../shop/forms.as";
import { Month } from "../shop/month.as";
import { Order } from "../shop/order.as";
import { Sale } from "../shop/sale.as";
import * as data from "./data";

const db = createAdapter(":memory:");
const customers = db.getTable(Customer);
const docsCustomers = db.getTable(DocsCustomer);
const orders = db.getTable(Order);
const sales = db.getTable(Sale);
const months = db.getTable(Month);
const presets = db.getTable(AsPresetEntry);

@TableController(customers, "customers")
class CustomersController extends AsDbController<typeof Customer> {}

@TableController(docsCustomers, "docs/customers")
class DocsCustomersController extends AsDbController<typeof DocsCustomer> {}

@TableController(orders, "orders")
class OrdersController extends AsDbController<typeof Order> {
  // The pictures only show the buttons: nothing is ever run.
  @Post("actions/ship")
  @DbAction<typeof Order, ["id", "status"]>("ship", {
    label: "Ship",
    icon: "i-as-check",
    intent: "positive",
    default: true,
    requiredFields: ["id", "status"],
    disabled: perRow((order) => order.status === "shipped" && "Already shipped"),
  })
  ship(@DbActionID() id: { id: number }) {
    return { ok: true, ...id };
  }

  @Post("actions/print")
  @DbAction("print", { label: "Print the invoice", icon: "i-as-arrow-down" })
  print(@DbActionID() id: { id: number }) {
    return { ok: true, ...id };
  }

  @Post("actions/remind")
  @DbAction("remind", {
    label: "Send a reminder",
    icon: "i-as-arrow-up",
    default: true,
    queryTarget: { maxRows: 1000 },
  })
  remind(@DbActionIDs() ids: { id: number }[]) {
    return { ok: true, count: ids.length };
  }
}

/** The saved views of one user. */
@TableController(presets, "presets")
class PresetsController extends AsPresetsController {
  protected async getCurrentUser() {
    return "mila";
  }
}

@TableController(sales, "sales")
class SalesController extends AsDbController<typeof Sale> {}

@TableController(months, "months")
class MonthsController extends AsDbController<typeof Month> {}

// The table of the page "What Is Atscript UI", made of the type that stands there.
const { types } = await import("../from-docs/index");
const small = createAdapter(":memory:");
const OrderOfGuide = await types["guide/what#Order"]();
const ordersOfGuide = small.getTable(OrderOfGuide);

@TableController(ordersOfGuide, "guide/orders")
class OrdersOfGuideController extends AsDbController<typeof OrderOfGuide> {
  @Post("actions/postpone")
  @DbAction("postpone", { label: "Postpone", icon: "i-as-refresh" })
  postpone(@DbActionID() id: { id: number }, @InputForm(Postpone) _input: Postpone) {
    return { ok: true, ...id };
  }
}

await syncSchema(db, [Customer, DocsCustomer, Order, Sale, Month, AsPresetEntry]);
await syncSchema(small, [OrderOfGuide]);
await ordersOfGuide.insertMany(
  data.orders.map(({ id, total, status, due }) => ({ id, total, status, due })),
);
await customers.insertMany(data.customers);
await docsCustomers.insertMany(data.customers.map(({ id, name, city }) => ({ id, name, city })));
await orders.insertMany(data.orders);
await sales.insertMany(data.sales);
await months.insertMany(data.months);
await presets.insertOne(data.savedView);

const silent = () => {};
const app = new Moost({
  globalPrefix: "api",
  logger: { ...console, log: silent, info: silent, debug: silent },
});
const http = app.adapter(new MoostHttp());
app.registerControllers(
  PresetsController,
  DocsCustomersController,
  OrdersOfGuideController,
  CustomersController,
  OrdersController,
  SalesController,
  MonthsController,
);
await app.init();
await http.listen(3000);
