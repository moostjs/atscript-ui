---
description: Sign in with a passkey, or add one, in a Vue or React form - the button and the autofill, what your server has to make and to check, and what users without passkeys see.
---

# Passkeys

`AsPasskey` is a field with one button: "Sign in with a passkey", or "Create a passkey". A click opens the dialog of the browser, where the user confirms with a fingerprint, a face or a PIN. The answer of the browser goes to your server. More about passkeys: [Web Authentication API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Authentication_API) on MDN.

::: danger The sign-in happens on your server
The component asks the browser and sends the answer, no more. Your server makes the question and [checks the answer](#server). Without this check there is no sign-in: anybody can send an answer.
:::

## Set up

The component is in the same package as the other [sign-in components](./aooth-components#set-up). It needs:

- **the resolver**, as its data comes from functions in the type: [install it](./dynamic-fields#install-the-resolver)
- **https**, or `localhost` while you develop. On any other page the browser has no passkeys.

## Sign in

A form with a password, and a passkey as the shorter way:

```atscript
// src/sign-in.as
@meta.label 'Sign in'
@ui.form.submit.text 'Sign in'
export interface SignIn {
    @meta.label 'Email'
    @ui.form.autocomplete 'username webauthn'
    @meta.required 'Enter your email'
    email: string

    @meta.label 'Password'
    @ui.form.type 'password'
    @ui.form.autocomplete 'current-password'
    @meta.required 'Enter your password'
    password: string

    @ui.form.component 'AsPasskey'
    @ui.form.fn.attr 'request', '(v, data, context) => context.passkey'
    @ui.form.fn.attr 'autofill', '() => true'
    @ui.form.action 'passkey', 'Sign in with a passkey'
    passkey?: string
}
```

`request` is the question of your server: `kind`, and the `options` for the browser with a new random challenge in them. It comes from your page, as the [context](./dynamic-fields#values-from-your-page) of the form:

::: vue

```vue
<!-- src/SignInForm.vue -->
<script setup lang="ts">
import { AsPasskey, type AsPasskeyRequest } from "@atscript/vue-aooth";
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { onMounted, ref } from "vue";
import { SignIn } from "./sign-in.as";

const emit = defineEmits<{ password: [data: SignIn]; signedIn: [] }>();
const types = createDefaultTypes();
const components = { AsPasskey };
const { def, formData } = createAsFormDef(SignIn);
const passkey = ref<AsPasskeyRequest>();
const errors = ref<Record<string, string>>();

async function askServer() {
  const response = await fetch("/auth/passkey/options", { method: "POST" });
  if (response.ok) passkey.value = { kind: "login", options: await response.json() };
}

async function sendPasskey(_action: string, data: Partial<SignIn>) {
  const headers = { "content-type": "application/json" };
  const response = await fetch("/auth/passkey", { method: "POST", headers, body: data.passkey });
  if (response.ok) return emit("signedIn");
  errors.value = { passkey: "We do not know this passkey. Please try again." };
  await askServer(); // each try needs a new question
}

onMounted(askServer);
</script>

<template>
  <AsForm
    :def="def"
    :form-data="formData"
    :form-context="{ passkey }"
    :errors="errors"
    :types="types"
    :components="components"
    @action="sendPasskey"
    @submit="(data) => emit('password', data)"
  />
</template>
```

:::

::: react

```tsx
// src/sign-in-form.tsx
import { AsPasskey, type AsPasskeyRequest } from "@atscript/react-aooth";
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { useEffect, useState } from "react";
import { SignIn } from "./sign-in.as";

const types = createDefaultTypes();
const components = { AsPasskey };

export function SignInForm(props: { onPassword: (data: SignIn) => void; onSignedIn: () => void }) {
  const { def, formData } = useAsFormDef(SignIn);
  const [passkey, setPasskey] = useState<AsPasskeyRequest>();
  const [errors, setErrors] = useState<Record<string, string>>();

  async function askServer() {
    const response = await fetch("/auth/passkey/options", { method: "POST" });
    if (response.ok) setPasskey({ kind: "login", options: await response.json() });
  }

  async function sendPasskey(_action: string, data: Partial<SignIn>) {
    const headers = { "content-type": "application/json" };
    const response = await fetch("/auth/passkey", { method: "POST", headers, body: data.passkey });
    if (response.ok) return props.onSignedIn();
    setErrors({ passkey: "We do not know this passkey. Please try again." });
    await askServer(); // each try needs a new question
  }

  useEffect(() => void askServer(), []);

  return (
    <AsForm
      def={def}
      formData={formData}
      formContext={{ passkey }}
      errors={errors}
      types={types}
      components={components}
      onAction={sendPasskey}
      onSubmit={props.onPassword}
    />
  );
}
```

:::

- **The answer is the value of the field**, as JSON in a text. A click writes it there and runs the [action](./actions), so there is no second button to press.
- **Without `request`, nothing shows.** So the form works while the question is on its way, and for a server that has no passkeys.
- **Give each refused answer a new question.** The field then empties itself, and your error stays until the next click. After a wrong password the question can stay the same.

### In the autofill {#autofill}

With `autofill`, the browser also offers the passkeys when the user clicks into the email. Picking one there does the same as the button. It takes two things:

- `autofill`, only for `kind: "login"`
- `@ui.form.autocomplete 'username webauthn'` at the input for the name or the email. Without `webauthn` the browser offers nothing there.

Here, and wherever the question does not name the passkeys of the user in `allowCredentials`, the browser finds only passkeys that were made to be found, the "discoverable" ones. So let your server set `authenticatorSelection.residentKey` to `"required"` when it [adds one](#add).

After three passkeys from the autofill that your server refused, the form stops offering them there until the page is opened again; the button keeps working.

## Add a passkey {#add}

For a user who is signed in. `kind` is `"add"`, and the form has nothing else to submit, so it goes [without a submit button](./actions#no-submit-button):

```atscript
// src/new-passkey.as
@meta.label 'Add a passkey'
@ui.form.submit.hidden
export interface NewPasskey {
    @meta.label 'Name'
    @ui.form.placeholder 'For example: my laptop'
    name?: string

    @ui.form.component 'AsPasskey'
    @ui.form.fn.attr 'request', '(v, data, context) => context.passkey'
    @ui.form.action 'passkey', 'Create a passkey'
    passkey?: string
}
```

The page is the same as for the sign-in, with addresses of its own on your server, and `{ kind: "add", options }` as the question. The action gets the name and the answer together: send both.

## What the server has to do {#server}

Take a [WebAuthn library](https://passkeys.dev/docs/tools-libraries/libraries/) for your server. It makes the options as JSON, the way `request` takes them, and checks the answers. We change nothing in the options.

**For each question:**

- Make a new random challenge of at least 16 bytes, and keep it on the server: in the session, for a few minutes.
- For a new passkey, put the ids of those that the user has into `excludeCredentials`. Then a device does not get a second one.

**For each answer,** before you sign anybody in or store a passkey:

- **The challenge** is the one you have kept. Take it away at once, so that it counts for one answer only.
- **The origin** is the address of your site, and **the `rpId`** is yours: your domain, such as `shop.example`.
- **The user was verified**, if you ask for `userVerification: "required"`.
- **For a sign-in,** the passkey belongs to an account, and **the signature** fits the public key that you have stored for it.
- **For a new passkey,** the user is signed in, and no account has this passkey yet. Then store its id and its public key.

The complete lists are in the standard: [a new passkey](https://www.w3.org/TR/webauthn-3/#sctn-registering-a-new-credential), and [a sign-in](https://www.w3.org/TR/webauthn-3/#sctn-verifying-assertion).

::: warning The `rpId` belongs to the passkey
A passkey works only for the `rpId` it was made with, and the browser refuses an `rpId` that does not fit the address of the page. On your own machine it is `localhost`, so passkeys made there do not work on your site.
:::

## What the user sees

| When                                                                          | The form shows                                                                                              |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| the user cancels, or waits too long                                           | the button again, without an error                                                                          |
| the browser has no passkeys, or the page has no https                         | with `autofill` nothing, as there are other ways to sign in. Else "This browser does not support passkeys." |
| the device has a passkey for this account already, and you add one            | "This device already has a passkey for this account."                                                       |
| something else goes wrong in the browser, such as an `rpId` that does not fit | "The passkey could not be used. Please try again." The reason is on the console                             |
| the server refuses the answer                                                 | your error, at the field                                                                                    |

Which browsers have passkeys is in the [table of MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_Authentication_API#browser_compatibility). So keep another way to sign in. The texts can be [translated](/guide/i18n).

## In a workflow

In a [workflow](/workflows/) form the question comes from the run on the server. Name it above the form, and send the data with the action:

```atscript
@wf.context.pass 'passkey'
@ui.form.submit.hidden
export interface PasskeyStep {
    @ui.form.component 'AsPasskey'
    @ui.form.fn.attr 'request', '(v, data, context) => context.passkey'
    @ui.form.action 'passkey', 'Sign in with a passkey'
    @wf.action.withData 'passkey'
    passkey?: string
}
```

`context.passkey` holds `{ kind, options }`. When the step refuses an answer, put a new question there before it shows the form again.

## Next steps

- A button of your own: `useAsPasskey()` for [Vue](/api/vue-aooth#useaspasskey) and [React](/api/react-aooth#useaspasskey)
- [Actions](./actions): how the answer reaches your page
- [Sign-In Components](./aooth-components): consents, password rules, codes, other providers
