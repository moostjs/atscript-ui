---
description: Ask for a form in a step, refuse an answer with errors at the fields, and what the server checks and what it does not.
---

# Form Input & Errors

`@WfInput()` gives a step the answer of the user, checked with the type of the form. `requireInput()` sends the form
back when the answer is valid but not acceptable.

## Ask for a form

```ts fragment
import { WfInput } from "@atscript/moost-wf";
import { AddressForm } from "../orders/checkout.as";

@Step("address")
address(@WfInput() input: AddressForm, @WorkflowParam("context") ctx: CheckoutContext) {
  ctx.address = input;
}
```

- Without an answer, the page gets the form and the run waits. The body of the step does not run.
- With an answer that breaks a rule, the page gets the form again, with the errors at their fields. The body does not
  run either.
- With a valid answer, the body runs. `input` is normalized ([`@normalize.*`](https://atscript.dev/packages/typescript/annotations-reference#normalize-annotations-normalize)), and fields that the type does not have are
  removed.

::: warning What the server does not check
The server checks the [rules of the type](https://atscript.dev/packages/typescript/validation-rules): `@meta.required`, `@expect.*`, formats such as `string.email`.
**`@ui.form.validate` runs in the browser only.** A client can skip the browser, so repeat such a rule in the step.
:::

## Refuse a valid answer

Some rules need your data. Throw `requireInput()` with an error for each field:

```ts fragment
import { useAtscriptWf, WfInput } from "@atscript/moost-wf";

@Step("address")
async address(@WfInput() input: AddressForm, @WorkflowParam("context") ctx: CheckoutContext) {
  if (!(await deliversTo(input.zip))) {
    throw useAtscriptWf(AddressForm).requireInput({ // [!code highlight]
      errors: { zip: "We do not deliver there yet" }, // [!code highlight]
    }); // [!code highlight]
  }
  ctx.address = input;
}
```

The page shows the form again. Nothing is needed there:

::: picture
![The form with "We do not deliver there yet" in red below the zip code, and a red box "Please choose another address" above the button.](/pictures/workflow-errors.webp)

An answer with both options of `requireInput()`.

1. **What the user has typed** is still there.
2. **`errors`** stand at their fields.
3. **`formMessage`** stands above the button.

:::

| Option        | Meaning                                                                      |
| ------------- | ---------------------------------------------------------------------------- |
| `errors`      | One text for each field, by its path: `zip`, `shipTo.city`, `lines.0.pieces` |
| `formMessage` | A text for the form as a whole. The same as `errors: { __form: "…" }`        |

Without options, `requireInput()` shows the form again without an error.

::: warning Throw it, and throw only it
`requireInput()` makes an error. Without `throw`, the step goes on. Any other error, such as `new Error("wrong zip")`,
[ends the run](https://moost.org/wf/errors#fail-the-run): the user would start from the beginning because of a typing mistake.
:::

## Give a confirmation something to answer

A form without a required field accepts every answer. If a request is sent twice, the second copy reaches the step
where the run waits **now**. So the answer to one form can arrive at the next one, and a form that only says "Place the
order" would take it as a yes. Give it a field that no other form has:

```atscript
@meta.label 'Your order'
@ui.form.submit.text 'Place the order'
export interface ConfirmForm {
    @meta.label 'I have checked the order'
    @meta.required 'Please check the order'
    checked: boolean
}
```

`@meta.required` on a `boolean` asks for `true`.

## Limit the tries

A step that compares a secret, such as a code, has to count the wrong tries and to let the code expire. The count is
safe in the context only when [the state is stored on the server](/workflows/state-persistence). The complete recipe is
[Send a code instead of a link](https://moost.org/wf/email-links#send-a-code-instead-of-a-link). There a step returns
`outletHttp(…)` to show the form again; here it throws `requireInput()`.

## Without the decorator

`useAtscriptWf(Form)` has the parts of `@WfInput()` as functions, for a step that has to do something before it reads
the answer:

```ts fragment
@Step("address")
async address(@WorkflowParam("context") ctx: CheckoutContext) {
  const wf = useAtscriptWf(AddressForm);
  if (await cartIsGone(ctx.cartId)) throw new HttpError(409, "This cart has been ordered already");
  ctx.address = wf.resolveInput(); // the answer, or the form goes out
}
```

| Function              | What it does                                                                                       |
| --------------------- | -------------------------------------------------------------------------------------------------- |
| `resolveInput(opts?)` | Returns the checked answer, or throws `requireInput()`. `{ partial: "deep" }` skips missing fields |
| `resolveAction()`     | Returns the name of the [action](/workflows/actions), or `undefined`. Throws for an unknown one    |
| `requireInput(opts?)` | Makes the error that shows the form again                                                          |

The raw answer is [`@WorkflowParam("input")`](https://moost.org/wf/steps#read-the-context-and-the-input): `{ action?, formData? }`, as the client has sent it, unchecked.

## In the user's language

With a translator on the server, the form, the errors of the type and your texts in `requireInput()` go out in the
language of the request. See [Translations on the Server](/guide/i18n-server).

## Next steps

- [Actions](/workflows/actions): buttons that send something other than the whole form.
- [Pass Context to the Form](/workflows/context): show data of the run, fill fields before the user does.
- [`useAtscriptWf`](/api/moost-wf#useatscriptwf-type-opts) in the reference.
