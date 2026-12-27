<p align="center">
  <a href="https://ui.atscript.dev" target="_blank" rel="noopener">
    <img src="https://ui.atscript.dev/logo.svg" alt="Atscript UI" height="96" />
  </a>
</p>

# @atscript/vue-form

📚 **Documentation:** [ui.atscript.dev](https://ui.atscript.dev)

Type-driven form rendering for Vue 3 — components and composables that turn an atscript-annotated `.as` type into a fully wired form.

Part of the [atscript-ui](https://github.com/moostjs/atscript-ui) monorepo. Built on [`@atscript/ui`](../ui).

## What it provides

- `<AsForm>` renders the form of a type; `<AsField>`, `<AsFieldScope>` and `<AsIterator>` are for a layout of your own
- Default input renderers (`AsInput`, `AsSelect`, `AsCheckbox`, `AsDate`, …) under `@atscript/vue-form/as-*` subpaths — swappable via the `:types` / `:components` prop map
- `createDefaultTypes()` for the map of the built-in fields, and composables: `useAsForm`, `useAsField`, `useAsArray`, …, enough for a form without any component of ours
- No design system inside: the components have class names (`as-*`) and no CSS. The look comes from [`@atscript/ui-styles`](../ui-styles) or from your own CSS.

## Install

```sh
pnpm add @atscript/vue-form
```

Peer requirements: `vue@^3`, `reka-ui@^2`, `@atscript/db-client`, `@atscript/typescript`.

Use TypeScript 6 (`pnpm add -D typescript@6`): `vue-tsc` and Vue's compiler do not work with TypeScript 7 yet.

## Auto-resolved tags (optional)

```ts
import Components from "unplugin-vue-components/vite";
import { AsResolver } from "@atscript/ui-styles/vite";

export default {
  plugins: [Components({ dts: "src/components.d.ts", resolvers: [AsResolver()] })],
};
```

## License

MIT © Artem Maltsev
