import { EncapsulatedStateStrategy } from "@moostjs/event-wf";
import { createHttpApp } from "@wooksjs/event-http";
import { createWfApp } from "@wooksjs/event-wf";
import { expect, it } from "vite-plus/test";

import { handleAsOutletRequest } from "../handle";

it("a run whose outlet gives no response is not marked as finished", async () => {
  const http = createHttpApp();
  const wf = createWfApp<Record<string, unknown>>();
  wf.step("queue", {
    handler: () => ({ inputRequired: { outlet: "queue", payload: {} } }),
  });
  wf.flow("queued", ["queue"]);
  http.post("/wf", () =>
    handleAsOutletRequest(
      {
        state: new EncapsulatedStateStrategy({ secret: Buffer.alloc(32, 1) }),
        outlets: [{ name: "queue", tokenDelivery: "out-of-band", deliver: async () => {} }],
        token: { read: ["body"], write: "body", name: "wfs" },
      },
      {
        start: (schemaId, context, opts) => wf.start(schemaId, context as never, opts as never),
        resume: (s, opts) => wf.resume(s as never, opts as never),
        resolveSchemaId: (id, opts) => wf.resolveSchemaId(id, opts as never),
      },
    ),
  );
  const res = (await http.request("/wf", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wfid: "queued" }),
  }))!;
  expect(await res.json()).toEqual({ waiting: true });
});
