---
name: atscript-ui-wf
description: >-
  Workflows of several forms led by a Moost server (checkout, approval, wizard),
  with `@atscript/vue-wf` or `@atscript/react-wf` on the page and
  `@atscript/moost-wf` on the server. Use for `<AsWfForm>`, `<AsWfRoot>`,
  `<AsWfFinish>`, `useWfForm`, `useWfFormState`; `@Workflow` /
  `@WorkflowSchema` / `@Step` with `@WfInput`, `@WfAction`, `useAtscriptWf`,
  `requireInput`; `handleAsOutletRequest`, `createAsHttpOutlet`; `finishWf`,
  `abortWf`, finish screens, redirects, `navigate`; `@wf.context.pass`,
  `@wf.action.withData`, `@wf.store.fromContext`; `AsWfStore`,
  `HandleStateStrategy`, `EncapsulatedStateStrategy`; email links, `outletEmail`,
  `initialToken`, `persistToken`, `onLinkUsed`, `?wfs=`; `410 WF_EXPIRED`,
  `WF_FORBIDDEN`, runs that start over. Out of scope: single forms
  (`atscript-ui-forms`), tables (`atscript-ui-tables`), styles
  (`atscript-ui-styles`), ready sign-in and invitation workflows (Aooth), the
  engine itself (`moostjs`).
---

# atscript-ui-wf

The server decides which form comes next, checks each answer and keeps the state. The page shows one component from the first form to the end. For one form that saves one record take a plain form.

**Run**: one user going through a workflow. **Token** (`wfs`): stands for the waiting run; whoever has it can go on. **Context**: the data of the run; the page sees only the keys that a form names.

The app's `package.json` decides the client: `@atscript/react-*` or `react` → read [react.md](references/react.md) too; `@atscript/vue-*` or `vue` → skip it. The server is the same for both.

## Smallest workflow

Set-up, endpoint and `main.ts`: [getting-started.md](references/getting-started.md).

```atscript
// src/orders/checkout.as
@meta.label 'Where should it go?'
@ui.form.submit.text 'Order'
export interface AddressForm {
    @meta.label 'City'
    @meta.required 'Enter the city'
    city: string

    @meta.label 'Zip code'
    @expect.pattern '^[0-9]{5}$', '', 'Enter 5 digits'
    zip: string
}
```

```ts
// src/server/checkout.workflow.ts
import { finishWf, WfInput } from "@atscript/moost-wf";
import { Step, Workflow, WorkflowParam, WorkflowSchema } from "@moostjs/event-wf";
import { Controller } from "moost";
import { AddressForm } from "../orders/checkout.as"; // a value import, not `import type`

interface CheckoutContext {
  address?: AddressForm;
}

@Controller("orders")
export class CheckoutWorkflow {
  @Workflow("checkout")
  @WorkflowSchema<CheckoutContext>(["address", "place"])
  checkout() {} // stays empty

  @Step("address")
  address(@WfInput() input: AddressForm, @WorkflowParam("context") ctx: CheckoutContext) {
    ctx.address = input; // runs with a valid answer only
  }

  @Step("place")
  place(@WorkflowParam("context") ctx: CheckoutContext) {
    finishWf({ message: { level: "success", text: `On its way to ${ctx.address!.city}.` } });
  }
}
```

Vue:

```vue
<script setup lang="ts">
import { createDefaultTypes } from "@atscript/vue-form";
import { AsWfForm } from "@atscript/vue-wf";

const types = createDefaultTypes();
</script>

<template>
  <AsWfForm path="/api/wf" name="orders/checkout" :types="types" persist-token="session" />
</template>
```

React:

```tsx
import { createDefaultTypes } from "@atscript/react-form";
import { AsWfForm } from "@atscript/react-wf";

const types = createDefaultTypes();

export function Checkout() {
  return <AsWfForm path="/api/wf" name="orders/checkout" types={types} persistToken="session" />;
}
```

## Rules

| #   | Rule                                                                                                                                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **`finishWf()` and `abortWf()` set the answer, they do not stop the run.** The steps after them still run: a refused check would go on to the payment. End early with a flag and `{ break: (ctx) => !!ctx.stopped }` right after the step.                                            |
| 2   | **State encrypted in the token (`EncapsulatedStateStrategy`) is not for sign-in, codes, passwords or payments.** A client can send an old token again, also after the end, and counters in the context protect nothing. Use `HandleStateStrategy` with a store. When in doubt, store. |
| 3   | **Every strategy gets a `defaultTtl`** (without it a state never expires), every `HandleStateStrategy` `hashHandles: true`.                                                                                                                                                           |
| 4   | **The first step of a new run gets the start data as if the user had submitted it.** Begin with a step without `@WfInput()` that puts what it needs into the context, else a request, or a link with `input` made from the address bar, can answer a form that nobody saw.            |
| 5   | **The server checks the type, not `@ui.form.validate`.** Repeat such a rule with `throw useAtscriptWf(Form).requireInput({ errors })`. Always `throw` it; any other error ends the run.                                                                                               |
| 6   | **Who the user is, prices and "already ordered" come from your data**, never from a form or the context alone: two tabs are two runs. Check the owner in `beforeResume`.                                                                                                              |
| 7   | **The context stays on the server** except the keys that the form names with `@wf.context.pass`. These can be read in the browser.                                                                                                                                                    |
| 8   | **`allow` in the endpoint lists the workflows.** Without it a client can start every one. The name has the prefix of the controller and the `globalPrefix` of the app: `api/orders/checkout`.                                                                                         |
| 9   | **A step that sends an email needs a flag**: opening the link runs the waiting step again.                                                                                                                                                                                            |
| 10  | **By default a reload starts a new run.** `persistToken: "session"` keeps it. Never write a token into the address; take that of a link out with a `replace`.                                                                                                                         |
| 11  | **One component runs one workflow.** For another `name` or `input` give it another `key`.                                                                                                                                                                                             |
| 12  | **An own screen needs a branch for `error` without a form** (and `expired`), else it spins for ever.                                                                                                                                                                                  |

## Task → file

| Task                                                                                                                        | Read                                                |
| --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Install, compiler, tsconfig, endpoint, `main.ts`, what goes over the wire                                                   | [getting-started.md](references/getting-started.md) |
| Steps, branches, loops, end early, errors at fields, actions such as Back or Save for later, options of the endpoint, names | [server.md](references/server.md)                   |
| Show data of the run in a form, fill a field from it                                                                        | [context.md](references/context.md)                 |
| Where runs wait: strategies, `AsWfStore`, clean-up, find a run, end it from the server                                      | [state.md](references/state.md)                     |
| Wait for a link in an email, open a run from a link, survive a reload, cookie, own token storage                            | [outlets.md](references/outlets.md)                 |
| Options, events, slots, start data, retry, `410`, headers, buttons around the form, own markup                              | [client.md](references/client.md)                   |
| The same in React: names, own markup with `<AsWfRoot>`                                                                      | [react.md](references/react.md)                     |
| Messages, redirects, countdown, buttons at the end                                                                          | [finish-screens.md](references/finish-screens.md)   |
| A whole checkout with draft, way back and one order for each cart                                                           | [recipes.md](references/recipes.md)                 |
| Fields, custom inputs and slots of the step itself                                                                          | [atscript-ui-forms](../atscript-ui-forms/SKILL.md)  |

Docs: https://ui.atscript.dev/workflows/. Engine: https://moost.org/wf/ and the skill `moostjs`. Sign-in, sign-up, codes, invitations: https://aooth.moost.org has them ready and uses the same component.
