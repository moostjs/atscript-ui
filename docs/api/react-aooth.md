---
framework: react
counterpart: /api/vue-aooth
---

# @atscript/react-aooth

Field components for sign-up and sign-in forms, for React 19: consents, password rules, a QR code, a text to copy, sign-in providers. What each one does, and how a field asks for it, is in [Aooth components](/forms/aooth-components). They were made for [Aooth](https://aooth.moost.org), and any other server can feed them.

```bash
pnpm add @atscript/react-aooth @atscript/react-form @atscript/ui-fns @atscript/ui-styles @atscript/db-client @atscript/typescript
pnpm add qrcode   # only with AsQrCode
```

```tsx
import { AsConsentArray, AsQrCode } from "@atscript/react-aooth";
// or each one from a file of its own
import { AsCopy } from "@atscript/react-aooth/as-copy";
```

Subpaths: `/as-consent-array`, `/as-copy`, `/as-password-rules`, `/as-qr-code`, `/as-sso-providers`.

## Example

```atscript
@meta.label 'Create account'
export interface SignupStep {
    @meta.label 'Email'
    @meta.required 'Email required'
    email: string.email

    @meta.label 'Password'
    @ui.form.type 'password'
    password: string

    @ui.form.component 'password-rules'
    @ui.form.fn.attr 'policies', '(_v, _d, ctx) => ctx.passwordPolicies'
    @ui.form.fn.attr 'password', '(_v, data) => data.password'
    passwordHints: ui.paragraph

    @ui.form.component 'consent-array'
    @ui.form.fn.attr 'pendingConsents', '(_v, _d, ctx) => ctx.pendingConsents'
    consents: string[]
}
```

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { AsConsentArray, AsPasswordRules } from "@atscript/react-aooth";
import { SignupStep } from "./signup-step.as";

const types = createDefaultTypes();
const components = { "password-rules": AsPasswordRules, "consent-array": AsConsentArray };

// In an app the server sends it.
const formContext = {
  passwordPolicies: [
    { rule: "(p) => p.length >= 8", description: "At least 8 characters" },
    { rule: "(p) => /[0-9]/.test(p)", description: "At least one digit" },
  ],
  pendingConsents: [
    {
      id: "tos",
      text: "I accept the [Terms of Service](https://example.com/tos)",
      required: "Please accept the Terms",
    },
    { id: "news", text: "Send me product updates" },
  ],
};

export function Signup() {
  const { def, formData } = useAsFormDef(SignupStep);
  return (
    <AsForm
      def={def}
      formData={formData}
      formContext={formContext}
      types={types}
      components={components}
      onSubmit={(data) => console.log(data)}
    />
  );
}
```

`@ui.form.fn.attr` needs [the resolver](/forms/dynamic-fields#install-the-resolver).

## Components

Each takes the props of a field component ([`AsComponentProps`](/api/react-form#ascomponentprops-v)) and some of its own, which come from `@ui.form.attr` or `@ui.form.fn.attr`.

### `AsConsentArray`

```typescript
interface AsConsentArrayProps extends AsComponentProps<string[]> {
  /** The consents to ask for. None: the field shows nothing. */
  pendingConsents?: readonly AsConsentArrayItem[];
}
interface AsConsentArrayItem {
  id: string;
  /** `[label](url)` becomes a link, for http(s) and mailto. */
  text: string;
  /** A text: the consent is required, and this is the error without it. */
  required?: string;
}
```

For a `string[]` field: the ids of the ticked consents, in the order of the clicks.

### `AsPasswordRules`

```typescript
interface AsPasswordRulesProps extends AsComponentProps {
  policies?: readonly AsPasswordRulesPolicy[];
  password?: string;
}
interface AsPasswordRulesPolicy {
  /** A function as text, `"(password) => password.length >= 8"`. */
  rule: string;
  description?: string;
  errorMessage?: string;
}
```

A list for display. Each row has `data-passed="true"` or `"false"`. The rules are compiled as `@ui.form.fn.*` are, so they have to come from a server you trust. `errorMessage` is not shown.

### `AsQrCode`

```typescript
interface AsQrCodeProps extends AsComponentProps<string> {
  /** The width in pixels. Default 192. */
  size?: number;
  /** Default "M". */
  errorCorrection?: "L" | "M" | "Q" | "H";
  /** Shows the `secret` of an `otpauth://` URI below the code. Default `true`. */
  manualSecret?: boolean;
}
```

Needs the package `qrcode`, which is loaded when the first code shows. Without it the field shows an error, and an app that has no `AsQrCode` on a page builds and runs without the package.

### `AsCopy`

```typescript
interface AsCopyProps extends AsComponentProps<string> {
  copyLabel?: string;
  copiedLabel?: string;
}
```

The labels are "Copy" and "Copied" in the app's language by default.

### `AsSsoProviders`

```typescript
interface AsSsoProvidersProps extends AsComponentProps<string> {
  providers?: readonly AsSsoProvider[];
}
interface AsSsoProvider {
  id: string;
  /** The whole text of the button: "Continue with Google". */
  text: string;
  /** The class of an icon. Your CSS has to contain it. */
  icon?: string;
  /** A small button below the "or". */
  secondary?: boolean;
}
```

Pressing a button writes its `id` into the field and runs the field's action (`@ui.form.action`): `onAction` of the form gets the data with it.

## Hooks

What the components do, without their markup.

```typescript
function useAsConsentArray(props: AsConsentArrayProps): UseAsConsentArrayReturn;

interface UseAsConsentArrayReturn {
  rows: AsConsentArrayRow[];
  /** For the element around the checkboxes: they are one field, left once. */
  groupProps: AsGroupUseProps;
  /** The field's own label; `undefined` when it has none. */
  label: string | undefined;
  showsErrors: boolean;
}

interface AsConsentArrayRow {
  item: AsConsentArrayItem;
  /** Its text, with the links in it. */
  segments: ConsentSegment[];
  error: string | undefined;
  errorId: string;
  /** For its `<input type="checkbox">`. */
  inputProps: InputHTMLAttributes<HTMLInputElement>;
}
type ConsentSegment =
  | { kind: "text"; value: string }
  | { kind: "link"; label: string; href: string };

function useAsSsoProviders(props: AsSsoProvidersProps): UseAsSsoProvidersReturn;

interface UseAsSsoProvidersReturn {
  primary: AsSsoProvider[];
  secondary: AsSsoProvider[];
  select: (provider: AsSsoProvider) => void;
}

function useAsQrCode(options: UseAsQrCodeOptions): UseAsQrCodeReturn;

interface UseAsQrCodeOptions {
  uri: string | undefined;
  size?: number;
  errorCorrection?: "L" | "M" | "Q" | "H";
}
interface UseAsQrCodeReturn {
  svg: string | undefined;
  secret: string | undefined;
  error: string | undefined;
}

function useAsCopy(text: string): UseAsCopyReturn;

interface UseAsCopyReturn {
  /** `true` for a moment after a copy. */
  copied: boolean;
  error: string | undefined;
  copy: () => Promise<void>;
}
```

`useAsQrCode` and `useAsCopy` work anywhere in the app, not in forms only:

```tsx
import { useAsCopy } from "@atscript/react-aooth";

export function InviteLink({ link }: { link: string }) {
  const { copied, copy, error } = useAsCopy(link);
  return (
    <p>
      <code>{link}</code>{" "}
      <button type="button" onClick={copy}>
        {copied ? "Copied" : "Copy"}
      </button>
      {error && <em role="alert">{error}</em>}
    </p>
  );
}
```

## Rules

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

function consentRule(
  consents:
    | readonly AsConsentArrayItem[]
    | undefined
    | (() => readonly AsConsentArrayItem[] | undefined),
): (value: readonly string[] | undefined) => true | string;
```

- **`evaluatePasswordPolicies`**: each policy, and whether the password meets it. An empty password meets none. A rule that throws is not met, and is logged once. Pass `t` of [`useAsLocale()`](/api/react-form#language-and-texts) for rules with texts.
- **`consentRule`**: the rule of a group of consents, for `rules` of [`useAsCustomField`](/api/react-form#useascustomfield-options). It returns `true`, or the `required` text of the first one that is missing. Keep the rule while the consents are the same (`useMemo`), or give a function that returns those of the moment.

```tsx
import { useAsLocale, type AsComponentProps } from "@atscript/react-form";
import { evaluatePasswordPolicies, type AsPasswordRulesPolicy } from "@atscript/react-aooth";

type Props = AsComponentProps & { policies?: AsPasswordRulesPolicy[]; password?: string };

export function PasswordMeter({ policies, password }: Props) {
  const { t } = useAsLocale();
  const results = evaluatePasswordPolicies(policies, password, t);
  const met = results.filter(({ passed }) => passed).length;
  return <meter min={0} max={results.length} value={met} />;
}
```

## See also

- [Aooth components](/forms/aooth-components): the guide.
- [`@atscript/react-form`](/api/react-form) and [`@atscript/react-wf`](/api/react-wf).
