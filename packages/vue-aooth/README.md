<p align="center">
  <a href="https://ui.atscript.dev" target="_blank" rel="noopener">
    <img src="https://ui.atscript.dev/logo.svg" alt="Atscript UI" height="96" />
  </a>
</p>

# @atscript/vue-aooth

📚 **Documentation:** [ui.atscript.dev](https://ui.atscript.dev/api/vue-aooth)

Form fields for Vue 3 that sign-up and sign-in pages need, made for [Aooth](https://aooth.moost.org): consents, password rules, QR codes, copying, sign-in providers and passkeys. They go into `<AsForm :components>` from [`@atscript/vue-form`](../vue-form).

Part of the [atscript-ui](https://github.com/moostjs/atscript-ui) monorepo.

## What it provides

- `AsConsentArray` — multi-consent checkbox group bound to a `string[]`. Items arrive via `@ui.form.fn.attr` as `{ id, text, required? }`. Markdown `[label](url)` links in consent text are sanitized to `http(s)://` / `mailto:` only.
- `AsPasswordRules` — the rules of a password, checked while the user types. Each is `{ rule, description? }`, with the rule as a function in a string.
- `AsPasskey` — a button that signs in with a passkey (WebAuthn) or adds one, also from the autofill of the username. The browser's answer goes into the field and out with the field's action.
- `AsQrCode` — a text as a QR code (install `qrcode` for it).
- `AsCopy` — a value with a button that copies it.
- `AsSsoProviders` — a button for each sign-in provider.
- All implement the `TAsComponentProps` contract from `@atscript/vue-form` — wire via `<AsForm :components>` and `@ui.form.component`.

## Install

```sh
pnpm add @atscript/vue-aooth
```

Peer requirements: `vue@^3`, `@atscript/vue-form` with its own peers; `qrcode` for `AsQrCode` alone. The styles come from `@atscript/ui-styles`.

## Why a separate package

These components are Aooth-specific UX. Shipping them inside `@atscript/vue-form` would bring them to every app, also to those without a sign-in. Apps with one — typically alongside [`@atscript/vue-wf`](../vue-wf) — pull this package in on top.

## License

MIT © Artem Maltsev
