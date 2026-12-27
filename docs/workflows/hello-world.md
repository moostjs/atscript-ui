---
description: A checkout with two steps, server and page, in ten minutes - install, describe the form, write the steps, open the endpoint, show it.
---

# Workflows Quick Start

You build a checkout with two steps: the server asks for an address, then places the order. It takes about ten
minutes.

You need an app with Vite in which a form works. The [Quick Start](/guide/quick-start) gets you there. The server
runs inside the dev server of that app, so there is one command and one port.

## 1. Install

::: vue

```bash
npm install @atscript/vue-wf @atscript/moost-wf @atscript/ui-fns @atscript/db moost @moostjs/event-http @moostjs/event-wf
npm install -D @moostjs/vite
```

:::

::: react

```bash
npm install @atscript/react-wf @atscript/moost-wf @atscript/ui-fns @atscript/db moost @moostjs/event-http @moostjs/event-wf
npm install -D @moostjs/vite
```

:::

The compiler gets the plugin for `@wf.*`, and two more for later pages: functions in a type (`@ui.form.fn.*`) and tables
in the database (`@db.*`).

```js
// atscript.config.js
import dbPlugin from "@atscript/db/plugin";
import wfPlugin from "@atscript/moost-wf/plugin";
import ts from "@atscript/typescript";
import uiFnsPlugin from "@atscript/ui-fns/plugin";
import uiPlugin from "@atscript/ui/plugin";

export default {
  rootDir: "src",
  plugins: [ts(), dbPlugin(), uiPlugin(), uiFnsPlugin(), wfPlugin()],
};
```

Add the server to the plugins in `vite.config.ts`. [`moostVite`](https://moost.org/webapp/vite#middleware-mode) runs it in the dev server, and it answers everything below `/api`:

```ts fragment
import { moostVite } from "@moostjs/vite";

plugins: [
  // …
  moostVite({ entry: "/src/server/main.ts", middleware: true, prefix: "/api" }),
];
```

The server uses decorators, parameters such as `private wf: MoostWf` in a constructor, and the types of Node.js. Allow
them in the `tsconfig` that covers `src`, here `tsconfig.app.json`:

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

## 2. The form

The page shows it, and the server checks the answer with the same type:

```atscript
// src/orders/checkout.as
@meta.label 'Where should it go?'
@ui.form.submit.text 'Order'
export interface AddressForm {
    @meta.label 'Street'
    @meta.required 'Enter the street'
    street: string

    @meta.label 'City'
    @meta.required 'Enter the city'
    city: string

    @meta.label 'Zip code'
    @expect.pattern '^[0-9]{5}$', '', 'Enter 5 digits'
    zip: string
}
```

## 3. The workflow

```ts
// src/server/checkout.workflow.ts
import { finishWf, WfInput } from "@atscript/moost-wf";
import { Step, Workflow, WorkflowParam, WorkflowSchema } from "@moostjs/event-wf";
import { Controller } from "moost";
import { AddressForm } from "../orders/checkout.as";

interface CheckoutContext {
  address?: AddressForm;
}

@Controller("orders")
export class CheckoutWorkflow {
  @Workflow("checkout")
  @WorkflowSchema<CheckoutContext>(["address", "place"])
  checkout() {}

  @Step("address")
  address(@WfInput() input: AddressForm, @WorkflowParam("context") ctx: CheckoutContext) {
    ctx.address = input;
  }

  @Step("place")
  place(@WorkflowParam("context") ctx: CheckoutContext) {
    finishWf({
      message: { level: "success", text: `Thank you! It is on its way to ${ctx.address!.city}.` },
    });
  }
}
```

`@WfInput()` asks for the form of its type. The body of `address` runs only when a valid answer is there. What the
next steps need goes into the context.

`@Controller`, `@Workflow`, `@WorkflowSchema` and `@Step` come from Moost: the class is a [controller](https://moost.org/moost/controllers), a method
with `@Step` [one piece of work](https://moost.org/wf/steps), and the [schema](https://moost.org/wf/schemas) says in which order the steps run.

## 4. The endpoint

```ts
// src/server/wf.controller.ts
import { createAsHttpOutlet, handleAsOutletRequest } from "@atscript/moost-wf";
import { Post } from "@moostjs/event-http";
import { HandleStateStrategy, MoostWf, WfStateStoreMemory } from "@moostjs/event-wf";
import { Controller } from "moost";

const wfState = new HandleStateStrategy({
  store: new WfStateStoreMemory(), // for development: lost when the server restarts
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

`HandleStateStrategy` [keeps a waiting run](https://moost.org/wf/state) on the server. More about the start of an app: [Startup](https://moost.org/moost/app-init).

Do you have a server already, with `globalPrefix: "api"`? Then write `@Controller()` in place of
`@Controller("api")`, and the name of the workflow is
[`api/orders/checkout`](/workflows/server-authoring#the-name-of-a-workflow).

## 5. The page

::: vue

```vue
<!-- src/pages/checkout.vue -->
<script setup lang="ts">
import { AsWfForm } from "@atscript/vue-wf";
import { createDefaultTypes } from "@atscript/vue-form";

const types = createDefaultTypes();
</script>

<template>
  <AsWfForm path="/api/wf" name="orders/checkout" :types="types" />
</template>
```

:::

::: react

```tsx
// src/pages/checkout.tsx
import { AsWfForm } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";

const types = createDefaultTypes();

export function Checkout() {
  return <AsWfForm path="/api/wf" name="orders/checkout" types={types} />;
}
```

:::

Show it in your `App` component, run `npx asc` for the types, start `npm run dev` and open the page. Then try it:

::: picture
![First the form "Where should it go?" with the zip code 1011 and the message "Enter 5 digits". Then the message "Thank you! It is on its way to Berlin."](/pictures/workflow-first.webp)

1. **A zip code of four digits** is refused, by the page at once, and by the server for a client that skips the page.
2. **A valid address** ends the run with the message.

:::

## What goes over the wire

```
POST /api/wf   {"wfid":"orders/checkout"}
201  {"inputRequired":{"payload":{…the form…},"transport":"http","context":{}},"wfs":"default.4f1c…"}

POST /api/wf   {"wfs":"default.4f1c…","input":{"formData":{"street":"1 Main St","city":"Berlin","zip":"10115"}}}
201  {"finished":true,"message":{"level":"success","text":"Thank you! It is on its way to Berlin."}}
```

`wfs` is the token of the waiting run. After the end it is worth nothing: the same request again answers `410`.

## Next steps

- [Write the Workflow](/workflows/server-authoring): branches, an early end, the options of the endpoint.
- [Form Input & Errors](/workflows/form-input): refuse an answer that the type cannot judge.
- [Choose Where the State Lives](/workflows/state-persistence): before you go live.
