import { TableController } from "@atscript/moost-db";
import { Authenticate } from "@moostjs/event-http";
import { ArbacAuthorize, ArbacResource } from "@aooth/arbac-moost";
import { reviewsTable } from "../db";
import type { ReviewsTable } from "../schemas/reviews.as";
import { SessionGuard } from "../auth/session.guard";
import { DemoArbacDbController } from "../auth/arbac-db.controller";

/** Reviews of orders, with the month as a text. */
@Authenticate(SessionGuard)
@ArbacAuthorize()
@ArbacResource("reviews")
@TableController(reviewsTable, "db/tables/reviews")
export class ReviewsController extends DemoArbacDbController<typeof ReviewsTable> {}
