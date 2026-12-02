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
| Forms with dynamic `@ui.fn.*`          | `pnpm add @atscript/ui @atscript/ui-fns @atscript/vue-form @atscript/ui-styles @atscript/db-client`                                                    |
| Forms + tables (Vue)                   | `pnpm add @atscript/ui @atscript/ui-table @atscript/vue-form @atscript/vue-table @atscript/ui-styles @atscript/db-client @uniqu/core`                  |
| Forms + tables + workflow forms (Vue)  | `pnpm add @atscript/ui @atscript/ui-table @atscript/vue-form @atscript/vue-table @atscript/vue-wf @atscript/ui-styles @atscript/db-client @uniqu/core` |
| Server-side preset persistence (Moost) | `pnpm add @atscript/moost-ui-presets` (in addition to the table client)                                                                                |
| Server-side workflow runtime (Moost)   | `pnpm add @atscript/moost-wf`                                                                                                                          |
| Non-Vue (React/Svelte/Solid port)      | `pnpm add @atscript/ui @atscript/ui-table @atscript/ui-fns @atscript/db-client @uniqu/core` — framework-agnostic core only. Bring your own renderer.   |

The atscript compiler (`asc`) and unplugin are required at build time — see the `atscript` skill for installing those.

Peer lines in 0.1.205: `@atscript/core` / `@atscript/typescript` / `unplugin-atscript` `^0.2.31`; `@atscript/db*` `^0.1.209` (no `@DbDecorations` — host-computed view fields instead, see the `atscript-ui-tables` skill); server packages `moost` / `@moostjs/*` `^0.7.13`, `@wooksjs/*` `^0.8.8`; `@atscript/ui-styles` peers `vunor` `^0.5.3` (its `popup-card` paints `layer-1`; an override can clear `""` / `replaceShortcut` one variant; vunor makes `vue`, `unocss` and `reka-ui` its peers — the app provides them). Peers shared with the app (one copy — their classes / types cross the app↔package boundary): `@atscript/db-client` (of `@atscript/ui`, `@atscript/vue-form`, the table packages; `@atscript/ui` since 0.1.205) and `@uniqu/core` (of `@atscript/ui-table` / `@atscript/vue-table`, since 0.1.205) — the app installs them (pnpm / npm 7+ auto-install missing peers). Regular dependencies (installed with the package): `@atscript/ui-fns` of `@atscript/vue-form` / `@atscript/vue-aooth` (add it yourself only when importing it, on the same version as `@atscript/vue-form`) and `@uniqu/url` of `@atscript/ui-table`. `@atscript/vue-form` peers `@atscript/typescript`. Upgrading from ≤ 0.1.160: rebuild packages shipping generated `.as` code (atscript ≤ 0.1.110 output doesn't load on 0.2); numeric cookie `maxAge` is seconds (drop `* 1000`); workflow `allow` fails closed + applies on resume (see the `atscript-ui-wf` skill, `references/server.md`).

Upgrading from ≤ 0.1.205 (0.1.206): a create form treats every `@db.default*` field (`.uuid` / `.increment` / `.now` / static) as optional, declared required or not — it starts unset, empties to unset and is left out of the create payload so the database fills it (fixes a hidden `@db.default.uuid` key starting at `""` and blocking the submit); a select starts empty and a checkbox unchecked — add `@meta.default` to show and send the default; edit forms unchanged (see the `atscript-ui-forms` skill, forms.md "Optional fields").

Upgrading from ≤ 0.1.204 (0.1.205, breaking): an optional scalar field (`name?: T`) renders as a plain input — no unset ×, no "Not set", checkbox never indeterminate (business mode); untouched it is still omitted on create; emptied it is `undefined` on a create form and `""` / `null` on a `createFormDef(type, { mode: "edit" })` form (build every edit form that way). Restore the tri-state with `setDefaultOptionalMode("technical")` at startup, `<AsForm optional-mode="technical">` or `@ui.form.optionalMode 'technical'`. Custom field components get `optionalMode` + `emptiedValue` (write it when emptied; own unset control only when technical). The diff treats stored unset → `""` as no change; a cleared pick's fills become `null` on edit forms. Details: the `atscript-ui-forms` skill, `references/forms.md` "Optional fields". Also in 0.1.205: needs `@atscript/db*` 0.1.209, `@atscript/core` / `@atscript/typescript` / `unplugin-atscript` 0.2.31, `@uniqu/*` 0.3.0 and `vunor` 0.5.2; `@atscript/db-client` is now a peer of `@atscript/ui` and `@uniqu/core` of the table packages (a second copy failed the app's type check — install them in the app) — upgrade server + client together; `metaFields` reads `/meta`'s `fields[path].readOnly` (`computed` flag and `FormFieldDef.servedReadonly` gone; the served type no longer injects `@meta.readonly`), such a field is never sent unless the form writes it; a model's own `@meta.readonly` is validated + sent when changed (server fills it? → optional, `@db.default*`, or pinned by a permission overlay); new `long` fields (text input, value = integer text; cells exact; filters send text); `decimal` / `long` cells no longer rounded (currency too), sorted by value locally, CSV keeps negative numeric text unescaped; a loaded `""` on an optional field whose type refuses it becomes its emptied value as `<AsForm>` gets the data (before the change-tracking baseline); a non-searchable value-help search is typed by field kinds (no `$regex` on numeric fields, a `decimal` / `long` key matched by text); a decimal `@meta.default` keeps its text; `UI_FORM_OPTIONAL_MODE` re-exported by `@atscript/vue-form`. Details: `atscript-ui-forms` `references/customization.md`.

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
| Forms (`<AsForm>`, `<AsField>`, custom inputs/components) | `atscript-ui-forms`  | `forms.md`     |
| Tables (`<AsTable>`, filters, presets, virtualization)    | `atscript-ui-tables` | `tables.md`    |
| Multi-step workflow forms over HTTP                       | `atscript-ui-wf`     | `wf.md`        |
| Custom theming / `as-*` shortcuts / vunor integration     | `atscript-ui-styles` | `styles.md`    |
| `.as` syntax, `@meta.*`, `@expect.*`                      | `atscript`           | (external)     |
| `@db.*`, DbSpace, moost-db CRUD, Client                   | `atscript-db`        | (external)     |
| Theme palette, c8-/i8-/layer-/scope- primitives           | `vunor`              | (external)     |
