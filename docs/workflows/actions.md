---
description: Buttons besides the submit button of a step, such as Back or Save for later - declare them, read them on the server, and run them from outside of the form.
---

# Actions

The submit button of a step goes on. An **action** is another button of the same form: "Save for later", "Back",
"Send again". It sends its name to the step, with or without the data of the form.

## Declare an action

An action is a field of the type `ui.action`. The form shows a button there, and the data never has the field:

::: picture
![The form "Where should it go?" with the link "I do not know my zip code" below the zip code, "Save for later" below it, and the button Continue.](/pictures/workflow-actions.webp)

1. **[At an input.](#a-link-below-an-input)**
2. **A field of its own**, in the order of the type.
3. **The submit button** goes on to the next step.

:::

```atscript
@meta.label 'Where should it go?'
@ui.form.submit.text 'Continue'
export interface AddressForm {
    @meta.label 'Street'
    @meta.required 'Enter the street'
    street: string

    @meta.label 'Zip code'
    @expect.pattern '^[0-9]{5}$', '', 'Enter 5 digits'
    zip: string

    // sends the form with it
    @meta.label 'Save for later'
    @wf.action.withData 'saveDraft'
    saveDraft: ui.action
}

@meta.label 'Your order'
export interface ConfirmForm {
    @meta.label 'I have checked the order'
    @meta.required 'Please check the order'
    checked: boolean

    // sends its name only
    @meta.label 'Change the address'
    @ui.form.action 'back'
    back: ui.action
}
```

|                        | `@ui.form.action 'back'`         | `@wf.action.withData 'saveDraft'`                                    |
| ---------------------- | -------------------------------- | -------------------------------------------------------------------- |
| Sends the data         | no                               | yes, as the user has typed it so far                                 |
| What the server checks | that no data came with it        | the fields that are filled. An empty one is no error, a wrong one is |
| In the step            | needs `@WfInput({ pass: true })` | `@WfInput()`                                                         |

## Read it in the step

`@WfAction(Form)` gives the name of the action, or `undefined` for a submit:

```ts fragment
import { finishWf, WfAction, WfInput } from "@atscript/moost-wf";

@Step("address")
address(
  @WorkflowParam("context") ctx: CheckoutContext,
  @WfAction(AddressForm) action: string | undefined, // [!code highlight]
  @WfInput() input: AddressForm,
) {
  if (action === "saveDraft") {
    saveDraft(ctx.customerId, input); // only a part of the address
    ctx.stopped = true;
    finishWf({ message: { level: "success", text: "Saved. Come back any time." } });
    return;
  }
  ctx.address = input;
}
```

An action without data needs `pass: true` and an optional parameter:

```ts fragment
@Step("confirm")
confirm(
  @WorkflowParam("context") ctx: CheckoutContext,
  @WfAction(ConfirmForm) action: string | undefined,
  @WfInput({ pass: true }) _input?: ConfirmForm, // [!code highlight]
) {
  if (action !== "back") ctx.confirmed = true;
}
```

- **Without `pass: true`** the form comes back with an error, and the body of the step does not run.
- **Write `_input?: ConfirmForm`**, not `ConfirmForm | undefined`. TypeScript drops the type of a union, and the step fails
  with `no atscript type available on the parameter`.
- **An action that the form does not declare is refused**, with an error at the form. So a step only ever sees names
  from its own form.

What the step does then is up to you: return to go on, throw `requireInput()` to show the same form again, or
[end the run](/workflows/server-authoring#end-a-run-early).

### Go back

"Back" is a [loop](https://moost.org/wf/schemas#repeat-steps) around the steps:

```ts fragment
@WorkflowSchema<CheckoutContext>([
  "load-cart",
  {
    while: (ctx) => !ctx.confirmed, // [!code highlight]
    steps: [
      "address",
      { id: "payment", condition: (ctx) => Number(ctx.total) > 0 },
      "confirm",
    ],
  },
  "place",
])
```

The address form then starts with the address from before, if you
[fill it from the context](/workflows/context#prefill-an-editable-field-from-context).

## A link below an input

On a field that has a value, the annotation adds a link below the input. The second argument is its text:

```atscript
@meta.label 'Zip code'
@ui.form.action 'findZip', 'I do not know my zip code'
@wf.action.withData 'findZip'
zip: string
```

Only `@ui.form.action` has a text for the link. `@wf.action.withData` next to it, with the **same** id, makes it an
action with data. Two different ids on one field do not compile. More about the look of actions is in
[Forms: Actions](/forms/actions).

## Calling actions from the client {#calling-actions-from-the-client}

`<AsWfForm>` shows the buttons of a step and sends what they declare. There is nothing to do.

### From a button around the form {#from-a-host-around-aswfform}

A dialog has its own "Cancel" or "Back" button. Hide the one of the form with
`@ui.form.fn.hidden '() => true'` and run the action from yours:

::: vue

```vue
<script setup lang="ts">
import { ref } from "vue";
import { AsWfForm } from "@atscript/vue-wf";
import { createDefaultTypes } from "@atscript/vue-form";

const types = createDefaultTypes();
const checkout = ref<InstanceType<typeof AsWfForm>>();
</script>

<template>
  <AsWfForm ref="checkout" path="/api/wf" name="orders/checkout" :types="types" />
  <button v-if="checkout?.supportsAction('back')" type="button" @click="checkout.action('back')">
    Back
  </button>
</template>
```

In the default slot of `<AsWfForm>` the same two functions are `actions.action` and `actions.supportsAction`.

:::

::: react

```tsx
import { AsWfForm, useWfForm, useWfFormState } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";

const types = createDefaultTypes();

export function CheckoutDialog() {
  const wf = useWfForm({ path: "/api/wf", name: "orders/checkout" });
  const canGoBack = useWfFormState((state) => state.supportsAction("back"), wf);
  return (
    <dialog open>
      <AsWfForm wf={wf} types={types} />
      {canGoBack && (
        <button type="button" onClick={() => wf.dispatchAction("back")}>
          Back
        </button>
      )}
    </dialog>
  );
}
```

:::

- **Ask `supportsAction()` first.** It says whether the step on the page declares the action. Its argument is the id
  (`back`), not the name of the field.
- **The data goes along by itself** when the action is declared with data, normalized as at a submit.
- **Closing a dialog does not end the run.** The state waits on the server until it expires. To end it at once, give
  the form an action `cancel` whose step [ends the run](/workflows/server-authoring#end-a-run-early).

With `useWfForm()`, `action(name)` sends a name, `actionWithData(name, data)` your own data, and
`dispatchAction(name)` what the step declares.

An action during a submit does not stop the submit on the server: see
[One request at a time](/workflows/start-and-expire#aborting).

## Next steps

- [Pass Context to the Form](/workflows/context): a text such as "Send again to ann@example.com".
- [`@WfAction`](/api/moost-wf#wfaction-form) in the reference.
