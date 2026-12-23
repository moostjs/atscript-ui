---
outline: deep
---

# Aooth-flavoured field components

`@atscript/vue-aooth` and `@atscript/react-aooth` ship a small set of pre-built custom field components
used across [Aooth](https://aooth.moost.org) flows — multi-consent collection,
password-policy display, QR-code enrolment, one-shot link/token sharing, and
SSO / social-login provider picking.
All five are field components, which a field names with the
`@ui.form.component` annotation. Register each one in the `components` map of
the form. The component name in the `.as` annotation is just a key into that map;
match whichever convention you prefer (`'AsConsentArray'`, `'consent-array'`,
`'consents'` — pick one, stay consistent).

::: vue

```ts
import {
  AsConsentArray,
  AsCopy,
  AsPasswordRules,
  AsQrCode,
  AsSsoProviders,
} from "@atscript/vue-aooth";

const components = {
  "consent-array": AsConsentArray,
  copy: AsCopy,
  "password-rules": AsPasswordRules,
  "qr-code": AsQrCode,
  "sso-providers": AsSsoProviders,
};
```

:::

::: react

```tsx
import {
  AsConsentArray,
  AsCopy,
  AsPasswordRules,
  AsQrCode,
  AsSsoProviders,
} from "@atscript/react-aooth";
import type { TAsFieldComponents } from "@atscript/react-form";

export const components: TAsFieldComponents = {
  "consent-array": AsConsentArray,
  copy: AsCopy,
  "password-rules": AsPasswordRules,
  "qr-code": AsQrCode,
  "sso-providers": AsSsoProviders,
};
```

:::

Styles ship two ways. Pre-built CSS lives at
`@atscript/ui-styles/dist/css/aooth.css` — import it once at app start to get
the entire aooth bundle. Apps already running
[vunor](/styling/) pick the classes up through the runtime UnoCSS preset
without an extra import.

## AsConsentArray

Multi-consent checkbox group with per-item required validation and inline
markdown links. The bound value is `string[]`; checked ids are committed
in insertion order.

```typescript
interface AsConsentArrayItem {
  id: string;
  text: string; // supports [label](url) for http(s)/mailto
  required?: string; // non-empty string ⇒ mandatory; doubles as the error message
}

interface AsConsentArrayProps extends TAsComponentProps<string[]> {
  pendingConsents?: AsConsentArrayItem[];
}
```

- Empty / missing `pendingConsents` hides the entire shell — useful for "show
  the legal block only when the backend has pending consents".
- Required misses surface their `required` string under the row; the shell
  footer is suppressed to avoid duplicate messaging. A submit is refused while
  a required consent is unchecked.
- The group is one field: the form hears of a change, and the validation on
  blur runs, once, when the focus leaves the last of its checkboxes.
- Only `http://`, `https://`, and `mailto:` link schemes render as anchors —
  anything else falls back to verbatim text.

```atscript
@ui.form.component 'consent-array'
@ui.form.fn.attr 'pendingConsents', '(v, data, ctx) => ctx.pendingConsents'
consents: string[]
```

::: vue

The full server-driven flow lives in the API reference at
[@atscript/vue-aooth](/api/vue-aooth#component-asconsentarray). A consent
control of your own validates with the same rule, `consentRule` — see [Rules for a component of your own](/api/vue-aooth#rules-for-a-component-of-your-own).

:::

::: react

A consent control of your own takes the hook
[`useAsConsentArray`](/api/react-aooth#hooks), which has the rows, the texts with
their links and the rule.

:::

## AsPasswordRules

Display-only readout of password-policy fulfilment. Pair it with a sibling
password field; the component re-evaluates on every keystroke and toggles each
row's met / unmet state via `data-passed="true" | "false"`.

```typescript
interface AsPasswordRulesPolicy {
  rule: string; // function-string, evaluated through compileFieldFn
  description?: string;
  errorMessage?: string;
}

interface AsPasswordRulesProps extends TAsComponentProps {
  policies?: AsPasswordRulesPolicy[];
  password?: string;
}
```

- Rule strings reuse `@atscript/ui-fns`' `compileFieldFn` — the same FNPool
  cache the framework uses for `@ui.form.fn.*`. Two policies with the same
  rule body share one compiled instance. A rule is called as
  `(password, data, context, entry, t)`; its `t` is the app's
  ([Language & Translations](/guide/i18n)).
- Empty password ⇒ every row reads as unpassed, even if a no-op rule would
  technically return true.
- Throwing rules are treated as unpassed and logged once per distinct source.

```atscript
@ui.form.type 'paragraph'
@ui.form.component 'password-rules'
@ui.form.fn.attr 'policies', '(v, data, ctx) => ctx.passwordPolicies'
@ui.form.fn.attr 'password', '(v, data) => data.newPassword'
passwordHints: string
```

::: vue

See [@atscript/vue-aooth](/api/vue-aooth#component-aspasswordrules) for the
full reference and a worked example. A readout of your own evaluates the
policies with `evaluatePasswordPolicies` — see
[Rules for a component of your own](/api/vue-aooth#rules-for-a-component-of-your-own).

:::

::: react

A readout of your own evaluates the policies with
[`evaluatePasswordPolicies`](/api/react-aooth#rules).

:::

## AsQrCode

Phantom field that renders an SVG QR code from any string. Primarily used for
TOTP enrolment — for `otpauth://` URIs it also surfaces the `?secret=` query
param as a manual-entry fallback so users on devices that can't scan can type
the secret in by hand.

```typescript
interface AsQrCodeProps extends TAsComponentProps<string | undefined> {
  size?: number; // SVG width in px, default 192
  errorCorrection?: "L" | "M" | "Q" | "H"; // default "M"
  manualSecret?: boolean; // default true — hide the secret fallback for non-otpauth use cases
}
```

- It works for a display field (`ui.paragraph` + `@ui.form.fn.value`) and for a
  field with data.
- `qrcode` is an **optional peer dependency** — install it in the consumer app
  when you ship a flow that uses `AsQrCode`. The module is dynamic-imported,
  so apps without the dep don't pay the bundle cost.

```bash
npm install qrcode
```

```atscript
@meta.label 'Scan with your authenticator app'
@ui.form.fn.value '(v, data, ctx) => ctx.totpUri'
@ui.form.component 'qr-code'
totpUri: ui.paragraph
```

When the value is an `otpauth://` URI, the parsed secret is rendered beneath
the SVG as plain text — set `manualSecret` to `false` when surfacing the secret
defeats the threat model (e.g. screen-sharing demos).

## AsCopy

Phantom field that surfaces a one-shot string with a read-only input and a
Copy button. Click writes through `navigator.clipboard.writeText` and swaps the
button label to "Copied" for ~1.5 s; focusing the input selects the full value
for fallback Ctrl+C / Cmd+C copy.

```typescript
interface AsCopyProps extends TAsComponentProps<string | undefined> {
  copyLabel?: string; // default: the UI text UI_AOOTH_COPY ("Copy")
  copiedLabel?: string; // default: the UI text UI_AOOTH_COPIED ("Copied")
}
```

- It works for a display field and for a field with data, as `AsQrCode`.
- Failed clipboard writes (no permission, no API) flip the button back and
  surface "Copy failed — select and copy manually" through the field's error
  slot.

```atscript
@meta.label 'Magic link'
@ui.form.fn.value '(v, data, ctx) => ctx.magicLink'
@ui.form.component 'copy'
magicLink: ui.paragraph
```

Use it for magic links, share tokens, generated identifiers — any one-off
value the user needs to paste somewhere else.

## AsSsoProviders

SSO / social-login provider picker. Renders providers as a main stack of
full-width buttons, with any flagged `secondary: true` dropping below an "or"
divider as compact chips. Each button is a **one-click action**: clicking
selects the provider id _and_ fires the form action in a single click — there
is no separate submit button. The bound value is the selected provider id
(`string | undefined`).

```typescript
interface AsSsoProvider {
  id: string; // committed to the model on click AND carried by the fired action
  text: string; // rendered verbatim — the backend owns the full display string
  icon?: string; // CSS class for the brand glyph, applied as-is (same contract as prefixIcon)
  secondary?: boolean; // true ⇒ compact chip below the "or" divider; omitted ⇒ full-width button (default)
}

interface AsSsoProvidersProps extends TAsComponentProps<string | undefined> {
  providers?: AsSsoProvider[];
}
```

- One-click: a click writes the provider's id into the field, then runs the
  action declared by `@ui.form.action` on the field. The page gets it as any
  [action](/forms/actions), with the selected provider in the data. Without an
  `@ui.form.action` the click only selects.
- Default providers land in the prominent main stack; `secondary: true` drops
  to compact chips below the "or" divider. The divider renders only when
  _both_ groups are non-empty.
- `text` is rendered verbatim — the component never composes a
  "Continue with {name}" prefix; the backend supplies the full string.
- `icon` is applied as-is — you manage the icon collection and UnoCSS
  safelist (icon classes referenced from `.as` files aren't seen by the static
  extractor; safelist them).
- Empty / missing `providers` hides the whole field — same "render only when
  the backend supplied providers" pattern as `AsConsentArray`.
- No separate submit / "Continue" button — the provider buttons _are_ the
  action (the component renders chromeless and suppresses the shell's footer
  action link).

```atscript
@ui.form.component 'sso-providers'
@ui.form.action 'sso', 'Continue'
@ui.form.fn.attr 'providers', '(_v, _d, ctx) => ctx.ssoProviders'
ssoProvider?: string
```

In a workflow form add `@wf.action.withData 'sso'` on the same field so the
chosen provider rides the submission (the same mechanism `forgotPassword`
uses to carry a typed value).

::: vue

The full reference, with a page that handles the action, is
[here](/api/vue-aooth#component-asssoproviders).

:::

::: react

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { AsSsoProviders, type AsSsoProvider } from "@atscript/react-aooth";
import { LoginStep } from "./login-step.as";

const types = createDefaultTypes();
const components = { "sso-providers": AsSsoProviders };

export function Login({ ssoProviders }: { ssoProviders: AsSsoProvider[] }) {
  const { def, formData } = useAsFormDef(LoginStep);
  return (
    <AsForm
      def={def}
      formData={formData}
      formContext={{ ssoProviders }}
      types={types}
      components={components}
      hideSubmit
      onAction={(_name, data) => location.assign(`/auth/${data.ssoProvider}`)}
    />
  );
}
```

:::

## Phantom vs data-bound

`AsQrCode` and `AsCopy` are most useful as **phantom** fields backed by
context. The pattern combines three pieces:

1. The field type is `ui.paragraph` so the form treats it as non-data chrome —
   nothing is read or written on submit.
2. `@ui.form.fn.value '(v, data, ctx) => ctx.someKey'` supplies the displayed
   value from the form context.
3. `@wf.context.pass 'someKey'` (on workflow forms) opts the key into the
   client form context — without it, `ctx.someKey` is `undefined`.

Worked example for a workflow form rendering both at once:

```atscript
@wf.context.pass 'totpUri'
@wf.context.pass 'magicLink'
@meta.label 'Activate TOTP & share invite link'
@ui.form.submit.text 'Continue'
export interface QrCopyDemoForm {
    @meta.label 'Scan with your authenticator app'
    @ui.form.fn.value '(v, data, ctx) => ctx.totpUri'
    @ui.form.component 'qr-code'
    totpUri: ui.paragraph

    @meta.label 'Magic link'
    @ui.form.fn.value '(v, data, ctx) => ctx.magicLink'
    @ui.form.component 'copy'
    magicLink: ui.paragraph
}
```

::: warning Field-level fn signature

Field-level `@ui.form.fn.*` callbacks are `(v, data, ctx, entry)` — that's
the full signature, though most usages only consume the first two or three
arguments (`entry`, the resolved metadata entry, is rarely needed). The
two-argument shape `(_, ctx) => ...` is **wrong** — the second argument is
`data`, not the context, and `ctx` would silently resolve to the current
form-data object. Only **form-level** keys
(`@ui.form.fn.title`, `@ui.form.fn.description`, `@ui.form.fn.submit.text`,
`@ui.form.fn.submit.disabled`)
use `(data, ctx)`. See [Dynamic Fields](/forms/dynamic-fields#scope-passed-to-every-function).
:::

When the value should land in the bound data slot (typed columns, downstream
serialization), use a **data field** with `@meta.readonly` + `@ui.form.fn.value`
instead: the form writes the result of the function into the data. Phantom is the
cleaner shape whenever the value is display-only.

## Cross-links

::: vue

- [@atscript/vue-aooth](/api/vue-aooth) — package API reference
- [Custom Field Components](/forms/custom-components) — the underlying contract

:::

::: react

- [@atscript/react-aooth](/api/react-aooth) — package API reference
- [Custom Field Components](/forms/custom-components-react) — the props they get

:::

- [Dynamic Fields](/forms/dynamic-fields) — `@ui.form.fn.*` reference
- [Workflows · Context Passing](/workflows/context) — `@wf.context.pass`
