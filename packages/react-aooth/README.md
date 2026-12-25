<p align="center">
  <a href="https://ui.atscript.dev" target="_blank" rel="noopener">
    <img src="https://ui.atscript.dev/logo.svg" alt="Atscript UI" height="96" />
  </a>
</p>

# @atscript/react-aooth

📚 **Documentation:** [ui.atscript.dev](https://ui.atscript.dev)

Form fields for React 19 that sign-up and sign-in pages need, made for [Aooth](https://aooth.moost.org): consents, password rules, QR codes, copying, sign-in providers and passkeys.

Part of the [atscript-ui](https://github.com/moostjs/atscript-ui) monorepo. The fields are used in forms of [`@atscript/react-form`](../react-form), often in the steps of [`@atscript/react-wf`](../react-wf).

## What it provides

- `AsConsentArray`: consents to tick, with links in their texts; required ones have an error of their own
- `AsPasskey`: a button to sign in with a passkey (WebAuthn) or to add one, also from the autofill of the username
- `AsPasswordRules`: the rules of a password, checked while the user types
- `AsQrCode`: a text as a QR code (install `qrcode` for it)
- `AsCopy`: a value with a button that copies it
- `AsSsoProviders`: a button for each sign-in provider
- A hook behind each for markup of your own (`useAsConsentArray`, `useAsCopy`, `useAsPasskey`, `useAsQrCode`, `useAsSsoProviders`), and the rules themselves: `consentRule`, `evaluatePasswordPolicies`

## Install

```sh
pnpm add @atscript/react-aooth @atscript/react-form @atscript/ui-fns @atscript/ui-styles @atscript/db-client @atscript/typescript
```

Peer requirements: `react@^19`, `react-dom@^19`, `@atscript/react-form` with its own peers; `qrcode` for `AsQrCode` alone.

## Use

The field names its component, and gets its list from the form's context:

```atscript
// sign-up.as
export interface SignUp {
    @ui.form.component 'AsConsentArray'
    @ui.form.fn.attr 'pendingConsents', '(v, data, context) => context.pendingConsents'
    consents: string[]
}
```

```tsx
import "@atscript/ui-styles/css/all";
import { installDynamicResolver } from "@atscript/ui-fns";
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { AsConsentArray, type AsConsentArrayItem } from "@atscript/react-aooth";
import { SignUp } from "./sign-up.as";

// Once in the app: runs the functions of `@ui.form.fn.*`.
installDynamicResolver();

const types = createDefaultTypes();
const components = { AsConsentArray };
const pendingConsents: AsConsentArrayItem[] = [
  { id: "terms", text: "I accept the [terms](https://example.com/terms)", required: "Needed" },
];

export function SignUpForm({ onSave }: { onSave: (data: SignUp) => void }) {
  const { def, formData } = useAsFormDef(SignUp);
  return (
    <AsForm
      def={def}
      formData={formData}
      formContext={{ pendingConsents }}
      types={types}
      components={components}
      onSubmit={onSave}
    />
  );
}
```

`@ui.form.fn.*` comes from a plugin: add `uiFnsPlugin()` of `@atscript/ui-fns/plugin` to `plugins` in `atscript.config.mjs`, next to those of [`@atscript/react-form`](../react-form).

The styles build on a CSS reset, such as `@unocss/reset/tailwind.css`. An app with UnoCSS uses the preset of [`@atscript/ui-styles`](../ui-styles) in place of the CSS file.

## License

MIT © Artem Maltsev
