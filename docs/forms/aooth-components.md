---
description: Five field components for sign-in and accounts in Vue and React - consents, the rules of a password, a QR code, a text to copy, and buttons for Google and other providers.
---

# Sign-In Components

`@atscript/vue-aooth` and `@atscript/react-aooth` have five components that forms for accounts need:

| Component         | Shows                                                    |
| ----------------- | -------------------------------------------------------- |
| `AsConsentArray`  | a checkbox for each text that the user has to accept     |
| `AsPasswordRules` | the rules of a password, ticked off while the user types |
| `AsQrCode`        | a QR code, for example for an authenticator app          |
| `AsCopy`          | a text, or a list of codes, with a button that copies it |
| `AsSsoProviders`  | buttons such as "Continue with Google"                   |

A sixth one, `AsPasskey`, signs in with a fingerprint, a face or a PIN. It has a page of its own: [Passkeys](./passkeys).

The five are made for the forms of [Aooth](https://aooth.moost.org/guide/what), the sister project for sign-in and permissions. There you have the forms already: put the components under their own names into `components`, as in [Render the Forms](https://aooth.moost.org/moost/spa-components). This page shows how to use them in a form of yours.

**With Aooth itself** take its version 0.2.101 or newer, together with Atscript DB 0.1.267 or newer: all versions are listed for [Vue](/guide/installation#versions) and [React](/guide/installation-react#versions).

## Set up

::: vue

```bash
npm install @atscript/vue-aooth
```

```ts
// src/account-components.ts
import {
  AsConsentArray,
  AsCopy,
  AsPasswordRules,
  AsQrCode,
  AsSsoProviders,
} from "@atscript/vue-aooth";

export const components = {
  AsConsentArray,
  AsCopy,
  AsPasswordRules,
  AsQrCode,
  AsSsoProviders,
};
```

:::

::: react

```bash
npm install @atscript/react-aooth
```

```ts
// src/account-components.ts
import {
  AsConsentArray,
  AsCopy,
  AsPasswordRules,
  AsQrCode,
  AsSsoProviders,
} from "@atscript/react-aooth";
import type { AsFieldComponents } from "@atscript/react-form";

export const components: AsFieldComponents = {
  AsConsentArray,
  AsCopy,
  AsPasswordRules,
  AsQrCode,
  AsSsoProviders,
};
```

:::

- The components get their data from functions in the type. So [install the resolver](./dynamic-fields#install-the-resolver).
- With [UnoCSS](https://unocss.dev/) the styles come by themselves. Of the [pre-built files](/styling/prebuilt-css), `css/all` has them, and `css/aooth` when your app has no tables and no workflows.

## Choose a password, accept the terms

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

::: picture
![The form "Create an account": a password, below it "At least 12 characters" with a green tick and "A digit" without one, then two checkboxes, "I accept the terms" and "Send me offers by email".](/pictures/forms-sign-up.webp)

1. **`AsPasswordRules`** ticks off each rule while the user types.
2. **`AsConsentArray`** has a box for each text. The first one is a must.

:::

The rules and the texts come from your page, as the [context](./dynamic-fields#values-from-your-page) of the form:

::: vue

```vue
<!-- src/SignUpForm.vue -->
<script setup lang="ts">
import type { AsConsentArrayItem, AsPasswordRulesPolicy } from "@atscript/vue-aooth";
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { components } from "./account-components";
import { SignUp } from "./sign-up.as";

const emit = defineEmits<{ submit: [account: SignUp] }>();
const types = createDefaultTypes();
const { def, formData } = createAsFormDef(SignUp);

const policies: AsPasswordRulesPolicy[] = [
  { rule: "(v) => v.length >= 12", description: "At least 12 characters" },
  { rule: "(v) => /[0-9]/.test(v)", description: "A digit" },
];
const consents: AsConsentArrayItem[] = [
  {
    id: "terms",
    text: "I accept the [terms](https://shop.example/terms)",
    required: "Please accept the terms",
  },
  { id: "news", text: "Send me offers by email" },
];
</script>

<template>
  <AsForm
    :def="def"
    :form-data="formData"
    :form-context="{ policies, consents }"
    :types="types"
    :components="components"
    @submit="(account) => emit('submit', account)"
  />
</template>
```

:::

::: react

```tsx
// src/sign-up-form.tsx
import type { AsConsentArrayItem, AsPasswordRulesPolicy } from "@atscript/react-aooth";
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { components } from "./account-components";
import { SignUp } from "./sign-up.as";

const types = createDefaultTypes();

const policies: AsPasswordRulesPolicy[] = [
  { rule: "(v) => v.length >= 12", description: "At least 12 characters" },
  { rule: "(v) => /[0-9]/.test(v)", description: "A digit" },
];
const consents: AsConsentArrayItem[] = [
  {
    id: "terms",
    text: "I accept the [terms](https://shop.example/terms)",
    required: "Please accept the terms",
  },
  { id: "news", text: "Send me offers by email" },
];

export function SignUpForm({ save }: { save: (account: SignUp) => void }) {
  const { def, formData } = useAsFormDef(SignUp);
  return (
    <AsForm
      def={def}
      formData={formData}
      formContext={{ policies, consents }}
      types={types}
      components={components}
      onSubmit={save}
    />
  );
}
```

:::

::: danger The server has to check both again
`AsPasswordRules` only shows the rules: the form is sent with a weak password too. The consents are checked in the browser only, and anybody can send a request without them.

The steps that come with `@aooth/auth-moost` check both on the server. A [step of your own](https://aooth.moost.org/moost/custom-steps), or a route, that takes a password or consents has to do it itself: the password with [`checkPolicies()`](https://aooth.moost.org/user/policy#when-a-rule-fails) of `UserService`, as `createUser()` accepts any, and the consents against your own list.
:::

### AsPasswordRules

`policies` is the list of rules, and `password` the text to check. Each rule has:

| Field          | Meaning                                                                        |
| -------------- | ------------------------------------------------------------------------------ |
| `rule`         | a function as a text. It gets the password, and returns `true` when it is good |
| `description`  | the line that shows                                                            |
| `errorMessage` | the line when there is no `description`                                        |

With Aooth on the server, [`getTransferablePolicies()`](https://aooth.moost.org/user/policy#transferable-policies) makes this list from the rules that the server uses.

- While the password is empty, no rule is ticked off. A rule that throws is never ticked off.
- A rule sees only the password, no other field.
- The browser runs the texts as code. Take them only from your own server, and see [Security](./dynamic-fields#security) for a Content-Security-Policy.

### AsConsentArray

The field holds the `id` of each box that is ticked, `["terms", "news"]`. `pendingConsents` is the list. With Aooth it comes from your [`ConsentStore`](https://aooth.moost.org/moost/consents), which also keeps the answers. Each entry has:

| Field      | Meaning                                                                                 |
| ---------- | --------------------------------------------------------------------------------------- |
| `id`       | what the field holds                                                                    |
| `text`     | the text next to the box. `[terms](https://…)` in it becomes a link                     |
| `required` | makes the consent a must, and is the message when it is missing. Leave it out otherwise |

- Only addresses with `http`, `https` and `mailto` become links. Any other stays as it is written.
- Without a list, nothing shows. So the field can stand in a form that asks only from time to time.
- The names of the boxes are enough: the field shows a label only if it has a `@meta.label`.

## A QR code and a text to copy

```atscript
// src/authenticator.as
@meta.label 'Set up the authenticator app'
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
```

::: picture
![At the left "Set up the authenticator app" with a QR code, its secret as a text, and one recovery code with the button Copy. At the right "Save your recovery codes" with six codes in a box and the button Copy.](/pictures/forms-codes.webp)

1. **`AsQrCode`** and **`AsCopy`**, as in this type.
2. **`AsCopy`** with several lines, for [recovery codes](#recovery-codes).

:::

`AsQrCode` needs one more package. The app loads it when the first code shows:

```bash
npm install qrcode
```

For an address that starts with `otpauth://`, its secret stands below the code as a text, for users who cannot scan. How a server makes this address and checks the first code is in [Authenticator Apps](https://aooth.moost.org/user/mfa#set-it-up).

::: warning Others may see the screen
In a call with a shared screen the secret can be read. `@ui.form.fn.attr 'manualSecret', '() => false'` leaves the text out. The code itself still has it.
:::

| Attribute                  | Of         | Meaning                                                                        |
| -------------------------- | ---------- | ------------------------------------------------------------------------------ |
| `size`                     | `AsQrCode` | the width in pixels, with the light border that a scanner needs. Default `192` |
| `errorCorrection`          | `AsQrCode` | `'L'`, `'M'`, `'Q'` or `'H'`: how much of it may be covered. Default `'M'`     |
| `manualSecret`             | `AsQrCode` | `false` leaves the secret out. Default `true`                                  |
| `multiline`                | `AsCopy`   | `true` shows the text line by line. Default `false`: one line                  |
| `copyLabel`, `copiedLabel` | `AsCopy`   | the text of the button, before and after. Default "Copy" and "Copied"          |

Set them with `@ui.form.attr 'copyLabel', 'Copy the code'`, and a number, `true` or `false` with `@ui.form.fn.attr`, as above.

When the browser does not allow to copy, a message asks the user to select the text. A page without HTTPS never allows it.

### Recovery codes {#recovery-codes}

With `multiline`, `AsCopy` shows a text line by line, for example the codes for signing in without the phone:

```atscript
// src/recovery-codes.as
@meta.label 'Save your recovery codes'
@meta.description 'They are shown only this once: save or print them now.'
@ui.form.submit.text 'I have saved them'
export interface RecoveryCodes {
    @meta.label 'Recovery codes'
    @ui.form.component 'AsCopy'
    @ui.form.fn.attr 'multiline', '() => true'
    @ui.form.fn.value '(v, data, context) => context.codes.join("\n")'
    codes: ui.paragraph
}
```

The codes stand in two columns where there is room. The button copies all of them, one per line. On paper they are black on white, without the button.

::: warning Show such codes once, and let the user confirm that they are saved
Here the submit button does it. Let the codes count only after it, and keep only their hashes on the server.
:::

The sign-in flows of Aooth do all this for you when you switch the codes on: see [Recovery codes](https://aooth.moost.org/moost/recovery-codes) in its docs.

### Show a value without storing it {#phantom-vs-data-bound}

`ui.paragraph` is a field without data: it shows the value and sends nothing. To send the value too, take a field with data:

```atscript
@ui.form.component 'AsCopy'
@meta.readonly
@ui.form.fn.value '(v, data, context) => context.link'
link: string
```

Your server must not trust it: a request can hold another value.

## Buttons for other providers {#sso}

```atscript
// src/login.as
export interface Login {
    @ui.form.component 'AsSsoProviders'
    @ui.form.action 'sso', 'Continue'
    @ui.form.fn.attr 'providers', '(v, data, context) => context.providers'
    provider?: string
}
```

A click writes the `id` of the provider into the field and runs the [action](./actions), so there is no second button to press. The action gets the data with the `id` in it.

| Field       | Meaning                                                                                                                     |
| ----------- | --------------------------------------------------------------------------------------------------------------------------- |
| `id`        | what the field holds after the click                                                                                        |
| `text`      | the whole text of the button: "Continue with Google"                                                                        |
| `icon`      | a CSS class that draws an icon. UnoCSS does not see it in a list from your server: [add it to the safelist](/styling/icons) |
| `secondary` | `true` makes a small button below a line with "or"                                                                          |

Without a list, nothing shows. Without `@ui.form.action`, a click only selects. How the sign-in goes on is a part of the server: [Google, GitHub and others](https://aooth.moost.org/moost/oauth).

## In a workflow

In a [workflow](/workflows/) form the values come from the run on the server. Name each one with `@wf.context.pass 'policies'` above the form, or it is missing in the browser: [Pass Context to the Form](/workflows/context). For the buttons of the providers add `@wf.action.withData 'sso'`, so that the `id` goes to the server.

## Next steps

- [Passkeys](./passkeys): sign in without a password
- [Render the Forms](https://aooth.moost.org/moost/spa-components) of Aooth: sign-in, sign-up, codes and a forgotten password
- [Your Own Field Component](./custom-components). The rules of the two lists are functions too: [Vue](/api/vue-aooth#rules-for-a-component-of-your-own), [React](/api/react-aooth#rules)
- [Dynamic Fields](./dynamic-fields): the functions in the types
