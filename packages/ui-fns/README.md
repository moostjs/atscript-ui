<p align="center">
  <a href="https://ui.atscript.dev" target="_blank" rel="noopener">
    <img src="https://ui.atscript.dev/logo.svg" alt="Atscript UI" height="96" />
  </a>
</p>

# @atscript/ui-fns

📚 **Documentation:** [ui.atscript.dev](https://ui.atscript.dev)

Opt-in plugin for [`@atscript/ui`](../ui) that adds **dynamic** field properties driven by `@ui.form.fn.*` and `@ui.table.fn.*` annotations, and the form rules of `@ui.form.validate`.

Part of the [atscript-ui](https://github.com/moostjs/atscript-ui) monorepo.

## Why it's a separate package

The annotations let `.as` schemas declare computed UI behaviour (e.g. `@ui.form.fn.disabled '(v, data) => data.kind !== "admin"'`). Evaluating them requires `new Function` at runtime, which is incompatible with strict CSPs. Splitting the dynamic resolver into its own package keeps `@atscript/ui` CSP-safe by default — consumers opt in only when they need expressions.

## Install

```sh
pnpm add @atscript/ui-fns
```

## Entry points

| Subpath                   | What it exports                                                        |
| ------------------------- | ---------------------------------------------------------------------- |
| `@atscript/ui-fns`        | `installDynamicResolver()`, called once at the start of the app        |
| `@atscript/ui-fns/plugin` | compiler plugin that declares the annotations, for `atscript.config.*` |

## License

MIT © Artem Maltsev
