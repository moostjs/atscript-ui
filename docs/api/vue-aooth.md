---
description: The components and rules of @atscript/vue-aooth for forms of sign-in and accounts - consents, password rules, QR codes, a text to copy, buttons for other providers, passkeys.
outline: [2, 3]
framework: vue
counterpart: /api/react-aooth
---

# @atscript/vue-aooth

Six field components for sign-in and accounts, for forms of your own and for those of [Aooth](https://aooth.moost.org/moost/spa-components). How to use them, and **what the server has to check itself**, is in [Sign-In Components](/forms/aooth-components) and [Passkeys](/forms/passkeys).

```bash
npm install @atscript/vue-aooth
```

```ts
import {
  AsConsentArray,
  AsCopy,
  AsPasskey,
  AsPasswordRules,
  AsQrCode,
  AsSsoProviders,
} from "@atscript/vue-aooth";

// For `<AsForm :components="components">`: the names of `@ui.form.component`.
export const components = {
  AsConsentArray,
  AsCopy,
  AsPasskey,
  AsPasswordRules,
  AsQrCode,
  AsSsoProviders,
};
```

Every component also has a file of its own, such as `@atscript/vue-aooth/as-copy`, with the component as the default export. [`AsResolver()`](/api/ui-styles#asresolver) finds them as tags, but the names in `@ui.form.component` need the map above.

## Components

They take the [props of a field component](/api/vue-form#tascomponentprops-v), and those below. A type sets them with [`@ui.form.fn.attr`](/forms/dynamic-fields), which needs the resolver of [`@atscript/ui-fns`](/api/ui-fns#installdynamicresolver). `<AsQrCode>` and `<AsCopy>` show the value of their field, also of a `ui.paragraph`.

### `<AsConsentArray>` {#component-asconsentarray}

Checkboxes for texts that the user has to accept, for a `string[]`. The field holds the ids of the ticked ones, in the order of the clicks. The ids are not checked against your list, so the server has to. With Aooth, the list comes from your [`ConsentStore`](https://aooth.moost.org/moost/consents).

| Prop              | Default | Meaning                                      |
| ----------------- | ------- | -------------------------------------------- |
| `pendingConsents` | —       | The consents to ask for. None: nothing shows |

```typescript
interface AsConsentArrayItem {
  /** What the field holds while the box is ticked. */
  id: string;
  /** `[terms](https://…)` in it becomes a link: only for `http`, `https` and `mailto`. */
  text: string;
  /** Makes the consent a must: the message while it is missing. */
  required?: string;
}
```

The message stands below its own box. The field shows a label only if the type has a `@meta.label`.

### `<AsPasswordRules>` {#component-aspasswordrules}

Shows which rules a password meets, while the user types. It does not stop a weak password from being sent. With Aooth, [`getTransferablePolicies()`](https://aooth.moost.org/user/policy#transferable-policies) makes the rules from those of the server.

| Prop       | Default | Meaning                                                                   |
| ---------- | ------- | ------------------------------------------------------------------------- |
| `policies` | —       | The rules. None: nothing shows                                            |
| `password` | —       | The password: `@ui.form.fn.attr 'password', '(v, data) => data.password'` |

::: warning The rules are code
The browser runs each `rule`. Take them only from a server that you trust, never from what a user has entered.
:::

```typescript
interface AsPasswordRulesPolicy {
  /** A function as a text: `"(password) => password.length >= 12"`. */
  rule: string;
  /** The line that shows. */
  description?: string;
  /** The line when there is no `description`. */
  errorMessage?: string;
}
```

For your CSS, each line has the attribute `data-passed`, `"true"` or `"false"`.

### `<AsQrCode>` {#component-asqrcode}

The text of the field as a QR code. It needs one more package, which the browser loads when the first code shows:

```bash
npm install qrcode
```

| Prop              | Default | Meaning                                                                                                                                                      |
| ----------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `size`            | `192`   | The width in pixels                                                                                                                                          |
| `errorCorrection` | `"M"`   | `"L"`, `"M"`, `"Q"` or `"H"`: how much of the code may be covered                                                                                            |
| `manualSecret`    | `true`  | Shows the secret of an [`otpauth://` address](https://aooth.moost.org/user/mfa#set-it-up) below the code, to type it in. The code has the secret in any case |

Without the package, or for a text that is too long, an error shows in place of the code.

### `<AsCopy>` {#component-ascopy}

A text that is only read, with a button that copies it.

| Prop          | Default                              | Meaning                                                                                                                               |
| ------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `multiline`   | `false`                              | Shows the text line by line, for example [recovery codes](/forms/aooth-components#recovery-codes), and copies it with its line breaks |
| `copyLabel`   | "Copy", in the language of the app   | The text of the button                                                                                                                |
| `copiedLabel` | "Copied", in the language of the app | The same for a moment after a copy                                                                                                    |

When the browser refuses, as on every page without HTTPS, a message asks the user to copy the text by hand.

With `multiline` the text is no input. It can be selected and printed, and a screen reader finds it by the label of the field. From a width of about 480 px on it has two columns.

### `<AsSsoProviders>` {#component-asssoproviders}

Buttons such as "Continue with Google". A click writes the `id` into the field and runs the [action](/forms/actions) of the field. Without `@ui.form.action` it only writes. A field that is disabled or read-only disables the buttons. What the server does then: [Sign In with Google, GitHub or Apple](https://aooth.moost.org/moost/oauth).

| Prop        | Default | Meaning                            |
| ----------- | ------- | ---------------------------------- |
| `providers` | —       | The providers. None: nothing shows |

```typescript
interface AsSsoProvider {
  id: string;
  /** The whole text of the button. */
  text: string;
  /** A CSS class that draws an icon. */
  icon?: string;
  /** A small button below a line with "or". */
  secondary?: boolean;
}
```

[UnoCSS](https://unocss.dev/guide/extracting) does not see an icon that comes from your server: [add its class to the safelist](/styling/icons).

It emits `action` with the name of the action, as every field component does.

### `<AsPasskey>` {#component-aspasskey}

A button that signs in with a passkey or adds one, for a `string`. It asks the browser, writes the answer into the field as JSON, and runs the [action](/forms/actions) of the field. **[Your server](/forms/passkeys#server) has to make the options and to check the answer.**

| Prop       | Default | Meaning                                                                                                                          |
| ---------- | ------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `request`  | —       | What your server asks for. None: nothing shows                                                                                   |
| `autofill` | `false` | Offers the passkeys also in the autofill of the input with `@ui.form.autocomplete 'username webauthn'`. Only for `kind: "login"` |

```typescript
type AsPasskeyRequest =
  | { kind: "login"; options: PublicKeyCredentialRequestOptionsJSON }
  | { kind: "add"; options: PublicKeyCredentialCreationOptionsJSON };
```

The options are those of the browser as JSON: [to sign in](https://developer.mozilla.org/en-US/docs/Web/API/PublicKeyCredentialRequestOptions), [to add one](https://developer.mozilla.org/en-US/docs/Web/API/PublicKeyCredentialCreationOptions). They are handed on as they are.

- The text of the button is that of the action, else the label of the field.
- A new challenge empties the field, takes our error away, and starts the autofill again. An error of your server stays until the next click.
- A disabled, read-only or hidden field asks nothing, and ends a question that is open.
- Several of them on a page take turns: the browser answers one at a time. A click comes before the autofill of all others.
- For your CSS: `as-passkey-btn`, `as-passkey-icon`, `as-passkey-error` below the button, and `as-passkey-note` in its place. The icon is `i-as-passkey`.

It emits `action` as well. Its three texts are `UI_AOOTH_PASSKEY_…` in the [text codes](/api/ui-text-codes). Guide: [Passkeys](/forms/passkeys).

## Composables

### `useAsPasskey()` {#useaspasskey}

```typescript
function useAsPasskey(
  props: UseAsPasskeyProps,
  onAction: (name: string) => void,
): UseAsPasskeyReturn;

interface UseAsPasskeyProps extends Pick<
  TAsComponentProps<string | undefined>,
  "model" | "disabled" | "readonly" | "hidden" | "formAction" | "error"
> {
  request?: AsPasskeyRequest;
  autofill?: boolean;
}

interface UseAsPasskeyReturn {
  /** The server asks, and the browser can: show the button. */
  available: ComputedRef<boolean>;
  /** The browser asks the user, after a click: `start()` does nothing. */
  busy: ComputedRef<boolean>;
  /** Disabled, read-only or hidden: `start()` does nothing. */
  locked: ComputedRef<boolean>;
  /** Why there is no passkey. Without a button: that the browser has none. */
  error: ComputedRef<string | undefined>;
  /** Asks the browser, writes the answer into the field, runs its action. Never rejects. */
  start: () => Promise<void>;
}
```

`<AsPasskey>` without its markup, for a button of your own. Call `start()` in the click itself, not after an `await`: a browser may refuse it later. `error` is ours. The error of your server is `props.error`, so show both:

```vue
<!-- src/PasskeyButton.vue -->
<script setup lang="ts">
import { useAsPasskey, type AsPasskeyRequest } from "@atscript/vue-aooth";
import type { TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<
  TAsComponentProps<string | undefined> & { request?: AsPasskeyRequest; autofill?: boolean }
>();
const emit = defineEmits<{ action: [name: string] }>();
const { available, busy, locked, error, start } = useAsPasskey(props, (name) =>
  emit("action", name),
);
</script>

<template>
  <button v-if="available" type="button" :disabled="locked" :aria-busy="busy" @click="start">
    {{ formAction?.label }}
  </button>
  <p v-if="error" role="alert">{{ error }}</p>
  <p v-if="props.error" role="alert">{{ props.error }}</p>
</template>
```

Put it into `components` under the name of `@ui.form.component`.

The other components have none. For markup of your own take the rules below, and [`<AsFieldShell>`](/api/vue-form#asfieldshell) around it.

## Rules {#rules-for-a-component-of-your-own}

What the components check, for a component of your own that takes the place of one.

### `evaluatePasswordPolicies()` {#evaluatepasswordpolicies}

```typescript
function evaluatePasswordPolicies(
  policies: readonly AsPasswordRulesPolicy[] | undefined,
  password: string | undefined,
  t?: UiT,
): AsPasswordPolicyResult[];

interface AsPasswordPolicyResult {
  description: string;
  passed: boolean;
}
```

The lines of `<AsPasswordRules>`, in the order of the rules. An empty password meets none. A rule that throws is not met, and the console names it once. Pass `t` of [`useAsLocale()`](/api/vue-form#useaslocale-provideaslocale-getter) for rules with texts of their own: a rule gets it as the last argument.

```vue
<script setup lang="ts">
import { evaluatePasswordPolicies, type AsPasswordRulesPolicy } from "@atscript/vue-aooth";
import { useAsLocale, type TAsComponentProps } from "@atscript/vue-form";
import { computed } from "vue";

const props = defineProps<
  TAsComponentProps & { policies?: AsPasswordRulesPolicy[]; password?: string }
>();
const { t } = useAsLocale();
const results = computed(() => evaluatePasswordPolicies(props.policies, props.password, t));
const met = computed(() => results.value.filter(({ passed }) => passed).length);
</script>

<template>
  <meter min="0" :max="results.length" :value="met" />
</template>
```

### `consentRule()` {#consentrule}

```typescript
function consentRule(
  consents: MaybeRefOrGetter<readonly AsConsentArrayItem[] | undefined>,
): (value: readonly string[] | undefined) => true | string;
```

A rule for `rules` of [`useAsField()`](/api/vue-form#useasfield-opts): `true` when every required consent is ticked, else the `required` text of the first that is missing. For a list that comes later, give a function: `consentRule(() => props.pendingConsents)`.
