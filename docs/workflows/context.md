---
description: Show data of a run in its forms - which keys reach the browser, titles and texts made from them, and how to fill a field before the user does.
---

# Pass Context to the Form

The [context](https://moost.org/wf/steps#read-the-context-and-the-input) of a run stays on the server. A form names the keys it needs, and only these go to the page. There they
fill titles, texts and fields.

## Let a key through

```atscript
@wf.context.pass 'total'
@ui.form.fn.title '(data, ctx) => `How do you want to pay € ${ctx.total}?`'
@ui.form.submit.text 'Continue'
export interface PaymentForm {
    @meta.label 'Pay by'
    method: 'card' | 'invoice'
}
```

- `@wf.context.pass` stands above the **form**, once for each key.
- A key that is not named is never sent, not even in an error.
- A key goes out as a whole: `@wf.context.pass 'address'` sends every field of the address. Put a secret next to it into
  a key of its own.

::: warning The page can read what you pass
A value that goes to the form can be seen in the browser, also when the form does not show it. A code to compare, a
password hash or the id of another user is never passed.
:::

The functions (`@ui.form.fn.*`) run in the browser. Call `installDynamicResolver()` once at the start of the app, see
[Dynamic Fields](/forms/dynamic-fields#install-the-resolver).

## Use it in texts

Functions of the form get `(data, ctx)`: title, description, text of the submit button. Functions of a **field** get
`(v, data, ctx)`, the value of the field first:

```atscript
@wf.context.pass 'total'
@wf.context.pass 'orderId'
@ui.form.fn.title '(data, ctx) => `Approve order ${ctx.orderId}?`'
@ui.form.fn.submit.text '(data, ctx) => `Approve € ${ctx.total}`'
export interface DecideForm {
    @ui.form.fn.label '(v, data, ctx) => `Comment for order ${ctx.orderId}`'
    comment?: string
}
```

::: warning The first argument of a field function
With `'(data, ctx) => ctx.total'` on a field, `ctx` is the data of the form, and the function quietly gives nothing.
:::

A key can be missing, for example in a run that is a few steps younger. Write `ctx.address?.city`.

## Show a value

A `ui.paragraph` shows a text and is no part of the data. It does not go back to the server:

```atscript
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
}
```

To show it as a QR code or with a copy button, add `@ui.form.component 'qr-code'` or `'copy'` and put a component with
that name into `components`, for example one of the [Aooth components](/forms/aooth-components).

If the value has to come back with the answer, take a normal field with `@meta.readonly` and `@ui.form.fn.value`. The
server must not trust it: a client can change a read-only field. Use the value of the context.

## Prefill an editable field from context {#prefill-an-editable-field-from-context}

`@ui.form.fn.value` on a normal field gives it its first value:

```atscript
@wf.context.pass 'address'
@meta.label 'Where should it go?'
export interface AddressForm {
    @meta.label 'City'
    @meta.required 'Enter the city'
    @ui.form.fn.value '(v, data, ctx) => ctx.address?.city'
    city: string
}
```

- The user can change it. The function does not run again, also when the same step comes back with an error.
- When the function returns `undefined`, the field starts as in any new form.
- With `@meta.readonly`, the field follows the context all the time.

This is also the safe way to prefill a form from an address such as `/checkout?coupon=XMAS`. A step without a form puts
the value into the context, and the next form shows it:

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

The page sends it as [`input`](/workflows/start-and-expire#what-start-sends). The value comes from a link that anybody
can write, so the user sees it in a form before it has an effect.

## Read it on the page

::: vue

The slots of `<AsWfForm>` around the fields get `formContext`:

```vue
<AsWfForm path="/api/wf" name="orders/checkout" :types="types">
  <template #form.header="{ formContext }">
    <p v-if="formContext?.total">Total: € {{ formContext.total }}</p>
  </template>
</AsWfForm>
```

With `useWfForm()` it is the ref `formContext`.

:::

::: react

The functions of `<AsWfForm>` around the fields get `formContext`:

```tsx fragment
<AsWfForm
  path="/api/wf"
  name="orders/checkout"
  types={types}
  renderHeader={({ formContext }) =>
    typeof formContext?.total === "string" && <p>Total: € {formContext.total}</p>
  }
/>
```

With `useWfForm()` it is `useWfFormState((state) => state.formContext, wf)`.

:::

## Next steps

- [Dynamic Fields](/forms/dynamic-fields): everything a function can set, and what it gets.
- [Store Runs in Your Database](/workflows/store#find-a-run): a value of the context as a column.
