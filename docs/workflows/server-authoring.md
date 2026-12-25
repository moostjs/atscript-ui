---
description: Write a workflow as a class - steps, branches, the context, ending a run early, the endpoint with its access rules, and how a workflow gets its name.
---

# Write the Workflow

A workflow is a [controller](https://moost.org/moost/controllers) of Moost: a class with a list of steps and one method for [each step](https://moost.org/wf/steps). This page shows how to write it, how to
branch, how to end it early, and how to set up the endpoint. It goes on from the
[Quick Start](/workflows/hello-world).

## Steps and the context

```ts
import { WfInput } from "@atscript/moost-wf";
import { Step, Workflow, WorkflowParam, WorkflowSchema } from "@moostjs/event-wf";
import { Controller } from "moost";
import { AddressForm, PaymentForm } from "../orders/checkout.as";
import { cartOf } from "./orders";
import { currentCustomer } from "./session";

interface CheckoutContext {
  customerId: number;
  total: string;
  address?: AddressForm;
  method?: PaymentForm["method"];
}

@Controller("orders")
export class CheckoutWorkflow {
  @Workflow("checkout")
  @WorkflowSchema<CheckoutContext>([
    "load-cart",
    "address",
    { id: "payment", condition: (ctx) => Number(ctx.total) > 0 }, // [!code highlight]
    "place",
  ])
  checkout() {}

  @Step("load-cart")
  loadCart(@WorkflowParam("context") ctx: CheckoutContext) {
    ctx.customerId = currentCustomer(); // from your session, never from the input
    ctx.total = cartOf(ctx.customerId)!.total;
  }

  @Step("address")
  address(@WfInput() input: AddressForm, @WorkflowParam("context") ctx: CheckoutContext) {
    ctx.address = input;
  }

  // …payment and place
}
```

- **`checkout()` stays empty.** The list in `@WorkflowSchema` says which steps run, and in which order.
- **A `condition` is checked right before its step.** Here nobody is asked how to pay for a free order. Groups, loops
  and `break` are in [Schemas](https://moost.org/wf/schemas).
- **[The context](https://moost.org/wf/steps#read-the-context-and-the-input) is the memory of the run.** All steps share it. It is stored as JSON while the run waits, so keep it
  to strings, numbers, booleans, arrays and plain objects.
- **Import the form as a value.** With `import type`, `@WfInput()` finds no type while the server runs, and the step fails.

What a step can do:

| The step                          | The run                                                             |
| --------------------------------- | ------------------------------------------------------------------- |
| returns nothing                   | goes on with the next step                                          |
| has a parameter with `@WfInput()` | [asks for the form](/workflows/form-input), and waits               |
| throws `requireInput({ errors })` | [shows the form again](/workflows/form-input), with the errors      |
| returns `outletEmail(…)`          | [waits for the link](/workflows/outlets-resume) in an email         |
| calls `finishWf()` or `abortWf()` | goes on, and has an [answer for its end](/workflows/finish-screens) |
| throws `StepRetriableError`       | stops there. The page shows the text and a Retry button             |
| throws any other error            | is over. The page shows the error                                   |

The last two are explained in [Errors and retries](https://moost.org/wf/errors#in-a-run-started-by-a-form).

::: danger What a client can send
- **The first step gets the start data.** A request can start a run with an answer in it. The first step takes it as
  if the user had submitted the form. A first step without `@WfInput()`, such as `load-cart`, uses it up, and every form
  is really shown.
- **Who the user is, the price and the owner come from your data**, not from a form.
- **A mark that something has happened belongs into your data.** Two tabs are two runs, each with its own context. So
  "this cart has been ordered" has to be a fact of the cart.
:::

## End a run early {#end-a-run-early}

`finishWf()` and `abortWf()` set the answer of the run. **They do not stop it**: the steps after them still run, and a
later `finishWf()` replaces the answer. To stop, set a flag and put a `break` right after the step:

```ts fragment
@WorkflowSchema<CheckoutContext>([
  "load-cart",
  { break: (ctx) => !!ctx.stopped }, // [!code highlight]
  "address",
  "place",
])
checkout() {}

@Step("load-cart")
loadCart(@WorkflowParam("context") ctx: CheckoutContext) {
  const cart = cartOf(currentCustomer());
  if (!cart) {
    ctx.stopped = true; // [!code highlight]
    finishWf({ message: { level: "info", text: "Your cart is empty." } });
    return;
  }
  ctx.total = cart.total;
}
```

Without the `break`, a refused checkout goes on to `place`. A `break` [ends the list it stands in](https://moost.org/wf/schemas#leave-a-loop-a-group-or-the-workflow). Inside a loop it
ends only the loop, so put a second one after it.

## The endpoint

One route serves all workflows:

```ts
import { createAsHttpOutlet, handleAsOutletRequest } from "@atscript/moost-wf";
import { HttpError, Post } from "@moostjs/event-http";
import { MoostWf, normalizeWfId } from "@moostjs/event-wf";
import { Controller } from "moost";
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
          const { customerId } = state.context as { customerId: number };
          if (customerId !== currentCustomer()) throw new HttpError(410, "Please start again");
        },
      },
      this.wf,
    );
  }
}
```

- **`allow`** lists the workflows that this route starts and resumes. Without it, a client can run every workflow of
  the app. `[]` allows none. Another workflow answers `403` with the code [`WF_FORBIDDEN`](https://moost.org/wf/access#the-errors-of-a-trigger), and its token stays usable.
- **`state`** says [where a waiting run is kept](/workflows/state-persistence).
- **`outlets`** are the ways a question can go out. `createAsHttpOutlet()` sends forms in the shape that `<AsWfForm>`
  reads. Add one for [emails](/workflows/outlets-resume).
- **[`beforeResume`](https://moost.org/wf/access#refuse-a-single-run)** ties a run to its owner, so that a stolen token alone is not enough. With `410` the page forgets
  the run and offers to start over. That is what the next user of a shared computer needs. With `403` it would keep the
  run and show the error at each try.
- **`this.wf`** is `MoostWf` itself. Do not build the second argument by hand: a function that drops one of its options
  loses cookies or weakens `allow`.

More options, among them `initialContext`, `resumeOnly` and `restoreOnError`, are in the
[Outlets API](https://moost.org/wf/outlets-api#the-trigger) of Moost. The token travels in the body unless you
[choose a cookie](/workflows/reloads#option-c-tokentransport-cookie).

## The name of a workflow

The name is the prefix of the controller and the id of `@Workflow`: `orders/checkout`. The page (`name`) and `allow` use
it.

A `globalPrefix` of the app belongs to it, too. With `new Moost({ globalPrefix: "api" })` the name is
`api/orders/checkout`, in both places. A leading slash makes no difference there. Where your own code compares a name,
use `normalizeWfId()` of `@moostjs/event-wf`, which removes the slash.

Step ids get the same prefix, so two controllers can both have a step `address`. See
[Step ids](https://moost.org/wf/steps#step-ids-and-the-controller-prefix).

## Next steps

- [Form Input & Errors](/workflows/form-input): check an answer and send the form back.
- [Actions](/workflows/actions): "Back", "Save for later".
- [Restrict a trigger](https://moost.org/wf/access): the lists and all error codes.
