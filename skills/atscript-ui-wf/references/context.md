# Pass data of the run to its forms

The context stays on the server. A **form** names the keys that it needs, once for each key:

```atscript
@wf.context.pass 'address'
@wf.context.pass 'total'
@ui.form.fn.title '(data, ctx) => `Your order of € ${ctx.total}`'
@ui.form.submit.text 'Place the order'
export interface ConfirmForm {
    // shows a text; no part of the data
    @ui.form.fn.value '(v, data, ctx) => `Goes to: ${ctx.address?.street}, ${ctx.address?.city}`'
    goesTo: ui.paragraph

    // first value from the context, then the user's
    @meta.label 'Email for the receipt'
    @ui.form.fn.value '(v, data, ctx) => ctx.address?.email'
    email?: string.email

    @meta.label 'I have checked the order'
    @meta.required 'Please check the order'
    checked: boolean
}
```

| #   | Rule                                                                                                                                                                                                                                   |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `@wf.context.pass` stands above the form, not on the type of the context. A key that is not named is never sent, and `ctx.key` is `undefined`.                                                                                         |
| 2   | A key goes out as a whole, `address` with every field of it, and **can be read in the browser** even when no field shows it. A code to compare, a password hash or an id of somebody else never goes out: keep it in a key of its own. |
| 3   | The functions need `installDynamicResolver()` of `@atscript/ui-fns` at the start of the app.                                                                                                                                           |
| 4   | **Functions of the form get `(data, ctx, t)`, functions of a field `(v, data, ctx, entry, t)`.** With `(data, ctx)` on a field, `ctx` is the data of the form, without a message.                                                      |
| 5   | `@ui.form.fn.value` on an editable field runs once for the step; the same step with errors keeps what was typed. With `@meta.readonly` it follows the context. `undefined`: an ordinary empty field.                                   |
| 6   | A read-only field that comes back with the answer can have been changed by a client: use the value of the context.                                                                                                                     |
| 7   | Texts for several languages: `t("Order {id}", { id: ctx.orderId })`, no concatenation.                                                                                                                                                 |

A QR code or a copy button for a `ui.paragraph`: `@ui.form.component 'qr-code'` and a component of that name in `components`, such as `AsQrCode` ([aooth-components.md](../../atscript-ui-forms/references/aooth-components.md)).

## Fill a form from the address of the page

`/checkout?coupon=XMAS` → option `input: { coupon }` of the page. A first step without a form takes it into the context, and the next form shows it with `@ui.form.fn.value`:

```ts fragment
@Step("load-cart")
loadCart(
  @WorkflowParam("context") ctx: CheckoutContext,
  @WorkflowParam("input") input?: { formData?: { coupon?: unknown } },
) {
  const coupon = input?.formData?.coupon;
  if (typeof coupon === "string") ctx.coupon = coupon.slice(0, 40);
}
```

Never let the first step be one with a form when `input` comes from the address: a link could answer it unseen.

## Read it on the page

- Vue: slots `#form.header`, `#form.before` and so on get `formContext`; `useWfForm()` has the ref `formContext`.
- React: `renderHeader={({ formContext }) => …}` and so on; `useWfFormState((state) => state.formContext, wf)`.
