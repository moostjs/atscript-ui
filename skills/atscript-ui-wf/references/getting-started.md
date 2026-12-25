# Set up a workflow

In an app with Vite where a form works ([getting-started.md of `atscript-ui`](../../atscript-ui/references/getting-started.md)). The server runs inside the dev server of the app. The form, the workflow class and the page are in [SKILL.md](../SKILL.md#smallest-workflow).

```bash
npm install @atscript/vue-wf   # or @atscript/react-wf
npm install @atscript/moost-wf @atscript/ui-fns moost @moostjs/event-http @moostjs/event-wf
npm install -D @moostjs/vite
```

- `atscript.config.js`: add `wfPlugin()` of `@atscript/moost-wf/plugin`; for functions in types `uiFnsPlugin()`, for a store in a database `dbPlugin()`.
- `vite.config.ts`: `moostVite({ entry: "/src/server/main.ts", middleware: true, prefix: "/api" })` of `@moostjs/vite`.
- `@atscript/moost-wf` is ESM only: a server without a bundler needs `"type": "module"`.
- The `tsconfig` that covers the server:

```json
{
  "compilerOptions": {
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "erasableSyntaxOnly": false,
    "types": ["vite/client", "node"]
  }
}
```

The Vite templates have `erasableSyntaxOnly: true`, and `constructor(private wf: MoostWf)` then fails with TS1294.

```ts
// src/server/wf.controller.ts
import { createAsHttpOutlet, handleAsOutletRequest } from "@atscript/moost-wf";
import { Post } from "@moostjs/event-http";
import { HandleStateStrategy, MoostWf, WfStateStoreMemory } from "@moostjs/event-wf";
import { Controller } from "moost";

const wfState = new HandleStateStrategy({
  store: new WfStateStoreMemory(), // development only: empty after a restart
  defaultTtl: 60 * 60_000, // a run waits for an hour
});

@Controller("api")
export class WfController {
  constructor(private wf: MoostWf) {}

  @Post("wf")
  handle() {
    return handleAsOutletRequest(
      { allow: ["orders/checkout"], state: wfState, outlets: [createAsHttpOutlet()] },
      this.wf,
    );
  }
}
```

```ts
// src/server/main.ts
import { MoostHttp } from "@moostjs/event-http";
import { MoostWf } from "@moostjs/event-wf";
import { Moost } from "moost";
import { CheckoutWorkflow } from "./checkout.workflow";
import { WfController } from "./wf.controller";

const app = new Moost();
const http = app.adapter(new MoostHttp());
app.adapter(new MoostWf());
app.registerControllers(WfController, CheckoutWorkflow);
await app.init();
await http.listen(3000);
```

With `new Moost({ globalPrefix: "api" })`, as in a server for tables: `@Controller()` without `"api"`, and the workflow is `api/orders/checkout` in `allow` and in `name`.

Before going live: a store that survives a restart ([state.md](state.md)), `beforeResume` ([server.md](server.md#the-endpoint)).

## On the wire

```
POST /api/wf  {"wfid":"orders/checkout"}                               start (+ "input":{"formData":{…}} for start data)
201  {"inputRequired":{"payload":{…form…},"transport":"http","context":{…}},"wfs":"default.4f1c…"}
POST /api/wf  {"wfs":"…","input":{"formData":{…}}}                      submit
POST /api/wf  {"wfs":"…","input":{"action":"back"}}                     action; with data also "formData"
POST /api/wf  {"wfid":"orders/checkout","wfs":"…"}                      resume, never with input
201  {"finished":true,"message":{…},"next":{…},"data":{…}}              end; the token is dead then
201  {"sent":true}                                                      goes on elsewhere, by email for example
201  {"error":"…","resendInput":false,"wfs":"…"}                        a step failed and can run again
410  {"code":"WF_EXPIRED","message":"…"}                                the run cannot go on
```

Errors of fields are in `inputRequired.context.errors`, by path.
