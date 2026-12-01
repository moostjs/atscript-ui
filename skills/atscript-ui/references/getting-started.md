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

| Goal                                   | Install                                                                                                                |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Forms only (Vue)                       | `pnpm add @atscript/ui @atscript/vue-form @atscript/ui-styles`                                                         |
| Forms with dynamic `@ui.fn.*`          | `pnpm add @atscript/ui @atscript/ui-fns @atscript/vue-form @atscript/ui-styles`                                        |
| Forms + tables (Vue)                   | `pnpm add @atscript/ui @atscript/ui-table @atscript/vue-form @atscript/vue-table @atscript/ui-styles`                  |
| Forms + tables + workflow forms (Vue)  | `pnpm add @atscript/ui @atscript/ui-table @atscript/vue-form @atscript/vue-table @atscript/vue-wf @atscript/ui-styles` |
| Server-side preset persistence (Moost) | `pnpm add @atscript/moost-ui-presets` (in addition to the table client)                                                |
| Server-side workflow runtime (Moost)   | `pnpm add @atscript/moost-wf`                                                                                          |
| Non-Vue (React/Svelte/Solid port)      | `pnpm add @atscript/ui @atscript/ui-table @atscript/ui-fns` — framework-agnostic core only. Bring your own renderer.   |

The atscript compiler (`asc`) and unplugin are required at build time — see the `atscript` skill for installing those.

Peer lines in 0.1.203: `@atscript/core` / `@atscript/typescript` / `unplugin-atscript` `^0.2.29`; `@atscript/db*` `^0.1.206` (`@DbDecorations` removed — host-computed view fields instead, see the `atscript-ui-tables` skill); server packages `moost` / `@moostjs/*` `^0.7.13`, `@wooksjs/*` `^0.8.8`; `@atscript/ui-styles` peers `vunor` `^0.5.1` (its `popup-card` paints `layer-1`; vunor makes `vue`, `unocss` and `reka-ui` its peers — the app provides them). Since 0.1.164 `@atscript/ui-fns` is a regular dependency of `@atscript/vue-form` / `@atscript/vue-aooth`, `@uniqu/core` of `@atscript/ui-table` / `@atscript/vue-table` and `@uniqu/url` of `@atscript/ui-table` (installed with them — table apps don't add `@uniqu/*`; add `@atscript/ui-fns` yourself only when importing it, on the same version as `@atscript/vue-form`), and `@atscript/vue-form` peers `@atscript/typescript`. Upgrading from ≤ 0.1.160: rebuild packages shipping generated `.as` code (atscript ≤ 0.1.110 output doesn't load on 0.2); numeric cookie `maxAge` is seconds (drop `* 1000`); workflow `allow` fails closed + applies on resume (see the `atscript-ui-wf` skill, `references/server.md`).

Upgrading from ≤ 0.1.163: a lone root in a form field row (`AsFieldShell`'s default slot) fills the row since 0.1.164 (it kept its content width before); keep a control at content width with `class="flex-none"` on its root (with the UnoCSS preset, 0.1.182+; on 0.1.164–0.1.181 only `!flex-none` or a wrapper element; a min-width utility only sets how far it may shrink). Upgrading from ≤ 0.1.181 (0.1.182, additive): `<AsForm>`'s `submit()` / `useAsForm().onSubmit()` return `{ ok: true, data } | { ok: false, errors }`; type an `<AsForm>` template ref with `AsFormExposed<typeof formData>` (`InstanceType<typeof AsForm>` does not compile); `TAsFormError` / `TAsFormSubmitResult` exported; `useAsForm({ types })` optional; with the UnoCSS preset a flex utility on a field row's direct child (a custom control's root, or a bare `<input>` / `<select>` / `<textarea>`) now wins over the row's fill, so a class that had no effect there now applies; with the pre-built CSS the outcome depends on the app's CSS load order (see the `atscript-ui-forms` skill).

## atscript.config.ts

The compiler must know about every annotation namespace you use. Register `uiPlugin()` to unlock `@ui.*`. Add `uiFnsPlugin()` only when consuming dynamic `@ui.fn.*` or `@ui.form.validate`. Add `wfPlugin()` on the server side when authoring workflow models that use `@wf.*`.

```typescript
import uiPlugin from "@atscript/ui/plugin";
import uiFnsPlugin from "@atscript/ui-fns/plugin"; // optional — only when using ui.fn.*
import wfPlugin from "@atscript/moost-wf/plugin"; // optional — server side only
import dbPlugin from "@atscript/db/plugin"; // optional — when using @db.*
import type { TAtscriptUserConfig } from "@atscript/core";

const config: TAtscriptUserConfig = {
  plugins: [uiPlugin(), uiFnsPlugin(), wfPlugin(), dbPlugin()],
  files: ["src/**/*.as"],
};

export default config;
```

`dbPlugin({ manifest: "src/models.gen.ts" })` additionally emits a generated model manifest module (exports `atscriptModels`, `dbTables`, `dbViews`, `modelsBySpace`) on every atscript build — feed `atscriptModels` to `buildModelRoutes` from `@atscript/ui` to derive router/nav entries from models. See [annotations.md](annotations.md#uinav-model-level-navigation).

## vite.config.ts

Add the atscript unplugin and (Vue only) the auto-import resolver from `@atscript/ui-styles/vite`. The resolver only auto-imports Tier-1 (`as-*` root) components; Tier-2 defaults stay explicit.

```typescript
import { defineConfig } from "vite-plus";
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

`@atscript/ui` ships with a `StaticFieldResolver` that ignores `@ui.fn.*` keys. Calling `installDynamicResolver()` swaps in `DynamicFieldResolver` (compiles fn strings via `new Function`) and registers `uiFnsValidatorPlugin()` as a default validator plugin so `@ui.form.validate` strings run automatically.

Call exactly once at app startup, **before any `createFormDef` / `createTableDef` call**:

```typescript
// entry-client.ts (or main.ts)
import { installDynamicResolver } from "@atscript/ui-fns";

installDynamicResolver();
```

### SSR placement

Call it from the **client entry only** (e.g. `entry-client.ts` for vite-ssr / `app.client.ts` for Nuxt). The dynamic resolver compiles annotation arguments with `new Function`, and forms / tables render on the client in atscript-ui — there's no SSR path that needs the dynamic resolver. Calling it from the server entry has no upside and widens the surface for schema-injection bugs (any compromised `.as` content would `eval` in the Node process). The default `StaticFieldResolver` is the safe SSR default — keep it there.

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
| Forms (`<AsForm>`, `<AsField>`, custom inputs/components) | `atscript-ui-forms`  | `forms.md`     |
| Tables (`<AsTable>`, filters, presets, virtualization)    | `atscript-ui-tables` | `tables.md`    |
| Multi-step workflow forms over HTTP                       | `atscript-ui-wf`     | `wf.md`        |
| Custom theming / `as-*` shortcuts / vunor integration     | `atscript-ui-styles` | `styles.md`    |
| `.as` syntax, `@meta.*`, `@expect.*`                      | `atscript`           | (external)     |
| `@db.*`, DbSpace, moost-db CRUD, Client                   | `atscript-db`        | (external)     |
| Theme palette, c8-/i8-/layer-/scope- primitives           | `vunor`              | (external)     |
