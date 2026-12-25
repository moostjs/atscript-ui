# A whole checkout

```
load-cart → address ⇄ payment (if the total is not 0) ⇄ confirm → place
              └ Save for later: ends the run
```

It has what most workflows need: data taken from the server first, a condition, a way back, a draft, an early end, one effect for each cart. Set-up and `main.ts`: [getting-started.md](getting-started.md); store: [state.md](state.md#store-in-your-database-aswfstore); endpoint with `beforeResume`: [server.md](server.md#the-endpoint). The page is the one of [SKILL.md](../SKILL.md#smallest-workflow); the forms have functions, so the app calls `installDynamicResolver()`.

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

`cartOf`, `draftOf`, `saveDraft` and `placeOrder` are functions of your data, `currentCustomer()` reads your session and throws a `401` without one.

| Why it is written so                                                                                   |                                                                                                                |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `load-cart` comes first, without a form                                                                | start data of a request, or a context that a client sends, is not taken                                        |
| `placeOrder()` removes the cart and creates the order in one go, and gives `undefined` the second time | two tabs are two runs; one order for each cart is a fact of the cart                                           |
| the second `break` stands after the loop                                                               | the one inside leaves the loop only                                                                            |
| `confirm` has the required `checked`                                                                   | the address sent twice does not count as a yes                                                                 |
| `customerId` is compared in `beforeResume`                                                             | the token of another customer answers `410`, no step runs                                                      |
| no card number is asked for                                                                            | it would stand in the context, and so in the database. Redirect to the page of the payment provider at the end |

Approval by a link in an email: [outlets.md](outlets.md#wait-for-a-link-in-an-email). Sign-in, second factor, sign-up, invitations: do not build them, take Aooth (https://aooth.moost.org/moost/login).
