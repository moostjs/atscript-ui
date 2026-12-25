---
description: Your own markup around the steps of a workflow - the state and functions of useWfForm, a complete example, and the keyboard focus.
---

# Your Own Workflow UI

`<AsWfForm>` has slots for its parts. Build your own when the steps go into a layout it does not know, such as a page with
a progress bar and a summary at the side. You keep the requests, the token and the forms, and write the markup.

## `useWfForm()` {#usewfform-composable}

It takes the [options](/workflows/client) of `<AsWfForm>` and has everything but the look.

::: vue

The state is a set of refs: `formDef`, `formData`, `formContext`, `errors`, `formKey`, `loading`, `finished`,
`finishedPayload`, `response`, `error`, `expired`, `token`. The functions are `start`, `restart`, `submit`, `retry`,
`action`, `actionWithData`, `dispatchAction`, `supportsAction`.

:::

::: react

It returns a handle, the same object at every render, with the functions `start`, `restart`, `submit`, `retry`, `action`,
`actionWithData`, `dispatchAction`, `supportsAction` and `getState`. `useWfFormState(select, wf)` reads the state:
`formDef`, `formData`, `formContext`, `errors`, `formKey`, `loading`, `finished`, `finishedPayload`, `response`, `error`,
`expired`, `token`. The component renders again only when the selected value changes.

:::

## Markup of your own {#markup-of-your-own}

A page has four states: the step, the wait, an error without a step, and the end.

::: vue

```vue
<script setup lang="ts">
import { ref } from "vue";
import { AsForm, createDefaultTypes, useAsBusyFocus } from "@atscript/vue-form";
import { AsWfFinish, useWfForm, type WfFormError } from "@atscript/vue-wf";

const types = createDefaultTypes();
const wf = useWfForm({ path: "/api/wf", name: "orders/checkout", persistToken: "session" });
const { formDef, formData, formContext, formKey, errors, loading, finished, expired } = wf;
const { error, finishedPayload, response } = wf;

const step = ref<HTMLElement>();
useAsBusyFocus(
  () => step.value,
  () => loading.value,
);
</script>

<template>
  <div v-if="formDef && formData" ref="step">
    <p v-if="error" role="alert">{{ (error as WfFormError).message }}</p>
    <AsForm
      :key="formKey"
      :def="formDef"
      :form-data="formData"
      :form-context="formContext"
      :errors="errors"
      :loading="loading"
      :types="types"
      @submit="wf.submit"
      @action="wf.dispatchAction"
      @unsupported-action="wf.dispatchAction"
    />
  </div>
  <p v-else-if="loading">One moment…</p>
  <div v-else-if="error" role="alert">
    {{ (error as WfFormError).message }}
    <button type="button" @click="wf.retry()">{{ expired ? "Start over" : "Try again" }}</button>
  </div>
  <AsWfFinish v-else-if="finished" :payload="finishedPayload" :response="response" />
</template>
```

:::

::: react

`<AsWfRoot>` hands the workflow to the components inside. They read it with `useWfFormState()` and act on it with
`useWfFormContext()`:

```tsx
import {
  AsWfFinish,
  AsWfRoot,
  useWfFocus,
  useWfFormContext,
  useWfFormState,
} from "@atscript/react-wf";
import { AsForm, createDefaultTypes } from "@atscript/react-form";

const types = createDefaultTypes();

export function Checkout() {
  return (
    <AsWfRoot path="/api/wf" name="orders/checkout" persistToken="session">
      <Screen />
    </AsWfRoot>
  );
}

function Screen() {
  const wf = useWfFormContext();
  const state = useWfFormState();
  const screen = useWfFocus();
  if (state.finished) {
    return <AsWfFinish payload={state.finishedPayload} response={state.response} />;
  }
  if (!state.formDef && !state.error) return <p>One moment…</p>;
  return (
    <div ref={screen}>
      {state.error && <p role="alert">{state.error.message}</p>}
      {state.formDef ? (
        <AsForm
          key={state.formKey}
          def={state.formDef}
          formData={state.formData!}
          formContext={state.formContext}
          errors={state.errors}
          loading={state.loading}
          types={types}
          onSubmit={(data) => void wf.submit(data)}
          onAction={(name, data) => void wf.dispatchAction(name, data)}
          onUnsupportedAction={(name, data) => void wf.dispatchAction(name, data)}
        />
      ) : (
        <button type="button" onClick={() => wf.retry()}>
          {state.expired ? "Start over" : "Try again"}
        </button>
      )}
    </div>
  );
}
```

:::

- **`formKey` is the `key` of the form.** Each new step is a new form. The same step with errors keeps its key, and with it
  what the user typed.
- **Show an error in both places**: above the step, and alone with a button. A page that shows "the step, or else a
  spinner" spins for ever once a run is gone.
- **`loading`** locks the form during a request. The form of the last step stays until the answer is there.
- **Both action events** go to `dispatchAction()`, which sends an action as the step declares it.
- **`<AsWfFinish>`** runs [redirects and countdowns](/workflows/finish-screens). If you leave it out, that is your part.

To replace the fields too, use [the form in your own layout](/forms/own-ui) in place of `<AsForm>`.

## Keyboard focus {#keyboard-focus}

A form that is locked during a request loses the focus.

::: vue

`useAsBusyFocus` of `@atscript/vue-form` brings it back. Give it the element around the step, which stays on the page while
the form in it changes. The button of an error screen of yours is not covered: focus it yourself.

:::

::: react

`useWfFocus()` brings it back. Its ref goes to the element around the step, which stays on the page while the form in it
changes.

:::

- The same step comes back: the focus returns to where it was.
- A new step: the first field that can be edited, a wrong one first.
- An error without a step: its button.
- A finish with buttons: the first one.

The focus does not move at the first start, so a workflow in the middle of a page does not take it. It also stays where it
is when the user has gone to something outside of the workflow. `<AsWfForm>` does all of this.

## Next steps

- [Actions](/workflows/actions#from-a-host-around-aswfform): buttons outside of the form.
- [Starts, Retries and Expired Runs](/workflows/start-and-expire): the functions in detail.
- Reference: [`useWfForm` in Vue](/api/vue-wf#composable-usewfform), [in React](/api/react-wf#usewfform-options).
