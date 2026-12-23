---
outline: deep
---

# Hello World

A two-step workflow end-to-end: the server asks for a name, then
returns a greeting. Demonstrates the full round-trip without any of
the production-flow noise (auth, DB, MFA).

## Install

You need an app with Vite in which a form works already: the
[Quick Start](/guide/quick-start) gets you there. The server runs inside its dev
server, so there is one command to start and one port.

::: vue

```bash
pnpm add @atscript/vue-wf @atscript/moost-wf moost @moostjs/event-http @moostjs/event-wf
pnpm add -D @moostjs/vite
```

:::

::: react

```bash
pnpm add @atscript/react-wf @atscript/moost-wf moost @moostjs/event-http @moostjs/event-wf
pnpm add -D @moostjs/vite
```

:::

The `.as` compiler gets one more plugin, for the annotations of workflows
(`@wf.*`):

```js
// atscript.config.js
import dbPlugin from "@atscript/db/plugin";
import wfPlugin from "@atscript/moost-wf/plugin";
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";
import uiFnsPlugin from "@atscript/ui-fns/plugin";

export default {
  plugins: [ts(), dbPlugin(), uiPlugin(), uiFnsPlugin(), wfPlugin()],
};
```

`moostVite` runs the server in the dev server. What goes to `/wf` is for it, the
rest is your app. Add it to the plugins you have:

```ts fragment
// vite.config.ts
import { moostVite } from "@moostjs/vite";

plugins: [
  // …
  moostVite({ entry: "/src/server/main.ts", middleware: true, prefix: "/wf" }),
];
```

The server uses decorators, so the `tsconfig` that covers `src` turns them on:

```json
{
  "compilerOptions": {
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true
  }
}
```

## 1. Define the form types

`src/hello.as` — shared between server and client; the
server validates the input with it, the client renders it.

```atscript
@meta.label 'Hello'
@ui.form.submit.text 'Say hi'
export interface HelloForm {
    @meta.label 'Your name'
    @ui.form.placeholder 'World'
    @meta.required 'Name is required'
    @expect.minLength 1, 'At least 1 character'
    name: string
}
```

That is the entire schema. The submit button label, the field label,
the placeholder, the required rule, the min-length validation — all
declared once, lifted out by the build, consumed by both ends.

## 2. Server: the workflow

`src/server/hello.workflow.ts`:

```ts
import { Controller } from "moost";
import { Workflow, Step, WorkflowSchema, WorkflowParam } from "@moostjs/event-wf";
import { finishWf, WfInput } from "@atscript/moost-wf";
import { HelloForm } from "../hello.as";

interface HelloCtx {
  name?: string;
}

@Controller()
export class HelloWorkflow {
  @Workflow("hello")
  @WorkflowSchema<HelloCtx>([{ id: "ask-name" }, { id: "greet" }])
  flow() {}

  @Step("ask-name")
  ask(@WfInput() input: HelloForm, @WorkflowParam("context") ctx: HelloCtx) {
    ctx.name = input.name;
  }

  @Step("greet")
  greet(@WorkflowParam("context") ctx: HelloCtx) {
    finishWf({ data: { message: `Hello, ${ctx.name}!` } });
  }
}
```

`@WfInput()` asks for the form of its parameter's type. Without an input, or with
one that is not valid, the workflow pauses there and the client gets the form; the
body of the step runs with valid input only. The other ways to receive input are in
[Form Input & Validation](/workflows/form-input).

### Mount the workflow on a Moost app

`src/server/main.ts`:

```ts
import { Controller, Moost } from "moost";
import { MoostHttp, Post } from "@moostjs/event-http";
import { MoostWf, EncapsulatedStateStrategy } from "@moostjs/event-wf";
import { createAsHttpOutlet, handleAsOutletRequest } from "@atscript/moost-wf";
import { HelloWorkflow } from "./hello.workflow";

@Controller()
class WfController {
  constructor(private readonly wf: MoostWf) {}

  @Post("wf")
  handle() {
    return handleAsOutletRequest(
      {
        allow: ["hello"],
        state: new EncapsulatedStateStrategy({
          secret: Buffer.from(process.env.WF_SECRET!, "hex"),
        }),
        outlets: [createAsHttpOutlet()],
        token: { read: ["body"], write: "body", name: "wfs" },
      },
      this.wf,
    );
  }
}

const app = new Moost();
void app.adapter(new MoostHttp()).listen(3000);
app.adapter(new MoostWf());
app.registerControllers(WfController, HelloWorkflow);
void app.init();
```

The HTTP controller forwards every `POST /wf` to the workflow engine
via `handleAsOutletRequest` — a thin wrapper around
`handleWfOutletRequest` that supplies the `finished: true` marker
`<AsWfForm>` reads, so step handlers can return plain domain data via
`finishWf({ data })`. The wrapper reads the body, routes to start vs
resume, runs the matched step, and serializes the outlet response. We use
`EncapsulatedStateStrategy` here: the state token
is an encrypted, self-contained blob; no DB needed. See
[State Persistence](/workflows/state-persistence) for the durable
option.

## 3. Client: mount the form

::: vue

`src/hello-view.vue`, rendered anywhere in your app:

```vue
<script setup lang="ts">
import { ref } from "vue";
import { AsWfForm, type WfFinished } from "@atscript/vue-wf";
import { createDefaultTypes } from "@atscript/vue-form";

const types = createDefaultTypes();
const greeting = ref<string | null>(null);

function onFinished(response: unknown) {
  greeting.value = (response as WfFinished<{ message: string }>).data!.message;
}
</script>

<template>
  <div v-if="greeting">{{ greeting }}</div>
  <AsWfForm v-else path="/wf" name="hello" :types="types" @finished="onFinished" />
</template>
```

:::

::: react

`src/hello.tsx`, rendered anywhere in your app:

```tsx
import { AsWfForm, type WfFinished } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";
import { useState } from "react";

const types = createDefaultTypes();

export function Hello() {
  const [greeting, setGreeting] = useState<string>();
  if (greeting) return <p>{greeting}</p>;
  return (
    <AsWfForm
      path="/wf"
      name="hello"
      types={types}
      onFinished={(response) =>
        setGreeting((response as WfFinished<{ message: string }>).data!.message)
      }
    />
  );
}
```

:::

The server needs a key of 32 bytes for the state token. Start both, and open the
page:

```bash
WF_SECRET=$(openssl rand -hex 32) npx vite
```

`<AsWfForm>` posts `{ wfid: "hello" }` when it appears, the server
answers with `HelloForm`, the client renders it, the user submits,
the server answers `{ finished: true, data }`, and the page gets that answer.

## The round-trip, traced

The wire conversation, abbreviated:

```http
POST /wf
{ "wfid": "hello" }
```

→

```json
{
  "inputRequired": {
    "payload": { "$v": 2, "id": "HelloForm", "type": "…the serialized HelloForm…" },
    "transport": "http",
    "context": {}
  },
  "wfs": "<state-token>"
}
```

Client deserializes `payload` back into a runtime atscript type,
builds a `FormDef`, renders the form. User types `World`, submits:

```http
POST /wf
{ "wfs": "<state-token>", "input": { "formData": { "name": "World" } } }
```

→

```json
{
  "finished": true,
  "data": { "message": "Hello, World!" }
}
```

The state token (`wfs`) is the entire workflow state in encrypted
form. Lose it and the flow is gone — but with `EncapsulatedStateStrategy`
there is no server-side row to clean up either.

## Next steps

- [Server-Side Authoring](/workflows/server-authoring) — the full
  decorator stack, branching, error returns.
- [Form Input & Validation](/workflows/form-input) — errors that re-render
  the same form.
- [Client: AsWfForm](/workflows/client) — its options, screens of
  your own, a shell of your own.
