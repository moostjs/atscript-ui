# Email links, links into a run, reloads

## Wait for a link in an email

A customer asks, a manager decides behind the link:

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
import { decideOrder, orderOf } from "./orders"; // your data
import { currentCustomer } from "./session"; // your sign-in

interface ApproveContext {
  orderId: number;
  total: string;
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
    if (!order) {
      throw useAtscriptWf(AskForm).requireInput({ errors: { orderId: "You have no such order" } });
    }
    ctx.orderId = order.id;
    ctx.total = order.total;
  }

  @Step("send-link")
  @StepTTL(3 * 24 * 60 * 60_000) // the link works for three days
  sendLink(@WorkflowParam("context") ctx: ApproveContext) {
    if (ctx.linkSent) return; // the link was opened: go on
    ctx.linkSent = true;
    return outletEmail("manager@shop.example", "approve-order", { orderId: ctx.orderId });
  }

  @Step("decide")
  decide(
    @WorkflowParam("context") ctx: ApproveContext,
    @WfAction(DecideForm) action: string | undefined,
    @WfInput({ pass: true }) _input?: DecideForm,
  ) {
    const done = decideOrder(ctx.orderId, action !== "reject"); // false: decided before
    const text = done ? "Thank you." : "This order was decided already.";
    finishWf({ message: { level: done ? "success" : "warn", text } });
  }
}
```

```atscript
// src/orders/approve.as
export interface AskForm {
    @meta.label 'Order number'
    orderId: number.int
}

@wf.context.pass 'orderId'
@wf.context.pass 'total'
@ui.form.fn.title '(data, ctx) => `Approve order ${ctx.orderId} for € ${ctx.total}?`'
@ui.form.submit.text 'Approve'
export interface DecideForm {
    @meta.label 'Reject'
    @ui.form.action 'reject'
    reject: ui.action
}
```

In the endpoint add `"orders/approve"` to `allow` and the outlet that sends to `outlets`; `state` is a stored one:

```ts fragment
const email = createEmailOutlet(async ({ target, template, context, token }) => {
  const link = `https://shop.example/approve?wfs=${encodeURIComponent(token)}`;
  await mailer.send(target, template, { ...context, link }); // your mail service
}); // createEmailOutlet: @moostjs/event-wf
```

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **The step that sends runs again when the link is opened**: without the flag each click sends another email, and the form never comes.                                                                                                                                                                                                                                                     |
| 2   | The address comes from your data, never from the form. Limit how often one can ask.                                                                                                                                                                                                                                                                                                        |
| 3   | Opening the link changes nothing: scanners open links. The form behind it does.                                                                                                                                                                                                                                                                                                            |
| 4   | `@StepTTL` is the life of the link and of the forms behind it. More time once it is open: `renewStateToken()` of `@moostjs/event-wf` in a step behind it.                                                                                                                                                                                                                                  |
| 5   | The page that asked gets `{ sent: true }`: its run is over there, `finished` is `true`, the payload `null`. The screen says "A message has been sent. The link in it leads to the next step." If somebody else gets the link, say so in `#wf.finished` / `renderWfFinished`: [finish-screens.md](finish-screens.md#a-run-that-goes-on-elsewhere). It cannot send again: its token is dead. |
| 6   | Codes that the user types into the same page: send them from an ordinary step, not through an outlet.                                                                                                                                                                                                                                                                                      |

**The page of the link** gets the token as `initialToken`; here a query parameter. Its error screen has no "Start over": behind a dead link that would start a **new** run and show the manager the form of the customer.

```vue
<!-- Vue: src/pages/approve.vue -->
<script setup lang="ts">
import { createDefaultTypes } from "@atscript/vue-form";
import { AsWfForm } from "@atscript/vue-wf";
import { useRoute, useRouter } from "vue-router";

const types = createDefaultTypes();
const route = useRoute();
const router = useRouter();

function dropLink() {
  const { wfs, ...query } = route.query;
  void router.replace({ query });
}
</script>

<template>
  <AsWfForm
    path="/api/wf"
    name="orders/approve"
    :types="types"
    :initial-token="typeof route.query.wfs === 'string' ? route.query.wfs : undefined"
    persist-token="session"
    @link-used="dropLink"
  >
    <template #wf.error="{ expired }">
      <p role="alert">
        {{ expired ? "This link has expired or was used." : "That did not work. Try again." }}
      </p>
    </template>
  </AsWfForm>
</template>
```

React: [react.md](react.md#open-a-run-from-a-link).

**Without a link and without a saved run the page starts a new run**: the manager who reloads after the decision, or opens `/approve` by hand, sees the form of the customer. If only a link may open the page, render a text when there is no token and leave `persistToken` out, or let the server refuse a start at a route of its own (`resumeOnly`, skill `moostjs`).

## Survive a reload: `persistToken: "session"`

Keeps the token in the `sessionStorage` of the tab; a reload shows the step that waits. What was typed since the last answer is gone.

| #   | Rule                                                                                                                                                                                                                                                                                            |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | One entry for each page and workflow: `wf:<page>:<name>`. Two runs of one workflow on a page need a `persistTokenKey` each.                                                                                                                                                                     |
| 2   | Token in the path (`/approve/:token?`, always optional): **Vue Router**: nothing to set, the entry follows the route; drop the link with `router.replace({ name: "approve" })`. **React** and `useWfForm` outside of a component: the entry has the name of the path, so set `persistTokenKey`. |
| 3   | Hash routing: in **React** every page has the same path, so set `persistTokenKey`. With Vue Router the entry follows the route.                                                                                                                                                                 |
| 4   | The saved run wins over no link and over the same link; another link starts from itself. A dead saved run gives way to the link.                                                                                                                                                                |
| 5   | A saved run also wins over another `input`. If each value needs a run of its own, put it into `persistTokenKey`.                                                                                                                                                                                |
| 6   | Shared computers: a reopened tab brings the run back. Short `defaultTtl`, and the owner checked in `beforeResume` with `410`.                                                                                                                                                                   |

**The link leaves the address** when `linkUsed` comes, once for each link: with `replace`, never `push`. Without a listener an app with Vue Router keeps the link, and in React the next navigation can bring it back; the console says so. **Never write a token back into the address**: the server can change it as the run goes on, and the new one can do more than the link.

`tokenTransport: "query"` reads `?wfs=` by itself in place of `initialToken`.

## The token in a cookie

Server: `token: { write: "cookie" }` in the endpoint; page: `tokenTransport: "cookie"`. No script can read it, and it survives a reload.

- **One browser, one cookie**: an answer goes to the run that the cookie holds now. With two approvals open in two tabs, sending the first approves the second. Only for workflows that are open once at a time.
- `input` is always sent with a start; the server ignores it when it goes on with a run.
- A step or `beforeResume` that answers `410` itself has to delete the cookie, else the new start is refused again.
- A link still has to leave the address: `persistToken: "session"` does that here and stores nothing.
- Behind a proxy the server has to know about HTTPS; each endpoint needs a cookie name of its own.

## Keep the token yourself

Vue `@token` (or `watch(wf.token, …)`), React `onToken`: `(token: string | undefined)`. It comes when the next request sends another token, `undefined` when the run is over or expired; **not** for the token that you gave as `initialToken`, never with a cookie. So: save the start token before the first request, save every change, delete on `undefined`, drop the link after saving. A token is a key: not into logs, not into the address.

## Other ways out

- An outlet of your own (SMS, chat): `{ name, tokenDelivery: "out-of-band", deliver(request, token) }`. **Without `"out-of-band"` the token goes to the browser that asked**, who could then act for the other person. Return `{ response: { sent: true } }`, with a `message` for the page if you like; without a response the page gets `{ waiting: true }` and treats it the same.
- Wait for a webhook: a step returns `outletHttp({ outlet: "awaiting-payment" })`. For the page the run is over; the answer still has the token. A `message` next to `outlet` is shown there.
- Your server starts a run and sends its link: `wf.mint()`, https://moost.org/wf/email-links.
