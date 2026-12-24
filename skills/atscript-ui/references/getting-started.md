Cross-cutting install + config for atscript-ui. Domain-specific topics (forms, tables, workflows, styling) live in the sibling skills — see [Reading list](#reading-list).

## Contents

- [Install matrix](#install-matrix)
- [atscript.config.ts](#atscriptconfigts)
- [vite.config.ts](#viteconfigts)
- [installDynamicResolver](#installdynamicresolver)
- [Locale providers (optional)](#locale-providers-optional)
- [Reading list](#reading-list)

## Install matrix

Pick the row that matches your goal — the additional packages on the right are layered on top of the shared base (`@atscript/core`, `@atscript/typescript`, `@atscript/ui`).

| Goal                                   | Install                                                                                                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Forms only (Vue)                       | `pnpm add @atscript/ui @atscript/vue-form @atscript/ui-styles @atscript/db-client`                                                                     |
| Forms with dynamic `@ui.form.fn.*`     | `pnpm add @atscript/ui @atscript/ui-fns @atscript/vue-form @atscript/ui-styles @atscript/db-client`                                                    |
| Forms + tables (Vue)                   | `pnpm add @atscript/ui @atscript/ui-table @atscript/vue-form @atscript/vue-table @atscript/ui-styles @atscript/db-client @uniqu/core`                  |
| Forms + tables + workflow forms (Vue)  | `pnpm add @atscript/ui @atscript/ui-table @atscript/vue-form @atscript/vue-table @atscript/vue-wf @atscript/ui-styles @atscript/db-client @uniqu/core` |
| Server-side preset persistence (Moost) | `pnpm add @atscript/moost-ui-presets` (in addition to the table client)                                                                                |
| Server-side workflow runtime (Moost)   | `pnpm add @atscript/moost-wf`                                                                                                                          |
| React 19                               | [react.md](react.md)                                                                                                                                   |
| Another framework (Svelte, Solid)      | `pnpm add @atscript/ui @atscript/ui-table @atscript/ui-fns @atscript/db-client @uniqu/core` — framework-agnostic core only. Bring your own renderer.   |

**TypeScript: 6 in a Vue app** (`pnpm add -D typescript@6`; 5.9 works too), never 7: `vue-tsc` does not start with it, and `defineProps<TAsComponentProps<…>>()` stops the build with "No fs option provided to `compileScript`". It is a limit of Vue. React apps: 6 or 7.

The atscript compiler (`asc`) and unplugin are required at build time — see the `atscript` skill for installing those.

The ecosystem packages (`@atscript/*`, `unplugin-atscript`, `moost` / `@moostjs/*`, `@wooksjs/*`, `@uniqu/*`, `vunor`) are released as one aligned set — install their current versions together. `@atscript/ui-styles` peers `vunor` (`^0.5.7 || ^0.6.0`; vunor makes `unocss` its peer — the app provides it — and 0.5 also `vue` and `reka-ui`). Peers shared with the app (one copy — their classes / types cross the app↔package boundary): `@atscript/db-client` (of `@atscript/ui`, `@atscript/vue-form`, the table packages) and `@uniqu/core` (of `@atscript/ui-table` / `@atscript/vue-table`) — the app installs them (pnpm / npm 7+ auto-install missing peers). Regular dependencies (installed with the package): `@atscript/ui-core` of every `@atscript/vue-*` package (never import it), `@atscript/ui-fns` of `@atscript/vue-form` / `@atscript/vue-aooth` (add it yourself only when importing it, on the same version as `@atscript/vue-form`) and `@uniqu/url` of `@atscript/ui-table`. `@atscript/vue-form` peers `@atscript/typescript`.

## atscript.config.ts

`ts()` writes the code and the types: ALWAYS first in the list. Without it `asc -f dts` writes nothing and exits 0. The compiler must know about every annotation namespace you use. Register `uiPlugin()` to unlock `@ui.*`. Add `uiFnsPlugin()` only when consuming dynamic `@ui.form.fn.*` or `@ui.form.validate`. Add `wfPlugin()` on the server side when authoring workflow models that use `@wf.*`.

```typescript
import { defineConfig } from "@atscript/core";
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";
import uiFnsPlugin from "@atscript/ui-fns/plugin"; // optional — only when using ui.form.fn.* / ui.table.fn.*
import wfPlugin from "@atscript/moost-wf/plugin"; // optional — server side only
import dbPlugin from "@atscript/db/plugin"; // optional — when using @db.*

export default defineConfig({
  rootDir: "src",
  plugins: [ts(), uiPlugin(), uiFnsPlugin(), wfPlugin(), dbPlugin()],
});
```

`npx asc -f dts` writes a `.as.d.ts` next to each `.as` file. The app's `tsconfig.json` needs `"skipLibCheck": true`: the types of `@atscript/db` (they come with `@atscript/db-client`) use `Buffer` of Node.js and `AsyncDisposable`, which a browser project does not have. A complete server for a table and a form — type, SQLite, schema sync, controller, start: https://ui.atscript.dev/guide/server.

`dbPlugin({ manifest: "src/models.gen.ts" })` additionally emits a generated model manifest module (exports `atscriptModels`, `dbTables`, `dbViews`, `modelsBySpace`) on every atscript build — feed `atscriptModels` to `buildModelRoutes` from `@atscript/ui` to derive router/nav entries from models. See [annotations.md](annotations.md#uinav-model-level-navigation).

## vite.config.ts

Add the atscript unplugin and (Vue only) the auto-import resolver from `@atscript/ui-styles/vite`. The resolver only auto-imports Tier-1 (`as-*` root) components; Tier-2 defaults stay explicit.

```typescript
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import atscript from "unplugin-atscript/vite";
import Components from "unplugin-vue-components/vite";
import { AsResolver } from "@atscript/ui-styles/vite";

export default defineConfig({
  plugins: [
    vue(),
    atscript(),
    Components({
      resolvers: [AsResolver()],
    }),
  ],
});
```

`AsResolver()` ships from `@atscript/ui-styles/vite`.

`unplugin-atscript/vite` triggers `.as` recompilation on file change so updated annotations flow through to FormDef / TableDef without a manual rebuild step. If a `.as` edit isn't showing up at runtime, a stale Vite/rolldown cache or out-of-date `.as.d.ts` is the usual cause.

## installDynamicResolver

`@atscript/ui` ships with a `StaticFieldResolver` that ignores `@ui.form.fn.*` keys. Calling `installDynamicResolver()` swaps in `DynamicFieldResolver` (compiles fn strings via `new Function`) and registers `uiFnsValidatorPlugin()` as a default validator plugin so `@ui.form.validate` strings run automatically.

Call exactly once at app startup, **before any `createFormDef` / `createTableDef` call**:

```typescript
// main.ts — under SSR: entry-client.ts AND entry-server.ts
import { installDynamicResolver } from "@atscript/ui-fns";

installDynamicResolver();
```

### SSR placement

Call it from **both** the client and the server entry (e.g. `entry-client.ts` + `entry-server.ts` for vite-ssr). Forms render on the server too: without the resolver there, the server HTML carries the static values (a `@ui.form.fn.hidden` field shows, a computed label is missing) and differs from the markup the client hydrates. The function strings then also run in the Node process — the trust rule below applies there as well.

Security model: `DynamicFieldResolver` compiles annotation arguments with `new Function`. Only safe for schemas that are part of your build (validated by the atscript compiler at type-check time). Never feed user-controlled `.as` content into a runtime where `installDynamicResolver()` is active.

## Locale providers (optional)

Localization is opt-in — defaults run unlocalized (en-US-ish, no timezone).

**Forms** — provide a single language tag for currency/decimal display:

```vue
<script setup lang="ts">
import { provideAsLocale } from "@atscript/vue-form";

provideAsLocale(() => navigator.language);
</script>
```

**Tables** — provide language + timezone for date/datetime cells and decimal cells:

```vue
<script setup lang="ts">
import { provideCellLocale } from "@atscript/vue-table";

provideCellLocale(() => ({
  language: navigator.language,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
}));
</script>
```

The same `provideAsLocale` sets the language of the built-in texts (optional 2nd arg = your translator; English fallback) — see [i18n.md](i18n.md).

Currency comes from `@db.amount.currency` (literal) or `@db.amount.currency.ref` (sibling-field reference) on the prop. Units come from `@db.unit` / `@db.unit.ref`. See [annotations.md](annotations.md) and the `atscript-db` skill for `@db.amount.*` semantics.

## Reading list

| I want to build...                                        | Skill                | Reference file |
| --------------------------------------------------------- | -------------------- | -------------- |
| Forms (`<AsForm>`, `<AsField>`, custom inputs/components) | `atscript-ui-forms`  | `SKILL.md`     |
| Tables (`<AsTable>`, filters, presets, virtualization)    | `atscript-ui-tables` | `SKILL.md`     |
| Multi-step workflow forms over HTTP                       | `atscript-ui-wf`     | `SKILL.md`     |
| Custom theming / `as-*` shortcuts / vunor integration     | `atscript-ui-styles` | `SKILL.md`     |
| `.as` syntax, `@meta.*`, `@expect.*`                      | `atscript`           | (external)     |
| `@db.*`, DbSpace, moost-db CRUD, Client                   | `atscript-db`        | (external)     |
| Theme palette, c8-/i8-/layer-/scope- primitives           | `vunor`              | (external)     |
