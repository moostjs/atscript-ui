import { TableController } from "@atscript/moost-db";
import { Authenticate } from "@moostjs/event-http";
import { ArbacAuthorize, ArbacResource } from "@aooth/arbac-moost";
import { salesTable } from "../db";
import type { SalesTable } from "../schemas/sales.as";
import { SessionGuard } from "../auth/session.guard";
import { DemoArbacDbController } from "../auth/arbac-db.controller";

/** Sales of two years, for a table with totals. */
@Authenticate(SessionGuard)
@ArbacAuthorize()
@ArbacResource("sales")
@TableController(salesTable, "db/tables/sales")
export class SalesController extends DemoArbacDbController<typeof SalesTable> {}
