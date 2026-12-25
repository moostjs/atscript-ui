---
description: The components, hooks and rules of @atscript/react-aooth for forms of sign-in and accounts - consents, password rules, QR codes, a text to copy, buttons for other providers, passkeys.
outline: [2, 3]
framework: react
counterpart: /api/vue-aooth
---

# @atscript/react-aooth

Six field components for sign-in and accounts, for forms of your own and for those of [Aooth](https://aooth.moost.org/moost/spa-components). How to use them, and **what the server has to check itself**, is in [Sign-In Components](/forms/aooth-components) and [Passkeys](/forms/passkeys).

```bash
npm install @atscript/react-aooth
```

```ts
import {
  AsConsentArray,
  AsCopy,
  AsPasskey,
  AsPasswordRules,
  AsQrCode,
  AsSsoProviders,
} from "@atscript/react-aooth";
import type { AsFieldComponents } from "@atscript/react-form";

// For `<AsForm components={components}>`: the names of `@ui.form.component`.
export const components: AsFieldComponents = {
  AsConsentArray,
  AsCopy,
  AsPasskey,
  AsPasswordRules,
  AsQrCode,
  AsSsoProviders,
};
```

Every component also has a file of its own, such as `@atscript/react-aooth/as-copy`.

## Components

They take the [props of a field component](/api/react-form#ascomponentprops-v), and those below. A type sets them with [`@ui.form.fn.attr`](/forms/dynamic-fields), which needs the resolver of [`@atscript/ui-fns`](/api/ui-fns#installdynamicresolver). The type of the props of a component is `As…Props`, such as `AsCopyProps`. `<AsQrCode>` and `<AsCopy>` show the value of their field, also of a `ui.paragraph`.

### `<AsConsentArray>` {#asconsentarray}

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

### `<AsPasswordRules>` {#aspasswordrules}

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

### `<AsQrCode>` {#asqrcode}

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

### `<AsCopy>` {#ascopy}

A text that is only read, with a button that copies it.

| Prop          | Default                              | Meaning                                                                                                                               |
| ------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `multiline`   | `false`                              | Shows the text line by line, for example [recovery codes](/forms/aooth-components#recovery-codes), and copies it with its line breaks |
| `copyLabel`   | "Copy", in the language of the app   | The text of the button                                                                                                                |
| `copiedLabel` | "Copied", in the language of the app | The same for a moment after a copy                                                                                                    |

When the browser refuses, as on every page without HTTPS, a message asks the user to copy the text by hand.

With `multiline` the text is no input. It can be selected and printed, and a screen reader finds it by the label of the field. From a width of about 480 px on it has two columns.

### `<AsSsoProviders>` {#asssoproviders}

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

### `<AsPasskey>` {#aspasskey}

A button that signs in with a passkey or adds one, for a `string`. It asks the browser, writes the answer into the field as JSON, and runs the [action](/forms/actions) of the field. **[Your server](/forms/passkeys#server) has to make the options and to check the answer.**

| Prop       | Default | Meaning                                                                                                                          |
| ---------- | ------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `request`  | —       | What your server asks for. None: nothing shows                                                                                   |
| `autofill` | —       | Offers the passkeys also in the autofill of the input with `@ui.form.autocomplete 'username webauthn'`. Only for `kind: "login"` |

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

Its three texts are `UI_AOOTH_PASSKEY_…` in the [text codes](/api/ui-text-codes). Guide: [Passkeys](/forms/passkeys).

## Hooks

The components without their markup.

### `useAsConsentArray()` {#useasconsentarray}

```typescript
function useAsConsentArray(props: AsConsentArrayProps): UseAsConsentArrayReturn;

interface UseAsConsentArrayReturn {
  rows: AsConsentArrayRow[];
  /** For the element around the checkboxes. */
  groupProps: AsGroupUseProps;
  /** `undefined` when the type has no `@meta.label`. */
  label: string | undefined;
  /** Whether to show what is missing. */
  showsErrors: boolean;
}

interface AsConsentArrayRow {
  item: AsConsentArrayItem;
  /** The text, with the links in it. */
  segments: ConsentSegment[];
  error: string | undefined;
  errorId: string;
  /** For the `<input type="checkbox">`. */
  inputProps: InputHTMLAttributes<HTMLInputElement>;
}

type ConsentSegment =
  | { kind: "text"; value: string }
  | { kind: "link"; label: string; href: string };
```

For the component of a `string[]` field: pass its props. It also adds the rule for the required ones to the form.

### `useAsSsoProviders()` {#useasssoproviders}

```typescript
function useAsSsoProviders(props: AsSsoProvidersProps): UseAsSsoProvidersReturn;

interface UseAsSsoProvidersReturn {
  /** The providers without `secondary`, and those with it. */
  primary: AsSsoProvider[];
  secondary: AsSsoProvider[];
  /** The field is disabled or read-only: `select()` does nothing. Disable the buttons. */
  locked: boolean;
  /** Writes the id into the field and runs its action. */
  select: (provider: AsSsoProvider) => void;
}
```

### `useAsPasskey()` {#useaspasskey}

```typescript
function useAsPasskey(props: AsPasskeyProps): UseAsPasskeyReturn;

interface UseAsPasskeyReturn {
  /** The server asks, and the browser can: show the button. */
  available: boolean;
  /** The browser asks the user, after a click: `start()` does nothing. */
  busy: boolean;
  /** Disabled, read-only or hidden: `start()` does nothing. */
  locked: boolean;
  /** Why there is no passkey. Without a button: that the browser has none. */
  error: string | undefined;
  /** Asks the browser, writes the answer into the field, runs its action. Never rejects. */
  start: () => Promise<void>;
}
```

`<AsPasskey>` without its markup, for a button of your own. Call `start()` in the click itself, not after an `await`: a browser may refuse it later. `error` is ours. The error of your server is `props.error`, so show both:

```tsx
import { useAsPasskey, type AsPasskeyProps } from "@atscript/react-aooth";

export function PasskeyButton(props: AsPasskeyProps) {
  const { available, busy, locked, error, start } = useAsPasskey(props);
  return (
    <>
      {available && (
        <button type="button" disabled={locked} aria-busy={busy} onClick={() => void start()}>
          {props.formAction?.label}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {props.error && <p role="alert">{props.error}</p>}
    </>
  );
}
```

Put it into `components` under the name of `@ui.form.component`.

### `useAsQrCode()` {#useasqrcode}

```typescript
function useAsQrCode(options: UseAsQrCodeOptions): UseAsQrCodeReturn;

interface UseAsQrCodeOptions {
  /** The text, such as an `otpauth://` address. */
  uri: string | undefined;
  /** Default `192`. */
  size?: number | undefined;
  /** Default `"M"`. */
  errorCorrection?: "L" | "M" | "Q" | "H" | undefined;
}

interface UseAsQrCodeReturn {
  /** The `<svg>` as a text. `undefined` until it is there. */
  svg: string | undefined;
  /** The secret of an `otpauth://` address. */
  secret: string | undefined;
  error: string | undefined;
}
```

Works outside of a form too. It needs the package `qrcode`.

### `useAsCopy()` {#useascopy}

```typescript
function useAsCopy(text: string): UseAsCopyReturn;

interface UseAsCopyReturn {
  /** `true` for a moment after a copy. */
  copied: boolean;
  error: string | undefined;
  copy: () => Promise<void>;
}
```

Works outside of a form too.

## Rules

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

The lines of `<AsPasswordRules>`, in the order of the rules. An empty password meets none. A rule that throws is not met, and the console names it once. Pass `t` of [`useAsLocale()`](/api/react-form#useaslocale) for rules with texts of their own: a rule gets it as the last argument.

```tsx
import { evaluatePasswordPolicies, type AsPasswordRulesProps } from "@atscript/react-aooth";
import { useAsLocale } from "@atscript/react-form";

export function PasswordMeter({ policies, password }: AsPasswordRulesProps) {
  const { t } = useAsLocale();
  const results = evaluatePasswordPolicies(policies, password, t);
  const met = results.filter(({ passed }) => passed).length;
  return <meter min={0} max={results.length} value={met} />;
}
```

### `consentRule()` {#consentrule}

```typescript
function consentRule(
  consents:
    | readonly AsConsentArrayItem[]
    | undefined
    | (() => readonly AsConsentArrayItem[] | undefined),
): (value: readonly string[] | undefined) => true | string;
```

A rule for `rules` of [`useAsCustomField()`](/api/react-form#useascustomfield-options): `true` when every required consent is ticked, else the `required` text of the first that is missing. Keep the rule while the consents are the same (`useMemo`), or give a function that returns those of the moment.
