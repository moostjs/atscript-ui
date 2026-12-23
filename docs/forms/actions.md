# Actions

Forms ship with a single Submit button by default. To add extra buttons —
"Save draft", "Discard", "Send for review", workflow step transitions — declare
them as **phantom fields** annotated with `@ui.form.action`. The form renders a
button per action and tells the page when the user clicks it. No data
is collected for these fields.

## The annotation

```atscript
@ui.form.action 'actionId', 'Button label'
fieldName: ui.action
```

- `'actionId'` is the id the page gets.
- `'Button label'` is the rendered text.
- The `ui.action` primitive marks the field as a phantom — no value is stored
  on `formData`, no validator runs.

::: vue

## Listen with `@action`

`<AsForm>` emits `action` with the id and the data a submit would send:
normalized (`@normalize.*` applied) and without the navigation fields the form
leaves out — but **not validated**: an action is not a submit, so it fires
whatever the user has typed so far
([Normalized before validation](/forms/validation#normalized-before-validation)).
The form itself keeps what the user typed. `unsupported-action` carries the
same normalized data.

```vue fragment
<script setup lang="ts">
import { AsForm, createDefaultTypes, createAsFormDef } from "@atscript/vue-form";
import { OrderForm } from "./order-form.as";

const { def, formData } = createAsFormDef(OrderForm);
const types = createDefaultTypes();

function onAction(name: string, data: unknown) {
  if (name === "save-draft") saveDraft(data);
  if (name === "discard") resetForm();
}

function onSubmit(data: unknown) {
  submitOrder(data);
}
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" @submit="onSubmit" @action="onAction" />
</template>
```

The `action` event signature is `(name: string, data: TFormData) => void` —
see [`AsForm`](/api/vue-form#asform) emits.

## Fire an action from the host

A template ref to `<AsForm>` exposes `action(name)`: it fires
a form action as its button would — `action` (or `unsupported-action` for an
id the form doesn't declare) is emitted with the same normalized data.

```vue fragment
<script setup lang="ts">
import { ref } from "vue";

const form = ref<{ action: (name: string) => void }>();
</script>

<template>
  <AsForm ref="form" :def="def" :form-data="formData" :types="types" @action="onAction" />
  <button type="button" @click="form?.action('save-draft')">Save draft</button>
</template>
```

:::

::: react

## Listen with `onAction`

`onAction` of the form is called with the id and the data a submit would send:
normalized (`@normalize.*` applied) and without the navigation fields the form
leaves out — but **not validated**: an action is not a submit, so it runs
whatever the user has typed so far
([Normalized before validation](/forms/validation#normalized-before-validation)).
The form itself keeps what the user typed.

```tsx
import { AsForm, createDefaultTypes, useAsForm, useAsFormDef } from "@atscript/react-form";
import { OrderForm } from "./order-form.as";
import { saveDraft, submitOrder } from "./orders";

const types = createDefaultTypes();

export function Order() {
  const { def, formData } = useAsFormDef(OrderForm);
  const form = useAsForm({
    def,
    formData,
    onSubmit: (data) => submitOrder(data),
    onAction: (name, data) => {
      if (name === "save-draft") saveDraft(data);
      if (name === "discard") void form.reset();
    },
  });
  return <AsForm form={form} types={types} />;
}
```

## Run an action from around the form

`form.action(name)` does what the button of the action does, for a button of your
own in a toolbar or a menu:

```tsx fragment
<button type="button" onClick={() => form.action("save-draft")}>
  Save draft
</button>
```

:::

## Multi-action form

```atscript
@meta.label 'Order'
export interface OrderForm {
    @meta.label 'Item'
    item: string

    @meta.label 'Quantity'
    quantity: number

    @ui.form.action 'save-draft', 'Save draft'
    saveDraft: ui.action

    @ui.form.action 'discard', 'Discard'
    discard: ui.action
}
```

Submit still works as usual. The phantom action fields render as additional
buttons inline with the form. Use grid annotations to control their placement:

```atscript
@ui.form.action 'save-draft', 'Save draft'
@ui.form.grid.colSpan '6'
saveDraft: ui.action

@ui.form.action 'discard', 'Discard'
@ui.form.grid.colSpan '6'
discard: ui.action
```

## Placing actions below the submit button

Action fields render in the form grid **above** the submit button by default, in
declaration order. Add `@ui.form.pushDown` to move a field into its own grid
**below** the submit button instead — the classic "Already have an account?
Sign in" affordance under a sign-up button. Pushed-down fields keep the same
12-column grid, so `@ui.form.order` and `@ui.form.grid.*` apply there too.

```atscript
@meta.label 'Create account'
@ui.form.submit.text 'Create account'
export interface SignUpForm {
    @meta.label 'Email'
    email: string.email

    @meta.label 'Password'
    @ui.type 'password'
    password: string

    @ui.form.pushDown
    @ui.form.attr 'text', 'Already have an account?'
    @ui.form.attr 'align', 'center'
    @ui.form.action 'sign-in', 'Sign in'
    signIn: ui.action
}
```

### Alt-action text and alignment

The default `AsAction` reads two optional props off `@ui.form.attr`, which
forwards arbitrary name/value pairs to the field component:

| `@ui.form.attr`                          | Effect                                                |
| ---------------------------------------- | ----------------------------------------------------- |
| `'text', 'Already have an account?'`     | Text rendered before the action link → `text [link]`. |
| `'align', 'left' \| 'center' \| 'right'` | Alignment of the text + link row. Defaults to `left`. |

`text` / `align` apply to `ui.action` phantom fields (rendered by `AsAction`),
not to the inline-on-input variant below. `@ui.form.pushDown` only controls
_where_ a field renders, not _how_ — combine the two for the centred,
below-submit sign-in link shown above.

These annotations carry into `<AsWfForm>` unchanged: workflow forms render
through `<AsForm>`, and `@atscript/moost-wf` serializes `@ui.form.pushDown` /
`@ui.form.attr` over the HTTP round-trip, so a pushed-down centred alt-action
behaves identically server-driven.

## Inline action on an input field

`@ui.form.action` may also sit on a regular input field (string, password,
number, …) instead of a `ui.action` phantom. It then renders as a link-styled
button in the field's footer, right-aligned next to any error or hint, and
runs the action the same way. Disabling the field also dims the link.

Typical use — a "Forgot password?" link below a password input:

```atscript
@meta.label 'Sign In'
export interface LoginForm {
    @meta.label 'Username'
    username: string

    @meta.label 'Password'
    @ui.type 'password'
    @ui.form.action 'forgot-password', 'Forgot password?'
    password: string
}
```

In a workflow form (`<AsWfForm>`), the action is sent to the server and
resolved there via `@WfAction(Form)`
from `@atscript/moost-wf`:

```ts
@Step("login-credentials")
async enterCredentials(
  @WorkflowParam("context") ctx: LoginCtx,
  @WfAction(LoginForm) action: string | undefined,
  @WfInput({ pass: true }) input?: LoginForm,
) {
  if (action === "forgot-password") {
    ctx.recovery = true;
    return;
  }
  // …normal credential flow
}
```

## Customising the Submit button

The Submit button is rendered by `<AsForm>` itself (not a phantom field). Two
annotations on the root interface customise it:

```atscript
@meta.label 'Registration'
@ui.form.submit.text 'Register'
@ui.form.fn.submit.disabled '(data) => !data.email'
export interface Registration {
    @meta.label 'Email'
    email?: string.email
}
```

- `@ui.form.submit.text` — static label
- `@ui.form.fn.submit.text` — dynamic label (requires `@atscript/ui-fns`)
- `@ui.form.fn.submit.disabled` — dynamic disabled state

To suppress the built-in Submit button entirely (host chrome owns it):

::: vue

```vue
<AsForm :def="def" :form-data="formData" :types="types" hide-submit />
```

Or override the slot:

```vue
<AsForm :def="def" :form-data="formData" :types="types">
  <template #form.submit="{ disabled, text }">
    <MyPrimaryButton type="submit" :disabled>{{ text }}</MyPrimaryButton>
  </template>
</AsForm>
```

A submit button outside of the form names it: `<AsForm id="order" …>` and
`<button form="order">Save</button>`. Enter in a field then submits too.

:::

::: react

```tsx fragment
<AsForm form={form} types={types} hideSubmit />
```

Or put your own button in its place:

```tsx fragment
<AsForm
  form={form}
  types={types}
  renderSubmit={({ text, submitDisabled }) => (
    <MyPrimaryButton type="submit" disabled={submitDisabled}>
      {text}
    </MyPrimaryButton>
  )}
/>
```

A submit button outside of the form names it: `<AsForm id="order" …>` and
`<button form="order">Save</button>`. Enter in a field then submits too, which it
does not with a `type="button"` that calls `form.submit()`.

:::

## Unsupported actions

When the id of an action doesn't match any `@ui.form.action` (or
`@wf.action.withData`) of the form's type, the form reports it as unsupported
instead of running it. Useful as a guard when action ids change.

::: vue

```vue
<AsForm @action="onAction" @unsupported-action="(name) => console.warn('Unknown action:', name)" />
```

:::

::: react

```tsx fragment
<AsForm
  def={def}
  formData={formData}
  types={types}
  onAction={onAction}
  onUnsupportedAction={(name) => console.warn("Unknown action:", name)}
/>
```

:::

## Workflow actions

In a workflow form (`<AsWfForm>`, see [Workflows](/workflows/)),
`@wf.action.withData` is a workflow-aware variant of `@ui.form.action` that
includes the form data with the action invocation. It's recognised by the same
action-routing pipeline — see [Workflow actions](/workflows/actions) for the
full picture.

## The AsAction component

The default `AsAction` component is intentionally minimal:
an optional prefix `text`, then a `<button type="button">` that runs the action
`formAction.id`. The link styling (`as-field-action-link`) sits on the
button itself, so its hover/focus underline stays scoped to the link — not the
whole row — and the row's `align` (left by default) positions it. Swap the
component through the `types` map to use your design system's button.

::: vue

```vue
<script setup lang="ts">
import { createDefaultTypes } from "@atscript/vue-form";
import MyActionButton from "./MyActionButton.vue";

const types = { ...createDefaultTypes(), action: MyActionButton };
</script>
```

The custom component receives the standard `TAsComponentProps` contract —
inspect `formAction` for the id and label, and emit `'action'` with the id:

```vue
<script setup lang="ts">
import type { TAsComponentProps, TAsComponentEmits } from "@atscript/vue-form";

defineProps<TAsComponentProps>();
const emit = defineEmits<TAsComponentEmits>();
</script>

<template>
  <button type="button" class="c8-light" @click="formAction && emit('action', formAction.id)">
    {{ formAction?.label }}
  </button>
</template>
```

See [Custom field components](/forms/custom-components) for the full
`TAsComponentProps` contract.

:::

::: react

It gets `formAction` with the id and the label, and `onAction` to run it:

```tsx
import { createDefaultTypes, type AsComponentProps } from "@atscript/react-form";

export function MyActionButton({ formAction, onAction, className, disabled }: AsComponentProps) {
  if (!formAction) return null;
  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      onClick={() => onAction(formAction.id)}
    >
      {formAction.label}
    </button>
  );
}

export const types = { ...createDefaultTypes(), action: MyActionButton };
```

See [Custom Field Components](/forms/custom-components-react) for all the props.

:::

## Next steps

- [Customization](/forms/customization) — override `AsAction` globally
- [Dynamic fields](/forms/dynamic-fields) — `@ui.form.fn.submit.disabled` and friends
- [Workflow actions](/workflows/actions) — `@wf.action.withData` for partial-data flows
