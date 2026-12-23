---
name: atscript-ui
description: >-
  atscript-ui — UI rendered from `.as` annotated types, for Vue 3 and React 19.
  Use for `@atscript/ui`, `@atscript/ui-fns`, `@atscript/ui-table` primitives
  (FormDef, TableDef, FieldResolver, FilterCondition, PresetSnapshot,
  buildTableQuery, buildModelRoutes); installing the packages in a Vue, React or
  Next.js app ("use client", Turbopack); the full `@ui.*` / `@ui.form.*` /
  `@ui.table.*` / `@ui.dict.*` / `@ui.nav.*` / `@ui.valueHelp*` / `@ui.type` /
  `@wf.*` annotation reference; `installDynamicResolver()`; i18n of UI texts and
  server-translated forms (`AS_UI_MESSAGES`, `setUiLocale`, `provideAsLocale`,
  `AsLocaleProvider`, `useAsLocale`, `registerMessages`, `$i18n`,
  `useAsModelTexts`, `deserializeServedType`); choosing the forms / tables / wf
  / styles skill. Out of scope: `.as` syntax, `@meta.*`, `@expect.*`, `asc`,
  `unplugin-atscript`, VSCode LSP (use `atscript`); `@db.*`, DbSpace, adapters,
  `moost-db`, browser `Client` (use `atscript-db`); components (use the
  per-domain skill).
---

# atscript-ui

## Vue or React

The app's own `package.json` decides (`vue` in the lockfile of a React app comes with `@atscript/react-form` and says nothing):

- `@atscript/react-*` or `react` → **React**: read [references/react.md](references/react.md) before any code, then the `react.md` of the domain skill. The files without `react` in their name hold the facts for both (annotations, filters, presets, server); their Vue examples (`:prop`, `@event`, slots, `.value`) are translated by a table in each `react.md`.
- `@atscript/vue-*` or `vue` → **Vue**: the files as they are; skip every `react*.md`.

## Install

```bash
npx skills add moostjs/atscript-ui      # all atscript-ui skills (general + forms + tables + wf + styles)
npx skills add moostjs/atscript         # sibling — .as language
npx skills add moostjs/atscript-db      # sibling — DB layer (often paired with tables / wf)
```

One install pulls in 5 sub-skills (`atscript-ui`, `atscript-ui-forms`, `-tables`, `-wf`, `-styles`); agent loads only the description-matched ones per task.

## Packages (UI side)

```
@atscript/ui              framework-agnostic core: FormDef, TableDef, FieldResolver, value-help, validators, decimal helpers, model nav routes
    ├── @atscript/ui-fns       opt-in dynamic resolver for @ui.form.fn.* (uses new Function — trusted schemas only)
    ├── @atscript/ui-table     framework-agnostic table model: filter→Uniquery, presets, query builder, window mode
    ├── @atscript/ui-core      internal: state the vue-* and react-* packages share (installed with them; never import it)
    ├── @atscript/ui-styles    UnoCSS preset + AsResolver + as-* shortcut tree + baked icons
    ├── @atscript/vue-form     Vue 3 form components
    ├── @atscript/vue-table    Vue 3 table components
    ├── @atscript/vue-wf       Vue 3 HTTP workflow form
    ├── @atscript/react-form   React 19 form components + hooks
    ├── @atscript/react-table  React 19 table components + hooks
    ├── @atscript/react-wf     React 19 HTTP workflow form
    ├── @atscript/vue-aooth, @atscript/react-aooth   sign-up / sign-in field components
    ├── @atscript/moost-wf     server-side workflow (decorators + AsWfStore)
    └── @atscript/moost-ui-presets   server-side preset persistence (AsPresetsController)
```

```bash
# install the framework-agnostic core (every UI consumer needs this)
pnpm add @atscript/core @atscript/typescript @atscript/ui @atscript/db-client
pnpm add @atscript/ui-fns                       # opt-in: dynamic @ui.form.fn.* expressions
pnpm add @atscript/ui-table @uniqu/core         # if rendering tables
```

## Quick start (framework-agnostic core)

```ts
import {
  createFormDef,
  createFormData,
  resolveFieldProp,
  UI_FORM_FN_LABEL,
  META_LABEL,
} from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns"; // optional — enables @ui.form.fn.*

installDynamicResolver(); // optional — call once at startup, before any createFormDef / createTableDef

import { ContactForm } from "./contact.as"; // .as file emits an annotated type
const def = createFormDef(ContactForm);
const formData = createFormData(ContactForm); // { value: domainData }

for (const field of def.fields) {
  // resolveFieldProp picks fn-key (dynamic) when present, else falls back to staticKey (@meta.label here)
  const label = resolveFieldProp<string>(field.prop, UI_FORM_FN_LABEL, META_LABEL, {
    v: undefined,
    data: formData.value,
    context: {},
    entry: undefined,
  });
  // render however your framework wants — see vue-form for the Vue 3 binding
}
```

`createTableDef(meta, type)` merges a `MetaResponse` (server `/meta` payload from `moost-db` or your own
equivalent) with the deserialised atscript type to produce `ColumnDef[]`, `primaryKeys[]`, `actions`, and
CRUD permissions.

## Invariants

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **`@ui.type` / `@ui.form.type` / `@ui.table.type` are reserved for built-in renderer ids.** Closed list registered by the `@atscript/ui` plugin: `text`, `password`, `number`, `decimal`, `select`, `textarea`, `checkbox`, `radio`, `multiselect`, `date`, `datetime`, `time`, `paragraph`, `action`. Structured renderer kinds (`array`, `object`, `union`, `tuple`) are exposed by FormDef as `field.type`, never as a `@ui.*.type` argument. `multiselect` is form-only and auto-dispatches on `(literal \| union)[]` and primitive-item arrays carrying `@ui.form.options` / `@ui.form.fn.options` (value model `T[]`). Custom renderers always go via `@ui.form.component` / `@ui.table.component`, which look up in the consumer's `:components` map (not `:types`).                                                                                                                                                                                                                                    |
| 2   | **`@ui.form.fn.*` requires `installDynamicResolver()` from `@atscript/ui-fns`.** Call once at app startup before constructing any FormDef / TableDef. Without it, dynamic annotations silently behave as undefined. Compiled function strings run via `new Function` in the host's full scope — only safe for compile-time-validated schemas you control.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 3   | **Form data is wrapped:** `formData = { value: domainData }`. Path helpers `getByPath` / `setByPath` from `@atscript/ui` handle the unwrap. Structured field paths join with `.` (e.g. `address.street`); array indices are numeric segments (`contacts.0.email`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 4   | **`FieldResolver` is global and singleton.** `setResolver()` replaces the current resolver app-wide; the dynamic resolver from `ui-fns` replaces the static one. Call before any `createFormDef` / `createTableDef`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 5   | **Value-help is lazy.** `extractValueHelp(prop)` returns `ValueHelpInfo \| undefined` synchronously (it follows reference chains to the first `@db.rel.FK` link, so projected view fields keep their dictionary; a `@ui.valueHelp` binding is read first and beats the FK, and carries a static `filter` / `pinned` fields, `hostFilter` (form-only host references), `fill` and `columns`); the actual options/rows fetch happens later via `resolveValueHelp(url)` and is cached per URL across the app. Use `resetValueHelpCache()` to force a re-fetch. Every reader (pickers, dictionary dropdowns, texts of codes) goes through `valueHelpSource(info, { texts, clientFactory })`; a value's words come from ONE rule, `displayValue` — never hand-roll option-label / Yes-No / code-with-text logic.                                                                                                                                                                                                    |
| 6   | **`flatMap` excludes phantom types.** FormDef / TableDef builders use `flattenAnnotatedType({ excludePhantomTypes: true })`. Phantom fields (e.g. action buttons) appear in the type tree but not in the field/column array unless they carry `@ui.form.action`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 7   | **Validator plugins run in registration order.** `setDefaultValidatorPlugins([...])` replaces the list; `getFormValidator(def)` reads it at construction time. First plugin returning `false` short-circuits; `undefined` falls through to the next.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 8   | **OCC version columns are auto-hidden.** Tables annotated with `@db.column.version` expose `meta.versionColumn`. `createFormDef(type)` leaves the field out in every mode (`versionColumn: false` shows it), and a new form has no value for it (`mode: "edit"` makes `@db.onUpdate.now` / `.inc` fields, such as `number.timestamp.updated`, read-only and never sent, and (`FormDef.edit`) makes an emptied optional field hold `""` / `null` so a whole-record update clears it: build every edit form with it); the value stays in form data and rides the wire payload for the server's `$cas` lift. `createTableDef` propagates it to `TableDef.versionColumn` and skips the column from `def.columns`; `resolveValueHelp` skips it from `primaryKeys` / `filterableFields` / `sortableFields` / `attrFields`. On write, catch `VersionMismatchError` from `@atscript/db-client` to surface 409 conflicts. See `atscript-db` skill (OCC reference) and the `atscript-ui-forms` skill's OCC edit pattern. |

## Key imports

```ts
// Framework-agnostic core
import {
  // factories
  createFormDef,
  createTableDef,
  createFormData,
  buildUnionVariants,
  // resolver (most consumers only need resolveFieldProp / resolveFormProp)
  FieldResolver,
  resolveFieldProp,
  resolveFormProp,
  isFieldHidden, // + isFieldDisabled(prop, scope), isFieldReadonly(field, scope): a field's own flags
  getDeclaredFormAction, // (def, id) → { id, withData } | undefined; the list: getDeclaredFormActions(def)
  // path helpers
  getByPath,
  setByPath,
  createFormValueResolver,
  detectUnionVariant,
  fieldsAlongPath, // (def, path, data) → the fields along a data path, outermost first
  // validation
  getFormValidator,
  createFieldValidator,
  setDefaultValidatorPlugins,
  getDefaultValidatorPlugins,
  isContainerKind, // object / array / tuple kind
  // optional fields: business (plain input, default) / technical ("Not set" tri-state)
  setDefaultOptionalMode, // app-wide, once at startup
  resolveOptionalMode, // field annotation ▸ form mode ▸ app default
  emptiedValue, // what an emptied input writes (+ type TOptionalMode)
  isFieldRequired, // the required marker: emptied value refused by the validator; a required array `[]`, a union by its `variant`
  // error maps
  validatorErrorsToMap, // validator errors → Record<path, message>; root error → "__form", first per path wins
  FORM_ERROR_KEY, // "__form"
  mergeErrorMaps,
  omitPaths,
  // value-help
  extractValueHelp,
  extractLiteralOptions,
  ValueHelpClient,
  resolveValueHelp,
  resetValueHelpCache,
  setValueHelpCacheTtl,
  invalidateValueHelpCache, // data changed: searches dropped, texts STALE (shown until re-read once), labels kept
  // grid layout helpers
  parseColSpan,
  parseRowSpan,
  resolveGridSpec,
  buildGridClasses,
  // decimal helpers
  enforceScale,
  formatDecimalForDisplay,
  parseDecimalInput,
  // measured numbers: currency / unit / scale, the one rule of form fields + table cells
  resolveMeasurement,
  // a stored date value → { date, dateOnly } (form date inputs + table date cells);
  // dateOnly (no time part: string.date shapes) = same day in every zone → format it in UTC;
  // undefined for an impossible day (2026-13-01) and the epoch instant 0 (an unset timestamp)
  toDate,
  // column helpers
  getSortableColumns,
  getFilterableColumns,
  getColumn,
  // model nav routes (feed dbPlugin({ manifest }) output — see annotations.md, @ui.nav.*)
  buildModelRoutes,
  // + type TModelRoute
  // annotation key constants (UI_FORM_*, UI_TABLE_*, UI_DICT_*, UI_TYPE — see annotations.md)
  UI_TYPE,
  UI_FORM_FN_LABEL,
  UI_FORM_LABEL_SINGULAR,
  UI_FORM_PLACEHOLDER,
  UI_TABLE_WIDTH,
  UI_TABLE_SELECT_WITH,
  UI_DICT_LABEL,
  UI_NAV_GROUP,
  UI_NAV_ORDER,
  UI_NAV_HIDDEN,
  // utilities
  asArray,
  optKey,
  optLabel,
  optionValue, // typed value an option writes (`true`, `3`); also form options
  optionLabel, // a union column's or a form field's options
  arrangeText, // code + text + arrangement → string
  valueHelpText, // a bound code's dictionary text, batched + cached per binding scope; { peek: true } = known only, no lookup
  loadValueHelpTexts,
  onValueHelpTexts, // listener(binding?): the binding whose texts arrived; none when the cache is dropped (invalidate / reset)
  displayValue, // the words a value shows as: option label → Yes/No → code + text
  codeOf, // "is this a code": non-empty string / finite number
  valueHelpSource, // a binding's dictionary: resolve / search / pages
  valueHelpColumns, // the fields a picker table lists
  valueHelpRowText, // a dictionary row's { label, descr }
  valueHelpDropdown, // a dictionary dropdown's options from a read of CAP + 1 rows; undefined past the cap
  listsDictionary, // does a field / column list its dictionary as options
  mergeFilters, // the one AND of every filter the UI sends; nested $and flattened
  resolveComponent, // the one component order of form fields, union variants, table cells
  DEV, // dev-build gate for warnings, e.g. a named component missing from the map
} from "@atscript/ui";

// Atscript build plugin (in atscript.config.ts) — default exports
import uiPlugin from "@atscript/ui/plugin";

// Dynamic resolver (opt-in)
import { installDynamicResolver, DynamicFieldResolver } from "@atscript/ui-fns";
import type { TFnScope, TComputed, TFieldEvaluated } from "@atscript/ui-fns";

// Atscript build plugin for @ui.form.fn.* keys (in atscript.config.ts) — default export
import uiFnsPlugin from "@atscript/ui-fns/plugin";

// Framework-agnostic table model
import {
  // filter model
  FilterCondition,
  FieldFilters,
  FilterConditionType,
  filtersToUniqueryFilter,
  uniqueryFilterToFieldFilters, // lossy pieces → 3rd arg onUnsupportedFilter / dev warn
  conditionsForType,
  columnFilterType,
  columnFilterKind, // filter kind from valueKind first
  columnFilterConditions, // per-column ops incl. existence-only columns
  isColumnFilterable,
  parseFilterInput,
  parseColumnFilterInput, // per column: honours existence-only columns
  formatFilterCondition,
  defaultCondition,
  columnDefaultCondition, // per column
  temporalShortcuts, // relative date shortcuts; dateShortcuts is deprecated
  createColumnValueEncoder, // typed / temporal filter values per column
  stateToUrlQueryRecord, // router `{ query }` for links
  // preset model
  PresetSnapshot,
  PresetSnapshotWire,
  PresetAspect,
  PRESET_ASPECTS,
  derivePresetAspects,
  toWireSnapshot,
  fromWireSnapshot,
  // preset clients (HTTP)
  PresetsClient,
  AppPrefsClient,
  PresetsHttpError,
  isUnavailableError, // 401/403/404 → presets unavailable (isAuthError = deprecated alias)
  // query builder
  buildTableQuery,
  // URL bridge
  stateToUrlQueryString,
  urlQueryStringToState,
  resolveAspectGate,
  URL_SNAPSHOT_KEY, // "$snapshot"
  // selection
  togglePk,
  trimSelection,
  rowsToPks,
  // column widths
  computeDefaultColumnWidth,
  reconcileColumnWidthDefaults,
  // utils
  debounce,
  reorderColumnNames,
} from "@atscript/ui-table";
```

## References — load only what's needed

| Domain              | File                                                        | When                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React               | [react.md](references/react.md)                             | FIRST in every React app: packages, Vite, Next.js (`"use client"`, Turbopack), styles, language, and what has to stay the same between renders                                                                                                                                                                                                                                                                                                                                                                    |
| First contact       | [getting-started.md](references/getting-started.md)         | Install matrix per use-case, root `atscript.config.ts` (UI plugins), root `vite.config.ts` (unplugin-atscript), `installDynamicResolver()` placement, locale providers, dev-server hooks                                                                                                                                                                                                                                                                                                                          |
| A server            | https://ui.atscript.dev/guide/server                        | When the app has no backend yet: `.as` table type, SQLite adapter, schema sync, moost-db controller and the start of the app, in the Vite dev server; both frameworks                                                                                                                                                                                                                                                                                                                                             |
| Ecosystem map       | [ecosystem.md](references/ecosystem.md)                     | Which package solves which problem, dep graph, decision table, glossary, sibling-skill routing                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `@ui.*` annotations | [annotations.md](references/annotations.md)                 | Full exhaustive reference of every `@ui.*` / `@ui.form.*` / `@ui.form.fn.*` / `@ui.table.*` / `@ui.table.fn.*` / `@ui.dict.*` / `@ui.nav.*` / `@ui.type` / `@wf.*` key — argument shape, what reads it, precedence. Also `buildModelRoutes` (model manifest → nav/route registry). The fastest grep target for "which annotation does X" queries                                                                                                                                                                  |
| i18n                | [i18n.md](references/i18n.md)                               | Translating built-in component texts: `AS_UI_MESSAGES` catalog, `provideAsLocale(getter, translate?)`, `useAsLocale().t`, `setUiLocale`, locale switch by remount, workflow `Accept-Language` / `$i18n`, optional `t` on ui-table text helpers; server side: `setTranslator` + moost-wf translated schemas, `registerMessages(AS_UI_MESSAGES)`, `t` in fn expressions; model texts of types compiled into the client (`useAsModelTexts`, `fieldText`, `deserializeServedType` / `markServedType`, `variantLabel`) |
| Bundle optimization | [bundle-optimization.md](references/bundle-optimization.md) | When trimming JS or CSS bundle size: subpath/`AsResolver` delivery, `<AsTableRoot>` lazy dialogs + `controls.X` eager flip, `AsActionFormDialog`/vue-form boundary, extractor match channels, `componentCompanions` + `excludeComponents`, pre-built CSS granularity                                                                                                                                                                                                                                              |

## Customization

(React: maps and render props, see the domain's `react.md`; `ClientFactory` below is for both.) Every `@atscript/vue-*` package follows a three-tier component layout, and the tier of a component tells you how you interact with it:

- **Tier 1 — Primary roots.** Components you write as tags in your templates: `<AsForm>`, `<AsTable>`, `<AsTableRoot>`, `<AsWfForm>`, `<AsField>`, `<AsIterator>`. You compose and configure them; you don't swap them. If you need a completely different shell, build with the public composables (`useAsForm`, `useAsTableGrid`, `useWfForm`) directly.
- **Tier 2 — Defaults.** Shipped renderers you replace via prop maps — this is the customization surface. Forms expose `:types` (built-in renderer ids: `text`, `select`, `date`, …) and `:components` (custom names paired with `@ui.form.component` on the field). Tables expose the same plus `controls.configDialog` / `controls.filterDialog` / `controls.presetDialog` for dialog-level swaps. Per-domain skills (`atscript-ui-forms`, `atscript-ui-tables`, `atscript-ui-wf`) walk through each swap with code examples.
- **Tier 3 — Internals.** Composition helpers consumers don't tag directly. You don't swap them, but their style classes ride along with the Tier-2 defaults that use them, so swapping out a default also releases its internal style shortcuts as dead weight in your bundle (see "Style consequence" below).

### Cross-cutting swap — `ClientFactory`

The one customization that's not domain-specific is the HTTP client. Tables, value-help (FK pickers), and the preset/app-config controllers all reach the network through a `ClientFactory` from `@atscript/db-client`. Replace the default to inject auth headers, route through a gateway, or run in a custom transport:

```ts
import { setDefaultClientFactory } from "@atscript/ui";
import { Client } from "@atscript/db-client";

setDefaultClientFactory(
  (url, options) =>
    new Client(url, {
      ...options, // library-requested `metaKey` / `metaStore`, `locale` — always spread it
      fetch: (input, init) => fetch(input, { ...init, credentials: "include" }),
      // headers, base URL rewriting, retry, etc.
    }),
);
```

Per-component overrides exist where it matters (`<AsTableRoot :client-factory>`, `<AsForm>` value-help passes its own factory through `useAsValueHelp`).

A factory that caches clients keeps one per URL **and** `options.locale` (a client answers in its own locale).

`/meta` is projected per user and cached per URL and UI locale in the browser. Call `setMetaCacheIdentity(key)` from `@atscript/ui` (key = user id + role, `null` when signed out) after login, logout and every reload of the current user — a new key resets the cache, each cached `Client`'s memoized `/meta`, the db-client meta stores and the table-presets cache (which is only ON once an identity is bound). Server rendering never caches (factory gets `metaStore: false`); on the server, never reuse one `Client` across requests. The cache keeps the 100 most recently used entries (one per URL and locale) — `setMetaCacheMaxEntries(n)` to change (`Infinity` = no limit); `useTable` / form value-help hold their entry while mounted; code that keeps using a `getMetaEntry` result outside those calls `const release = retainMetaEntry(entry)` and `release()` when done.

Parametric mounts (`/api/db/ticket-issue/:key`): pass the route template as `metaKey` (`<AsTableRoot meta-key="/api/db/ticket-issue/:key">`, `useTable(url, { metaKey })`, `getMetaEntry(url, factory, { metaKey })`) — a new key then costs a `304` instead of the full `/meta`. Same-ETag `/meta` bodies share the deserialized type + `TableDef` (`getMetaTableDef(entry)`). Needs a factory that spreads its options.

### Style consequence

Style classes ride with the components you import. Keep `AsFilterDialog` and its `as-filter-*` shortcuts stay reachable in your bundle; replace it with a custom dialog that doesn't tag those classes and the related shortcuts drop out of your bundle automatically. For granular opt-out, `@atscript/ui-styles` exports four shortcut groups plus an `allShortcuts` super-merge — pass a narrower subset (e.g. `commonShortcuts + formShortcuts` only) when you intentionally want to drop a domain. See the `atscript-ui-styles` skill.

## See also

Reference docs: https://ui.atscript.dev. Source: https://github.com/moostjs/atscript-ui.
