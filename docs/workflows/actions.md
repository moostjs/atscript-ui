---
outline: deep
---

# Actions

A workflow form's submit button advances the flow. **Actions** are
the other buttons next to it — _resend code_, _save draft_, _use
backup method_, _forgot password_. Each one posts back to the same
step with an `action` name, optionally with form data.

## The two action kinds

| Kind             | Annotation                   | Sends data?                  | Server reads via                                                         |
| ---------------- | ---------------------------- | ---------------------------- | ------------------------------------------------------------------------ |
| Plain action     | `@ui.form.action 'name'`     | No                           | `@WfAction(Form)` param (step skipped unless `@WfInput({ pass: true })`) |
| Action with data | `@wf.action.withData 'name'` | Yes (deep-partial validated) | `@WfAction(Form)` param + `@WfInput()` data                              |

Both render as buttons in the rendered form's action row. Both let
the step keep the user on the same screen, re-render the same form,
finish the flow, or do something arbitrary.

## Declaring actions on the form

Actions are declared as fields on the form type, with the action
annotation:

```atscript
@meta.label 'Verify Identity'
@ui.form.submit.text 'Verify Code'
export interface MfaPincodeForm {
    @meta.label 'Verification Code'
    @ui.form.placeholder '000000'
    @ui.form.autocomplete 'one-time-code'
    @meta.required 'Code is required'
    @expect.minLength 6, '6 digits expected'
    @expect.maxLength 6, '6 digits expected'
    code: string

    // Plain action — no form data.
    @ui.form.action 'resend'
    @meta.label 'Resend Code'
    resend: ui.action

    // Action with data — sends current form fields with deep-partial validation.
    @wf.action.withData 'saveDraft'
    @meta.label 'Save Draft'
    saveDraft: ui.action
}
```

`ui.action` is the type of a field without a value. The form shows a button in
its place, with the text of `@meta.label`, and the data never has the field, so
it needs no `?`. On a field that has a value, the annotation adds a link below
the input instead: a `boolean` would show a checkbox as well.

Only `@ui.form.action` carries a link label. To give an action with data
one — a "Forgot password?" link under a password input that sends the typed
username with it — put both annotations on the field with the **same** id.
The action still sends the form data: `@wf.action.withData` decides, and
`@ui.form.action` only adds the label.

```atscript
@meta.label 'Password'
@ui.type 'password'
@ui.form.action 'forgotPassword', 'Forgot password?'
@wf.action.withData 'forgotPassword'
password: string
```

With `wfPlugin()` installed, the two annotations naming **different** ids on
one field is a compile error: the link would fire an action the field never
declared with data.

## Reading the action on the server

Two ways, mirroring how you read input.

### Decorator: `@WfAction(Form)`

```ts
import { randomInt } from "node:crypto";
import { WfInput, WfAction, useAtscriptWf } from "@atscript/moost-wf";
import { MfaPincodeForm } from "../forms/MfaPincodeForm.as";

@Step("login-verify-otp")
async verifyOtp(
  @WorkflowParam("context") ctx: LoginCtx,
  @WfAction(MfaPincodeForm) action: string | undefined,
  @WfInput({ pass: true }) input?: MfaPincodeForm,
) {
  const wf = useAtscriptWf(MfaPincodeForm);

  if (action === "resend") {
    ctx.otpCode = String(randomInt(100000, 1000000));
    await sendOtpEmail(ctx.email!, ctx.otpCode);
    // Re-pause the same form (no errors) so the user can re-enter the code.
    throw wf.requireInput();
  }

  if (action === "saveDraft") {
    // input here is partial-validated form data from @wf.action.withData.
    await drafts.save(ctx.userId!, input ?? {});
    throw wf.requireInput();
  }

  // No action → normal submit path; input is fully validated.
  if (input!.code !== ctx.otpCode) {
    throw wf.requireInput({ errors: { code: "Invalid code" } });
  }
  return;
}
```

`@WfAction(Form)` returns the action name string, or `undefined` for
a normal submit. The handler dispatches with a regular `switch` / `if`
chain. The form-type argument is required — the decorator validates
the incoming action against the form's `@ui.form.action` /
`@wf.action.withData` whitelist and throws `StepRetriableError` for
unknown actions before the step body runs.

`@WfInput({ pass: true })` opts this step into handling no-data
actions (`@ui.form.action`) without forcing input — the parameter
resolves to `undefined` when a no-data action fires. Without
`pass: true`, the decorator throws on no-data actions.

Use `?:` syntax (`input?: Form`), not a union (`input: Form | undefined`) — the union breaks atscript metadata reflection (TS emits `Object` instead of the AsType for union-typed parameters). `@WfInput({ pass: true })` composes `@Optional()` internally so global validator pipes skip the `undefined` value.

### Composable: `useAtscriptWf()`

For full explicit control (no decorator policy matrix), call the
composable directly:

```ts
import { randomInt } from "node:crypto";
import { useAtscriptWf } from "@atscript/moost-wf";

@Step("login-verify-otp")
async verifyOtp(@WorkflowParam("context") ctx: LoginCtx) {
  const wf = useAtscriptWf(MfaPincodeForm);
  const action = wf.resolveAction();

  if (action === "resend") {
    ctx.otpCode = String(randomInt(100000, 1000000));
    await sendOtpEmail(ctx.email!, ctx.otpCode);
    throw wf.requireInput();
  }

  const input = wf.resolveInput({ partial: action === "saveDraft" ? "deep" : undefined });
  if (action === "saveDraft") {
    await drafts.save(ctx.userId!, input);
    throw wf.requireInput();
  }
  if (input.code !== ctx.otpCode) {
    throw wf.requireInput({ errors: { code: "Invalid code" } });
  }
}
```

`resolveAction()` throws if the action isn't declared on the form
schema; `resolveInput()` throws if input is missing or invalid.
Both return a `StepRetriableError` the workflow engine catches
natively.

## How validation differs per kind

`@WfInput()` inspects the action before validating:

- **No action** (normal submit): full validation; missing required
  fields cause re-pause with errors.
- **`@ui.form.action`** (plain): the step is skipped unless declared
  with `@WfInput({ pass: true })`. With `pass: true`, the parameter
  resolves to `undefined` and the handler runs. Useful for _resend
  code_, _forgot password_, _cancel_.
- **`@wf.action.withData`**: deep-partial validation. The framework
  only checks the fields actually present in the payload — missing
  fields are not "required-failing". Useful for _save draft_ flows
  where the user might be halfway through.

If the action name is not declared on the form, the framework
re-pauses with a `__form` error `"Action "<name>" is not supported"`.

## Calling actions from the client

The client side mirrors the server: the rendered form has buttons
labeled with each action; clicking one sends the action.

### From the default `<AsWfForm>`

Nothing extra to wire — the component reads the form type's
annotations, classifies each action as plain vs with-data (based on
which annotation it carries), and POSTs the right body.

### From `useWfForm()` directly

::: vue

```ts
import { useWfForm } from "@atscript/vue-wf";

const wf = useWfForm({ path: "/wf", name: "auth/login" });

// Plain action — no body besides token + action name.
wf.action("resend");

// Action with data — current form data, validated deep-partial server-side.
wf.actionWithData("saveDraft", currentFormData);

// Either, routed as the current step declares it; without data,
// a withData action sends the step's formData, normalized.
if (wf.supportsAction("saveDraft")) wf.dispatchAction("saveDraft");
```

:::

::: react

```tsx
import { useWfForm, useWfFormState } from "@atscript/react-wf";

export function VerifyActions() {
  const wf = useWfForm({ path: "/wf", name: "auth/login" });
  const canSave = useWfFormState((state) => state.supportsAction("saveDraft"), wf);
  return (
    <>
      {/* Plain action: no body besides token + action name. */}
      <button onClick={() => wf.action("resend")}>Send again</button>
      {/* As the current step declares it: with its data for a withData action. */}
      {canSave && <button onClick={() => wf.dispatchAction("saveDraft")}>Save draft</button>}
    </>
  );
}
```

`wf.actionWithData(name, data)` sends data of your own.

:::

Bodies:

```http
POST /wf
{ "wfs": "<token>", "input": { "action": "resend" } }
```

```http
POST /wf
{ "wfs": "<token>", "input": { "action": "saveDraft", "formData": { "code": "123" } } }
```

`action` and `formData` ride inside the workflow's `input` envelope.
The wf engine wipes `body.input` after each step, so the action is
cleared for free between in-request step transitions — no cleanup
interceptor needed.

### From a host around `<AsWfForm>`

Sometimes the affordance that fires an action lives in the **host**,
not the rendered form — most often a dialog's own _Cancel_ button,
where closing the dialog should _be_ the `cancel` action. Declare the
action on the form and hide its built-in button
(`@ui.form.fn.hidden '() => true'`), then run it from the host:

::: vue

```vue
<script setup lang="ts">
import { ref } from "vue";
import { createDefaultTypes } from "@atscript/vue-form";
import { AsWfForm } from "@atscript/vue-wf";

const types = createDefaultTypes();
const form = ref<InstanceType<typeof AsWfForm>>();
</script>

<template>
  <AsWfForm ref="form" path="/api/auth/flow" name="auth/mfa" :types="types" />

  <!-- Host Cancel button — close ≡ cancel. -->
  <button v-if="form?.supportsAction('cancel')" @click="form.action('cancel')">Cancel</button>
</template>
```

:::

::: react

```tsx
import { AsWfForm, useWfForm, useWfFormState } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";

const types = createDefaultTypes();

export function MfaDialog({ close }: { close: () => void }) {
  const wf = useWfForm({ path: "/api/auth/flow", name: "auth/mfa", onFinished: close });
  const canCancel = useWfFormState((state) => state.supportsAction("cancel"), wf);
  return (
    <dialog open>
      <AsWfForm wf={wf} types={types} />
      {/* The host's own button: closing is cancelling. */}
      {canCancel && (
        <button type="button" onClick={() => wf.dispatchAction("cancel")}>
          Cancel
        </button>
      )}
    </dialog>
  );
}
```

:::

The call classifies the action by itself: a `@wf.action.withData` action
ships the current form payload, **normalized** (`@normalize.*` applied, as a
submit sends it); a plain `@ui.form.action` action ships none — the host
never needs to know which kind it is.

**Gate on `supportsAction(name)`, always.** It is `true` only when the
**current** step's form declares that action id; reused challenge steps
may not whitelist `cancel`, and firing an undeclared action is rejected
server-side. The id is the value in `@ui.form.action 'cancel'` /
`@wf.action.withData 'saveDraft'` — **not** the field name (the field is
typically `cancelAction` while the id is `cancel`), so don't test
`field.name`; `supportsAction('cancel')` does the meta-based check for you.

The payoff is server-side cleanup the host gets for free: a workflow
author can wire the `cancel` action to abort the run and finish its
terminal, so a `swapStrategy("store")`'d wf-state row is reclaimed
immediately instead of lingering until its TTL. That cleanup is
author-wired on the server — firing `cancel` doesn't guarantee it — but
the host needs only to fire the action.

::: vue

Slot-based hosts get the same two wrappers in the `<AsForm>` slot bag's
`actions`, so a custom shell can fire and gate inline without a `ref`:

```vue
<template>
  <AsWfForm path="/api/auth/flow" name="auth/mfa" :types="types">
    <template #default="{ actions }">
      <!-- …custom chrome… -->
      <button v-if="actions.supportsAction('cancel')" @click="actions.action('cancel')">
        Cancel
      </button>
    </template>
  </AsWfForm>
</template>
```

:::

## Common patterns

### Resend a code

```ts
if (action === "resend") {
  ctx.otpCode = String(randomInt(100000, 1000000));
  await sendOtp(ctx.email!, ctx.otpCode);
  throw useAtscriptWf(MfaPincodeForm).requireInput(); // re-render same form, no errors
}
```

### Forgot password (jump to a different flow)

```ts
if (action === "forgotPassword") {
  // Send the browser to the page of the other workflow.
  ctx.recover = true;
  finishWf({
    next: { trigger: "immediate", action: { type: "redirect", target: "/recover" } },
  });
  return;
}
```

`finishWf()` sets the answer and doesn't stop the run, so end it in the schema,
right after this step: `{ break: (ctx) => ctx.recover }`. Without it the next step
runs, as if the user had signed in.

### Switch verification method

```ts
if (action === "useBackup") {
  ctx.mfaMethod = "backup-codes";
  return; // advance — the schema's condition routes us to a different step
}
```

The action handler can do anything a normal step can — set the answer with
`finishWf()` / `abortWf()`, mutate context to flip a branch condition,
or re-pause the same form. The flow stays a flow.

## Where to go next

- [Form Input & Validation](/workflows/form-input) — `@WfInput()`
  and `useAtscriptWf().requireInput()` patterns reused above.
- [Context Passing](/workflows/context) — how the form renderer
  reads context (e.g. to label the _resend_ button with the masked
  email).
- [Forms / Annotations](/forms/annotations) — the full annotation
  reference, including `@ui.form.action`.
