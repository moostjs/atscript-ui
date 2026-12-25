---
description: A complete checkout to paste and try - three forms, a draft, a way back, one order for each cart, and what a client can try against it.
---

# A Checkout from Start to End

This is a complete checkout: an address that can be saved for later, a payment if there is something to pay, and a
confirmation with a way back. All files are here, so you can paste them and try it. It needs the setup of the
[Quick Start](/workflows/hello-world).

```
load-cart → address ⇄ payment (if the total is not 0) ⇄ confirm → place
               └ Save for later: ends the run
```

## The forms

```atscript
// src/orders/checkout.as
@wf.context.pass 'address'
@meta.label 'Where should it go?'
@ui.form.submit.text 'Continue'
export interface AddressForm {
    @meta.label 'Street'
    @meta.required 'Enter the street'
    @ui.form.fn.value '(v, data, ctx) => ctx.address?.street'
    street: string

    @meta.label 'City'
    @meta.required 'Enter the city'
    @ui.form.fn.value '(v, data, ctx) => ctx.address?.city'
    city: string

    @meta.label 'Zip code'
    @expect.pattern '^[0-9]{5}$', '', 'Enter 5 digits'
    @ui.form.fn.value '(v, data, ctx) => ctx.address?.zip'
    zip: string

    @meta.label 'Save for later'
    @wf.action.withData 'saveDraft'
    saveDraft: ui.action
}

@wf.context.pass 'total'
@ui.form.fn.title '(data, ctx) => `How do you want to pay € ${ctx.total}?`'
@ui.form.submit.text 'Continue'
export interface PaymentForm {
    @meta.label 'Pay by'
    method: 'card' | 'invoice'
}

@wf.context.pass 'address'
@wf.context.pass 'total'
@meta.label 'Your order'
@ui.form.submit.text 'Place the order'
export interface ConfirmForm {
    @ui.form.fn.value '(v, data, ctx) => `Goes to: ${ctx.address.street}, ${ctx.address.zip} ${ctx.address.city}`'
    goesTo: ui.paragraph

    @ui.form.fn.value '(v, data, ctx) => `Total: € ${ctx.total}`'
    total: ui.paragraph

    @meta.label 'I have checked the order'
    @meta.required 'Please check the order'
    checked: boolean

    @meta.label 'Change the address'
    @ui.form.action 'back'
    back: ui.action
}
```

## Your data

These two files stand for your own tables and your own sign-in:

```ts
// src/server/orders.ts
import type { AddressForm, PaymentForm } from "../orders/checkout.as";

export type Address = Pick<AddressForm, "street" | "city" | "zip">;
type Method = PaymentForm["method"];

const carts = new Map([[1, { total: "42.00" }]]); // by customer
const drafts = new Map<number, Partial<Address>>();
const orders: { id: number; customerId: number; total: string; approved?: boolean }[] = [];

export const cartOf = (customerId: number) => carts.get(customerId);
export const draftOf = (customerId: number) => drafts.get(customerId);
export const saveDraft = (customerId: number, { street, city, zip }: Partial<Address>) =>
  void drafts.set(customerId, { street, city, zip });

/** Turns the cart into an order, once. `undefined`: that has happened already. */
export function placeOrder(customerId: number, total: string, _to: Address, _method?: Method) {
  if (!carts.delete(customerId)) return undefined;
  const order = { id: 100 + orders.length, customerId, total };
  orders.push(order);
  return order;
}
```

```ts
// src/server/session.ts
/** The signed-in customer. Read it from your session, and throw a 401 if there is none. */
export function currentCustomer(): number {
  return 1;
}
```

::: danger Everybody is customer 1
As it stands, all visitors share one cart. Put your sign-in into `currentCustomer()` before anybody else can reach it. If you have none yet: [Authentication](https://moost.org/webapp/auth) in Moost, or [Aooth](https://aooth.moost.org/moost/auth-guard) with everything ready.
:::

## The workflow

```ts
// src/server/checkout.workflow.ts
import { finishWf, WfAction, WfInput } from "@atscript/moost-wf";
import { Step, Workflow, WorkflowParam, WorkflowSchema } from "@moostjs/event-wf";
import { Controller } from "moost";
import { AddressForm, ConfirmForm, PaymentForm } from "../orders/checkout.as";
import { type Address, cartOf, draftOf, placeOrder, saveDraft } from "./orders";
import { currentCustomer } from "./session";

export interface CheckoutContext {
  customerId: number;
  total: string;
  address?: Partial<Address>;
  method?: PaymentForm["method"];
  confirmed?: boolean;
  stopped?: boolean;
}

@Controller("orders")
export class CheckoutWorkflow {
  @Workflow("checkout")
  @WorkflowSchema<CheckoutContext>([
    "load-cart",
    { break: (ctx) => !!ctx.stopped },
    {
      while: (ctx) => !ctx.confirmed,
      steps: [
        "address",
        { break: (ctx) => !!ctx.stopped },
        { id: "payment", condition: (ctx) => Number(ctx.total) > 0 },
        "confirm",
      ],
    },
    { break: (ctx) => !!ctx.stopped }, // the one above leaves the loop only
    "place",
  ])
  checkout() {}

  @Step("load-cart")
  loadCart(@WorkflowParam("context") ctx: CheckoutContext) {
    const customerId = currentCustomer();
    const cart = cartOf(customerId);
    if (!cart) {
      ctx.stopped = true;
      finishWf({ message: { level: "info", text: "Your cart is empty." } });
      return;
    }
    ctx.customerId = customerId;
    ctx.total = cart.total;
    ctx.address = draftOf(customerId);
  }

  @Step("address")
  address(
    @WorkflowParam("context") ctx: CheckoutContext,
    @WfAction(AddressForm) action: string | undefined,
    @WfInput() input: AddressForm,
  ) {
    if (action === "saveDraft") {
      saveDraft(ctx.customerId, input);
      ctx.stopped = true;
      finishWf({ message: { level: "success", text: "Saved. Come back any time." } });
      return;
    }
    ctx.address = input;
  }

  @Step("payment")
  payment(@WfInput() input: PaymentForm, @WorkflowParam("context") ctx: CheckoutContext) {
    ctx.method = input.method;
  }

  @Step("confirm")
  confirm(
    @WorkflowParam("context") ctx: CheckoutContext,
    @WfAction(ConfirmForm) action: string | undefined,
    @WfInput({ pass: true }) _input?: ConfirmForm,
  ) {
    if (action !== "back") ctx.confirmed = true;
  }

  @Step("place")
  place(@WorkflowParam("context") ctx: CheckoutContext) {
    const order = placeOrder(ctx.customerId, ctx.total, ctx.address as Address, ctx.method);
    if (!order) {
      finishWf({ message: { level: "warn", text: "This cart has been ordered already." } });
      return;
    }
    finishWf({
      data: { orderId: order.id },
      message: { level: "success", text: `Thank you! Your order has the number ${order.id}.` },
      next: {
        trigger: "manual",
        primary: {
          label: "Show the order",
          action: { type: "redirect", target: `/orders/${order.id}` },
        },
      },
    });
  }
}
```

For a payment by card, redirect to the page of your payment provider at the end
(`action: { type: "redirect", target: "https://pay.example/…" }`). Do not ask for a card number: it would stand in the
context, and so in your database.

## The state

The table `wf-state.as` and `wf-store.ts` are on [Store Runs in Your Database](/workflows/store#the-table), and
`wf-state.ts` on [Choose Where the State Lives](/workflows/state-persistence#store-the-state).

## The endpoint

```ts
// src/server/wf.controller.ts
import { createAsHttpOutlet, handleAsOutletRequest } from "@atscript/moost-wf";
import { HttpError, Post } from "@moostjs/event-http";
import { MoostWf, normalizeWfId } from "@moostjs/event-wf";
import { Controller } from "moost";
import type { CheckoutContext } from "./checkout.workflow";
import { currentCustomer } from "./session";
import { wfState } from "./wf-state";

@Controller("api")
export class WfController {
  constructor(private wf: MoostWf) {}

  @Post("wf")
  handle() {
    return handleAsOutletRequest(
      {
        allow: ["orders/checkout"],
        state: wfState,
        outlets: [createAsHttpOutlet()],
        beforeResume(state) {
          if (normalizeWfId(state.schemaId) !== "orders/checkout") return;
          const { customerId } = state.context as CheckoutContext;
          if (customerId !== currentCustomer()) throw new HttpError(410, "Please start again");
        },
      },
      this.wf,
    );
  }
}
```

```ts
// src/server/main.ts
import { syncSchema } from "@atscript/db/sync";
import { MoostHttp } from "@moostjs/event-http";
import { MoostWf } from "@moostjs/event-wf";
import { Moost } from "moost";
import { CheckoutWorkflow } from "./checkout.workflow";
import { WfController } from "./wf.controller";
import { WfStateRow } from "./wf-state.as";
import { db, wfStore } from "./wf-store";

await syncSchema(db, [WfStateRow]); // name all tables of this database here

const app = new Moost();
const http = app.adapter(new MoostHttp());
app.adapter(new MoostWf());
app.registerControllers(WfController, CheckoutWorkflow);
await app.init();
await http.listen(3000);

setInterval(() => void wfStore.cleanup().catch(console.error), 5 * 60_000).unref();
```

::: danger Name every table of the database
`syncSchema()` deletes a table that it has created before and that is missing in its list, with all rows. If the runs are in the
database of your app, add its types to the list: [Sync When the App Starts](https://db.atscript.dev/sync/at-startup).
:::

## The page

The forms use functions (`@ui.form.fn.*`), so call `installDynamicResolver()` of `@atscript/ui-fns` once at the start of
the app. The page itself is the example of [The Workflow on the Page](/workflows/client): the path, the name, a token that
survives a reload, and your router for the button at the end.

## What a client can try

Each of these was tried over HTTP:

| A client                                              | What happens                                       |
| ----------------------------------------------------- | -------------------------------------------------- |
| starts with an answer, or with a context of its own   | `load-cart` ignores it, and the address form comes |
| adds `total` or `customerId` to an answer             | The fields are dropped. Both come from your data   |
| sends the confirmation while the address is asked for | The address form comes back with errors            |
| sends the address twice                               | The second one is refused by the payment form      |
| sends the last form twice, or three times at once     | One order. The rest gets a `410`                   |
| orders the same cart in two tabs                      | One order. The other tab reads "ordered already"   |
| uses the token of another customer                    | `410`, no step runs                                |
| sends an action that the form does not have           | The form comes back with an error                  |

## Next steps

- [Pause for an Email](/workflows/outlets-resume): let a manager approve the order.
- [Testing a workflow](https://moost.org/wf/testing#test-a-flow-over-http).
- Sign-in, sign-up and invitations: [Aooth](https://aooth.moost.org/moost/login) has them ready.
