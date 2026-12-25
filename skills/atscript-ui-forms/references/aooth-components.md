# Sign-in components

`@atscript/vue-aooth`, `@atscript/react-aooth`: six field components for accounts. Sign-in, sign-up, codes and invitations with their server are ready in Aooth (https://aooth.moost.org), whose forms name the components as below. In a form of your own:

```ts
// React: from "@atscript/react-aooth"
import {
  AsConsentArray,
  AsCopy,
  AsPasskey,
  AsPasswordRules,
  AsQrCode,
  AsSsoProviders,
} from "@atscript/vue-aooth";

export const components = {
  AsConsentArray,
  AsCopy,
  AsPasskey,
  AsPasswordRules,
  AsQrCode,
  AsSsoProviders,
};
```

Pass it as `components`. Their lists come from functions, so `installDynamicResolver()` is needed ([dynamic-fields.md](dynamic-fields.md#install)). Styles: with UnoCSS by themselves, else `@atscript/ui-styles/css/all` (or `css/aooth` without tables and workflows).

```atscript
// src/sign-up.as
@meta.label 'Create an account'
export interface SignUp {
    @meta.label 'Password'
    @ui.form.type 'password'
    @ui.form.autocomplete 'new-password'
    @meta.required 'Choose a password'
    password: string

    @ui.form.component 'AsPasswordRules'
    @ui.form.fn.attr 'policies', '(v, data, context) => context.policies'
    @ui.form.fn.attr 'password', '(v, data) => data.password'
    passwordRules: ui.paragraph

    @ui.form.component 'AsConsentArray'
    @ui.form.fn.attr 'pendingConsents', '(v, data, context) => context.consents'
    consents: string[]
}
```

```ts
// the formContext of the form
export const context = {
  policies: [
    { rule: "(v) => v.length >= 12", description: "At least 12 characters" },
    { rule: "(v) => /[0-9]/.test(v)", description: "A digit" },
  ],
  consents: [
    {
      id: "terms",
      text: "I accept the [terms](https://shop.example/terms)",
      required: "Please accept the terms", // the message; leave it out when it is no must
    },
    { id: "news", text: "Send me offers by email" },
  ],
};
```

**The server checks both again.** `AsPasswordRules` only shows: a weak password is sent too. Consents are checked in the browser only, and the ids not against your list. The steps of `@aooth/auth-moost` do it, a route of your own has to.

```atscript
export interface Authenticator {
    @meta.label 'Scan this code'
    @ui.form.component 'AsQrCode'
    @ui.form.fn.value '(v, data, context) => context.uri'
    qrCode: ui.paragraph

    @meta.label 'Your recovery code'
    @ui.form.component 'AsCopy'
    @ui.form.fn.value '(v, data, context) => context.recoveryCode'
    recoveryCode: ui.paragraph
}

export interface Login {
    @ui.form.component 'AsSsoProviders'
    @ui.form.action 'sso', 'Continue'
    @ui.form.fn.attr 'providers', '(v, data, context) => context.providers'
    provider?: string
}
```

Recovery codes, one per line. Show them once, and let the user confirm that they are saved. Only then they count:

```atscript
@ui.form.submit.text 'I have saved them'
export interface RecoveryCodes {
    @meta.label 'Recovery codes'
    @ui.form.component 'AsCopy'
    @ui.form.fn.attr 'multiline', '() => true'
    @ui.form.fn.value '(v, data, context) => context.codes.join("\n")'
    codes: ui.paragraph
}
```

| Component         | Field                               | Attributes, know                                                                                                                                                                                                                                |
| ----------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AsPasswordRules` | `ui.paragraph`                      | `policies: { rule, description?, errorMessage? }[]`, `password`. A rule sees the password only. **Rules are code**: only from your server; a strict Content-Security-Policy blocks them. Each line has `data-passed`                            |
| `AsConsentArray`  | `string[]`: ids of the ticked boxes | `pendingConsents: { id, text, required? }[]`. Links in the text: `http`, `https`, `mailto`. A label only with `@meta.label`                                                                                                                     |
| `AsQrCode`        | `ui.paragraph` or text              | `npm install qrcode`. `size` (192), `errorCorrection` (`'M'`), `manualSecret`: the secret of an `otpauth://` address stands below; `'() => false'` leaves it out                                                                                |
| `AsCopy`          | `ui.paragraph` or text              | `copyLabel`, `copiedLabel`; `multiline`: a text of several lines, such as recovery codes. Copying needs HTTPS                                                                                                                                   |
| `AsPasskey`       | `string`                            | `request: { kind: "login" \| "add", options }`, `autofill`: [below](#passkeys)                                                                                                                                                                  |
| `AsSsoProviders`  | `string`                            | `providers: { id, text, icon?, secondary? }[]`. **One click** writes the id and runs the `@ui.form.action`, whose data has the id. Without the action it only selects. `text` is the whole button; `icon` is a CSS class: safelist it in UnoCSS |

- Without a list, `AsConsentArray`, `AsPasswordRules` and `AsSsoProviders` show nothing; `AsPasskey` neither without a `request`.
- Texts with `@ui.form.attr 'copyLabel', 'Copy the code'`; numbers, `true` and `false` with `@ui.form.fn.attr 'size', '() => 240'`.
- `ui.paragraph` sends nothing. To send the value too: a `string` with `@meta.readonly` and `@ui.form.fn.value`. The server must not trust it.
- **In a workflow** name each value above the form with `@wf.context.pass 'policies'`, else it is missing in the browser; for the providers also `@wf.action.withData 'sso'` next to `@ui.form.action`, so that the id goes to the server.

**Markup of your own.** The rules are functions: `evaluatePasswordPolicies(policies, password, t)` → `{ description, passed }[]`, and `consentRule(() => props.pendingConsents)` as a rule of `useAsField` / `useAsCustomField`. React also has `useAsConsentArray`, `useAsSsoProviders`, `useAsQrCode`, `useAsCopy`. For passkeys both have `useAsPasskey`.

## Passkeys

`AsPasskey` asks the browser and sends its answer with the action of the field. **The server makes the challenge and checks the answer; without that check there is no sign-in.** Never write one that only reads the answer.

```atscript
// src/sign-in.as
export interface SignIn {
    @meta.label 'Email'
    @ui.form.autocomplete 'username webauthn'
    email: string

    @meta.label 'Password'
    @ui.form.type 'password'
    @ui.form.autocomplete 'current-password'
    password: string

    @ui.form.component 'AsPasskey'
    @ui.form.fn.attr 'request', '(v, data, context) => context.passkey'
    @ui.form.fn.attr 'autofill', '() => true'
    @ui.form.action 'passkey', 'Sign in with a passkey'
    passkey?: string
}

// for a user who is signed in
@ui.form.submit.hidden
export interface NewPasskey {
    @meta.label 'Name'
    name?: string

    @ui.form.component 'AsPasskey'
    @ui.form.fn.attr 'request', '(v, data, context) => context.passkey'
    @ui.form.action 'passkey', 'Create a passkey'
    passkey?: string
}
```

Vue (React: the same with `useState`, `useEffect`, `onAction`):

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
  await askServer(); // each try needs a new challenge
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

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Server, each question:** a new random challenge (16 bytes or more), kept on the server for a few minutes. `options` is the JSON of a WebAuthn library, handed on as it is.                                                                                                                                                                                                                            |
| 2   | **Server, each answer:** the challenge is the kept one, taken away at once; origin and `rpId` are yours; the user was verified if you require it. Sign-in: the passkey belongs to an account, the signature fits its stored public key. New passkey: the user is signed in, the id is not registered yet; store id and public key. Take a library: https://passkeys.dev/docs/tools-libraries/libraries/ |
| 3   | **A refused answer needs a new challenge** in the new `request`: the field empties itself, the autofill starts again, your error at the field stays until the next click. After a wrong password the challenge can stay.                                                                                                                                                                                |
| 4   | **Autofill** needs `autofill`, `kind: "login"` and `webauthn` in the autocomplete of the user name. It finds only discoverable passkeys: `authenticatorSelection.residentKey: "required"` when adding.                                                                                                                                                                                                  |
| 5   | **https or `localhost`**, and an `rpId` that fits the address of the page.                                                                                                                                                                                                                                                                                                                              |
| 6   | A browser without passkeys: nothing with `autofill`, else a text. Keep another way to sign in. A cancel shows no error.                                                                                                                                                                                                                                                                                 |
| 7   | `excludeCredentials` with the user's passkeys, when adding: the device then says that it has one.                                                                                                                                                                                                                                                                                                       |
| 8   | In a workflow: `@wf.context.pass 'passkey'` above the form, `@wf.action.withData 'passkey'` at the field.                                                                                                                                                                                                                                                                                               |

**A button of your own:** `useAsPasskey` gives `available` (show the button), `busy`, `locked`, `error`, `start()`. Vue: `useAsPasskey(props, (name) => emit("action", name))`, all but `start` are refs. React: `useAsPasskey(props)` with `AsPasskeyProps`, plain values. Call `start()` in the click itself, not after an `await`. Show `error` and `props.error`.
