---
description: A workflow that sends a link by email and waits until somebody opens it - the steps, the endpoint, both pages, and why it is safe.
---

# Pause for an Email

A step can send an email with a link and wait until somebody opens it, for hours or days. On this page a customer asks
for the approval of an order, and a manager decides behind the link:

::: picture

```sequence
Customer | Server | Manager
Customer -> Server: 1. asks for the approval
Server -> Manager: 2. an email with a link
Server -> Customer: "a message has been sent"
~ hours or days
Manager -> Server: 3. opens the link
Server -> Manager: the form with the order
Manager -> Server: 4. approves or rejects
Server -> Manager: the end
```

1. **The customer** answers the first form on your page.
2. **The step that sends** the email pauses the run. No page and no request has to stay open.
3. **The link** has the token of the run. It goes on where it has stopped, on the page of the manager.
4. **The decision** is the answer to the second form.

:::

For a code that the user types into the same page, do not use this. Send it from an ordinary step, see
[Send a code instead of a link](https://moost.org/wf/email-links#send-a-code-instead-of-a-link).

## The forms

```atscript
// src/orders/approve.as
@meta.label 'Ask for approval'
@ui.form.submit.text 'Send to the manager'
export interface AskForm {
    @meta.label 'Order number'
    orderId: number.int

    @meta.label 'Why do we need it?'
    @meta.required 'Give a reason'
    reason: string
}

@wf.context.pass 'orderId'
@wf.context.pass 'total'
@wf.context.pass 'reason'
@ui.form.fn.title '(data, ctx) => `Approve order ${ctx.orderId} for € ${ctx.total}?`'
@ui.form.submit.text 'Approve'
export interface DecideForm {
    @ui.form.fn.value '(v, data, ctx) => `Reason: ${ctx.reason}`'
    reason: ui.paragraph

    @meta.label 'Reject'
    @ui.form.action 'reject'
    reject: ui.action
}
```

The title and the reason come from functions, so the app needs
[`installDynamicResolver()`](/forms/dynamic-fields#install-the-resolver).

## The workflow

```ts
// src/server/approve.workflow.ts
import { finishWf, useAtscriptWf, WfAction, WfInput } from "@atscript/moost-wf";
import {
  outletEmail,
  Step,
  StepTTL,
  Workflow,
  WorkflowParam,
  WorkflowSchema,
} from "@moostjs/event-wf";
import { Controller } from "moost";
import { AskForm, DecideForm } from "../orders/approve.as";
import { decideOrder, orderOf } from "./orders";
import { currentCustomer } from "./session";

interface ApproveContext {
  orderId: number;
  total: string;
  reason: string;
  linkSent?: boolean;
}

@Controller("orders")
export class ApproveWorkflow {
  @Workflow("approve")
  @WorkflowSchema<ApproveContext>(["ask", "send-link", "decide"])
  approve() {}

  @Step("ask")
  ask(@WfInput() input: AskForm, @WorkflowParam("context") ctx: ApproveContext) {
    const order = orderOf(currentCustomer(), input.orderId);
    if (!order || order.approved !== undefined) {
      throw useAtscriptWf(AskForm).requireInput({
        errors: { orderId: "You have no order with this number that waits for approval" },
      });
    }
    ctx.orderId = order.id;
    ctx.total = order.total;
    ctx.reason = input.reason;
  }

  @Step("send-link")
  @StepTTL(3 * 24 * 60 * 60_000) // the link works for three days
  sendLink(@WorkflowParam("context") ctx: ApproveContext) {
    if (ctx.linkSent) return; // the link was opened: go on // [!code highlight]
    ctx.linkSent = true; // [!code highlight]
    return outletEmail("manager@shop.example", "approve-order", { orderId: ctx.orderId }); // [!code highlight]
  }

  @Step("decide")
  decide(
    @WorkflowParam("context") ctx: ApproveContext,
    @WfAction(DecideForm) action: string | undefined,
    @WfInput({ pass: true }) _input?: DecideForm,
  ) {
    const approved = action !== "reject";
    const done = decideOrder(ctx.orderId, approved); // false when it was decided before
    const text = !done ? "This order was decided already." : approved ? "Approved." : "Rejected.";
    finishWf({ message: { level: done ? "success" : "warn", text } });
  }
}
```

`orderOf()` and `decideOrder()` are functions of your data. Take `orders.ts` and
`session.ts` of the [complete checkout](/workflows/recipes#your-data), and add to the first:

```ts fragment
export const orderOf = (customerId: number, id: number) =>
  orders.find((order) => order.customerId === customerId && order.id === id);

/** `false`: the order was decided before. */
export function decideOrder(id: number, approved: boolean) {
  const order = orders.find((one) => one.id === id);
  if (!order || order.approved !== undefined) return false;
  order.approved = approved;
  return true;
}
```

::: warning A step that sends needs a flag
Opening the link runs the waiting step **again**. Without `linkSent`, each click sends another email, and the manager
never sees the form.
:::

[`@StepTTL`](https://moost.org/wf/state#how-long-a-run-can-wait) is the life of the link, in milliseconds, and the forms behind the link do not make it longer. To give the
person more time once the link is open, call
[`renewStateToken()`](https://moost.org/wf/state#give-out-a-new-token) in a step behind it.

## The endpoint

Register the class, allow the workflow, and add the [outlet that sends](https://moost.org/wf/outlets-api#createemailoutlet-send):

```ts fragment
import { createEmailOutlet } from "@moostjs/event-wf";

const email = createEmailOutlet(async ({ target, template, context, token }) => {
  const link = `https://shop.example/approve?wfs=${encodeURIComponent(token)}`;
  await mailer.send(target, template, { ...context, link }); // your mail service
});

handleAsOutletRequest(
  {
    allow: ["orders/checkout", "orders/approve"],
    state: wfState, // stored: the link has to work in three days, and once
    outlets: [createAsHttpOutlet(), email],
    // beforeResume as before: it ties a checkout to its customer
  },
  this.wf,
);
```

While developing, print the link instead of sending it.

## The page that asks

After the email the run goes on elsewhere. For this page it is over: the server answers `{ sent: true }`, without a
token, and the page says that [a message has been sent](/workflows/finish-screens#goes-on-elsewhere). Here somebody else
gets it, so say that in your own words:

::: vue

```vue
<!-- src/pages/ask-approval.vue -->
<script setup lang="ts">
import { AsWfForm } from "@atscript/vue-wf";
import { createDefaultTypes } from "@atscript/vue-form";

const types = createDefaultTypes();
</script>

<template>
  <AsWfForm path="/api/wf" name="orders/approve" :types="types">
    <template #wf.finished>
      <p role="status">We have asked the manager. You get an email with the answer.</p>
    </template>
  </AsWfForm>
</template>
```

:::

::: react

```tsx
// src/pages/ask-approval.tsx
import { AsWfForm } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";

const types = createDefaultTypes();

export function AskApproval() {
  return (
    <AsWfForm
      path="/api/wf"
      name="orders/approve"
      types={types}
      renderWfFinished={() => (
        <p role="status">We have asked the manager. You get an email with the answer.</p>
      )}
    />
  );
}
```

:::

This page cannot send the email again or see whether the link was opened: its token is dead. Start a new run, or
[ask your own data](https://moost.org/wf/email-links#the-page-that-waits).

## The page of the link

It hands the token to the form, and the run goes on. The example reads the address with [Vue Router](https://router.vuejs.org) or
[React Router](https://reactrouter.com):

::: vue

```vue
<!-- src/pages/approve.vue -->
<script setup lang="ts">
import { AsWfForm } from "@atscript/vue-wf";
import { createDefaultTypes } from "@atscript/vue-form";
import { useRoute } from "vue-router";

const types = createDefaultTypes();
const { wfs } = useRoute().query;
const link = typeof wfs === "string" ? wfs : undefined;
</script>

<template>
  <p v-if="!link">Please open the link in your email.</p>
  <AsWfForm v-else path="/api/wf" name="orders/approve" :types="types" :initial-token="link">
    <template #wf.error="{ expired }">
      <p role="alert">
        {{
          expired ? "This link has expired or was used." : "That did not work. Please try again."
        }}
      </p>
    </template>
  </AsWfForm>
</template>
```

:::

::: react

```tsx
// src/pages/approve.tsx
import { AsWfForm } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";
import { useSearchParams } from "react-router";

const types = createDefaultTypes();

export function Approve() {
  const link = useSearchParams()[0].get("wfs");
  if (!link) return <p>Please open the link in your email.</p>;
  return (
    <AsWfForm
      path="/api/wf"
      name="orders/approve"
      types={types}
      initialToken={link}
      renderWfError={({ expired }) => (
        <p role="alert">
          {expired ? "This link has expired or was used." : "That did not work. Please try again."}
        </p>
      )}
    />
  );
}
```

:::

The page has an error screen of its own because the built-in one offers "Start over". Behind a dead link that starts a
**new** run, and the manager would see the form of the customer.

To take the token out of the address, see [Links and Reloads](/workflows/reloads#the-address-of-the-page).

## Why it is safe

- **Only the mailbox can decide.** The link has a token of its own. The page that asked gets none, and its old one
  answers `410`.
- **The address comes from your data.** If the form asked for it, customers could approve their own orders.
- **Opening the link changes nothing.** Mail programs and scanners open links. The order changes when the form is sent.
- **A run is not the only way.** Somebody can ask twice and get two links. So `decideOrder()` looks at the order, not at
  the context.
- **Somebody can ask very often.** Limit it, or your server floods a mailbox.

## How resume works on the wire {#how-resume-works-on-the-wire}

The page sends the name and the token of the link. With a token the server resumes that run and ignores the name:

```
POST /api/wf   {"wfid":"orders/approve","wfs":"default.9b2e…"}
201  {"inputRequired":{…the form…},"wfs":"default.9b2e…"}
```

A stored run keeps its token from form to form. It changes when the run goes out by email, or when a step calls
`renewStateToken()`. `<AsWfForm>` takes the token of each answer, so there is nothing to do. All cases are in
[Token rules](https://wooks.moost.org/wf/tokens#when-the-token-changes).

## Other ways out

- **SMS, a chat, a webhook**: write [an outlet of your own](https://moost.org/wf/email-links#another-channel).

  ::: danger Set `tokenDelivery: "out-of-band"`
  By default the token goes to the browser that made the request. The person who asks could then act in the place of the
  person who is asked.
  :::

  Return `{ response: { sent: true } }` from `deliver()`, with a `message` if the page should say something of its own.
  Without a response the answer is `{ waiting: true }`. The page takes both as
  [a run that goes on elsewhere](/workflows/finish-screens#goes-on-elsewhere).

- **A link without a first form**: your server starts the run itself and gets the token, with
  [`wf.mint()`](https://moost.org/wf/email-links#send-a-link-from-the-server).
- **A route that only starts and one that only resumes**:
  [Start in one place, resume in another](https://moost.org/wf/access#start-in-one-place-resume-in-another).

## Next steps

- [Store Runs in Your Database](/workflows/store): a link that works for days needs it.
- [Finish Screens](/workflows/finish-screens): what the manager sees at the end.
