import { TableController } from "@atscript/moost-db";
import { Authenticate } from "@moostjs/event-http";
import { ArbacAuthorize, ArbacResource } from "@aooth/arbac-moost";
import { paymentsTable } from "../db";
import type { PaymentsTable } from "../schemas/payments.as";
import { SessionGuard } from "../auth/session.guard";
import { DemoArbacDbController } from "../auth/arbac-db.controller";

/** Payments: amounts stored in the smallest unit of their currency. */
@Authenticate(SessionGuard)
@ArbacAuthorize()
@ArbacResource("payments")
@TableController(paymentsTable, "db/tables/payments")
export class PaymentsController extends DemoArbacDbController<typeof PaymentsTable> {}
