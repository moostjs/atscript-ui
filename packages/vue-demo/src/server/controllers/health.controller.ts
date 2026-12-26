import { Controller } from "moost";
import { Get } from "@moostjs/event-http";

/** Whether the server runs: `GET /api/health`, without a session. */
@Controller("health")
export class HealthController {
  @Get("")
  health() {
    return { ok: true };
  }
}
