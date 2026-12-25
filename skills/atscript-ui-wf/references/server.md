# Write the workflow

Decorators of steps come from `@moostjs/event-wf`, those of forms from `@atscript/moost-wf`. Class and imports: [SKILL.md](../SKILL.md#smallest-workflow). A complete one: [recipes.md](recipes.md).

## Steps

```ts fragment
@Workflow("checkout")
@WorkflowSchema<CheckoutContext>([
  "load-cart", // no form: takes customer and total from your data
  { break: (ctx) => !!ctx.stopped },
  "address",
  { id: "payment", condition: (ctx) => Number(ctx.total) > 0 }, // checked right before the step
  "place",
])
checkout() {}
```

| The step                          | The run                                                                         |
| --------------------------------- | ------------------------------------------------------------------------------- |
| returns nothing                   | next step                                                                       |
| has a parameter with `@WfInput()` | asks for the form of its type and waits; the body runs with a valid answer only |
| throws `requireInput({ errors })` | same form again, with the errors; what was typed stays                          |
| returns `outletEmail(…)`          | waits for the link in the email: [outlets.md](outlets.md)                       |
| calls `finishWf()` / `abortWf()`  | **goes on**, with an answer for its end                                         |
| throws `StepRetriableError`       | stops there; the page shows the text and Retry                                  |
| throws anything else              | is over; the page shows the error                                               |

- The context is one object for all steps. It is stored as JSON while the run waits: plain values, lists and objects only.
- Step ids get the prefix of the controller, so two controllers can both have `address`.
- A step has to be repeated ("Back"): `{ while: (ctx) => !ctx.confirmed, steps: ["address", "confirm"] }`.

**End early.** `finishWf()` does not stop the run, and a later one replaces its answer:

```ts fragment
@Step("load-cart")
loadCart(@WorkflowParam("context") ctx: CheckoutContext) {
  const cart = cartOf(currentCustomer());
  if (!cart) {
    ctx.stopped = true; // with { break: (ctx) => !!ctx.stopped } right after this step
    finishWf({ message: { level: "info", text: "Your cart is empty." } });
    return;
  }
  ctx.total = cart.total;
}
```

A `break` ends the list it stands in. In a loop it ends the loop only: put a second one after the loop.

## Input

`@WfInput() input: AddressForm` checks `@meta.required`, `@expect.*` and formats, applies `@normalize.*`, and removes fields that the type does not have. `@ui.form.validate` runs in the browser only.

Refuse a valid answer:

```ts fragment
if (!(await deliversTo(input.zip))) {
  throw useAtscriptWf(AddressForm).requireInput({
    errors: { zip: "We do not deliver there yet" }, // by path: "shipTo.city", "lines.0.pieces"
    formMessage: "Please check the address", // for the form as a whole
  });
}
```

- Import the form as a value. With `import type` the step fails.
- Give a form that only confirms a required field (`checked: boolean` with `@meta.required`). A form without one accepts every answer, also a request that was meant for the step before and came twice.
- Compare codes: count the wrong tries and let the code expire, with stored state only ([state.md](state.md)). Make them with `randomInt` of `node:crypto`. Send a code from an ordinary step, not through an outlet: an outlet pauses the run, and the form for the code never shows.
- A global `validatorPipe()` of `@atscript/moost-validator` leaves a `@WfInput()` parameter alone.

## Actions

Another button of the form, as a field of the type `ui.action`:

```atscript
export interface AddressForm {
    @meta.label 'Zip code'
    zip: string

    @meta.label 'Save for later'
    @wf.action.withData 'saveDraft'
    saveDraft: ui.action

    @meta.label 'Back'
    @ui.form.action 'back'
    back: ui.action
}
```

|                | `@ui.form.action 'back'`                | `@wf.action.withData 'saveDraft'`               |
| -------------- | --------------------------------------- | ----------------------------------------------- |
| Sends the data | no                                      | as typed so far                                 |
| Server checks  | that no data came along                 | what is filled in; empty or missing is no error |
| The step needs | `@WfInput({ pass: true }) input?: Form` | `@WfInput() input: Form`                        |

```ts fragment
@Step("address")
address(
  @WorkflowParam("context") ctx: CheckoutContext,
  @WfAction(AddressForm) action: string | undefined, // undefined: a submit
  @WfInput({ pass: true }) input?: AddressForm, // undefined for an action without data
) {
  if (action === "back") return; // a loop in the schema goes back
  if (action === "saveDraft") {
    saveDraft(ctx.customerId, input!); // texts can be "", numbers null, any field missing
    ctx.stopped = true;
    finishWf({ message: { level: "success", text: "Saved. Come back any time." } });
    return;
  }
  ctx.address = input;
}
```

- `@WfAction(Form)` needs the form. An action that the form does not declare is refused before the body runs.
- Without `pass: true` an action without data brings the form back with an error.
- Write `input?: Form`, not `Form | undefined`: the type is lost at run time, and the step fails.
- On a field with a value the annotation makes a link below the input: `@ui.form.action 'findZip', 'I do not know it'`, with `@wf.action.withData 'findZip'` (same id) to send the data. Two different ids on one field do not compile.
- Actions in rows of a list or variants of a union are refused.

## The endpoint

```ts fragment
handleAsOutletRequest(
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
```

| Option         | Know                                                                                                                                               |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `allow`        | holds for start and resume; `[]` allows none. Else `403 WF_FORBIDDEN`, and the token stays usable                                                  |
| `state`        | one strategy, or several by name: [state.md](state.md)                                                                                             |
| `outlets`      | always `createAsHttpOutlet()` of `@atscript/moost-wf`, not `createHttpOutlet()`; then others, for email                                            |
| `beforeResume` | ties a run to its owner. `410` makes the page start over, as the next user of a shared computer needs; `403` would keep the run and fail each time |
| `token`        | `{ write: "cookie" }` for a token in a cookie: [outlets.md](outlets.md#the-token-in-a-cookie)                                                      |

- Second argument: `MoostWf` from the constructor, as it is. One built by hand loses cookies or weakens `allow`.
- `handleAsOutletRequest`, not `handleWfOutletRequest` of Moost: it marks the end of a run for `<AsWfForm>`.
- `initialContext`, `resumeOnly`, `restoreOnError`: skill `moostjs`.

**Names.** Prefix of the controller + id of `@Workflow`, with the `globalPrefix` in front. A leading slash makes no difference in `allow` and `name`. Own code compares with `normalizeWfId(id)` of `@moostjs/event-wf`, never with `===`.

## Without the decorators

`const wf = useAtscriptWf(Form)` in a step: `wf.resolveInput({ partial?: "deep" })` returns the checked answer or throws the form, `wf.resolveAction()` the name of the action, `wf.requireInput(opts)` makes the error. The unchecked answer is `@WorkflowParam("input")`: `{ action?, formData? }`.

For an outlet of your own: `serializeFormSchema(Form)` (one object for all requests: return a changed copy, never change it), `extractPassContext(Form, ctx)`, `getFormActions(Form)`, `isWfFinished(value)`.

Texts in the language of the user: pass source texts; the rest is in [i18n.md](../../atscript-ui/references/i18n.md#the-server-moost).
