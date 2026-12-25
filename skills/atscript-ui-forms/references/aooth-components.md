# Sign-in components

`@atscript/vue-aooth`, `@atscript/react-aooth`: five field components for accounts. Sign-in, sign-up, codes and invitations with their server are ready in Aooth (https://aooth.moost.org), whose forms name the components as below. In a form of your own:

```ts
// React: from "@atscript/react-aooth"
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

| Component         | Field                               | Attributes, know                                                                                                                                                                                                                                |
| ----------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AsPasswordRules` | `ui.paragraph`                      | `policies: { rule, description?, errorMessage? }[]`, `password`. A rule sees the password only. **Rules are code**: only from your server; a strict Content-Security-Policy blocks them. Each line has `data-passed`                            |
| `AsConsentArray`  | `string[]`: ids of the ticked boxes | `pendingConsents: { id, text, required? }[]`. Links in the text: `http`, `https`, `mailto`. A label only with `@meta.label`                                                                                                                     |
| `AsQrCode`        | `ui.paragraph` or text              | `npm install qrcode`. `size` (192), `errorCorrection` (`'M'`), `manualSecret`: the secret of an `otpauth://` address stands below; `'() => false'` leaves it out                                                                                |
| `AsCopy`          | `ui.paragraph` or text              | `copyLabel`, `copiedLabel`. Copying needs HTTPS                                                                                                                                                                                                 |
| `AsSsoProviders`  | `string`                            | `providers: { id, text, icon?, secondary? }[]`. **One click** writes the id and runs the `@ui.form.action`, whose data has the id. Without the action it only selects. `text` is the whole button; `icon` is a CSS class: safelist it in UnoCSS |

- Without a list, `AsConsentArray`, `AsPasswordRules` and `AsSsoProviders` show nothing.
- Texts with `@ui.form.attr 'copyLabel', 'Copy the code'`; numbers and `false` with `@ui.form.fn.attr 'size', '() => 240'`.
- `ui.paragraph` sends nothing. To send the value too: a `string` with `@meta.readonly` and `@ui.form.fn.value`. The server must not trust it.
- **In a workflow** name each value above the form with `@wf.context.pass 'policies'`, else it is missing in the browser; for the providers also `@wf.action.withData 'sso'` next to `@ui.form.action`, so that the id goes to the server.

**Markup of your own.** The rules are functions: `evaluatePasswordPolicies(policies, password, t)` → `{ description, passed }[]`, and `consentRule(() => props.pendingConsents)` as a rule of `useAsField` / `useAsCustomField`. React also has `useAsConsentArray`, `useAsSsoProviders`, `useAsQrCode`, `useAsCopy`.
