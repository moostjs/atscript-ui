<p align="center">
  <a href="https://ui.atscript.dev" target="_blank" rel="noopener">
    <img src="https://ui.atscript.dev/logo.svg" alt="Atscript UI" height="96" />
  </a>
</p>

<h1 align="center">Atscript UI</h1>

📚 **Documentation:** [ui.atscript.dev](https://ui.atscript.dev)

<p align="center">
  Automated forms, smart tables and workflows for <a href="https://github.com/moostjs/atscript">Atscript</a> — define your models once in <code>.as</code> files, get fully wired UI from the same metadata, in Vue 3 and React 19.
</p>

## Packages

Components, one package for each framework:

| Vue 3                                       | React 19                                        | Description                                                        |
| ------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------ |
| [`@atscript/vue-form`](packages/vue-form)   | [`@atscript/react-form`](packages/react-form)   | Forms: components, and composables or hooks for markup of your own |
| [`@atscript/vue-table`](packages/vue-table) | [`@atscript/react-table`](packages/react-table) | Tables: filters, presets, actions, virtualized rendering           |
| [`@atscript/vue-wf`](packages/vue-wf)       | [`@atscript/react-wf`](packages/react-wf)       | Workflow form — HTTP round-trip loop driven by atscript metadata   |
| [`@atscript/vue-aooth`](packages/vue-aooth) | [`@atscript/react-aooth`](packages/react-aooth) | Form components for sign-in and accounts with Aooth                |

For both, and for the server:

| Package                                                   | Description                                                                                        |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [`@atscript/ui`](packages/ui)                             | Framework-agnostic runtime — `FormDef`, `TableDef`, field resolver, validators                     |
| [`@atscript/ui-fns`](packages/ui-fns)                     | Opt-in plugin adding dynamic `@ui.form.fn.*` and `@ui.table.fn.*` properties (uses `new Function`) |
| [`@atscript/ui-table`](packages/ui-table)                 | Framework-agnostic filter model, filter → Uniquery conversion, preset serialization                |
| [`@atscript/ui-styles`](packages/ui-styles)               | UnoCSS preset, `as-*` shortcuts, icons and pre-built CSS for the Vue and React components          |
| [`@atscript/ui-core`](packages/ui-core)                   | State and behaviour the Vue and React packages share; installed with them                          |
| [`@atscript/moost-wf`](packages/moost-wf)                 | Server-side workflow integration for Moost — decorators, interceptors, state persistence           |
| [`@atscript/moost-ui-presets`](packages/moost-ui-presets) | Moost controller and `.as` schema for table-preset persistence                                     |

## Architecture

```
@atscript/ui                    ← framework-agnostic core
    ├── @atscript/ui-fns            ← opt-in dynamic field resolver
    ├── @atscript/ui-table          ← framework-agnostic table model
    ├── @atscript/ui-styles         ← styles and icons of all components
    ├── @atscript/ui-core           ← shared state and behaviour of forms, tables and workflows
    │       ├── @atscript/vue-form      ← Vue 3: with vue-table, vue-wf, vue-aooth on top
    │       └── @atscript/react-form    ← React 19: with react-table, react-wf, react-aooth on top
    ├── @atscript/moost-wf          ← Moost server side of the workflows
    └── @atscript/moost-ui-presets  ← Moost server side of the table presets
```

## Documentation

See the full documentation at [ui.atscript.dev](https://ui.atscript.dev).

## Development

```bash
# Install dependencies
vp install

# Format, lint, test, and build everything
pnpm run ready

# Build all packages
pnpm run build

# Run all tests
pnpm run test

# Release (bump version, build, test, publish)
pnpm run release          # patch
pnpm run release:minor    # minor
pnpm run release:major    # major
```

## License

MIT
