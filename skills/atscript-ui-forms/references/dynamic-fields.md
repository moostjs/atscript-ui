# dynamic-fields

`@atscript/ui-fns` — opt-in plugin that compiles `@ui.form.fn.*` annotation strings into runtime functions. Required for any dynamic behaviour: conditional hidden / disabled / options, computed labels, custom validators, dynamic submit button text.

## Contents

- [installDynamicResolver()](#installdynamicresolver)
- [TFnScope](#tfnscope)
- [@ui.form.fn.\* exhaustive table](#uiformfn-exhaustive-table)
- [Recipes](#recipes)
- [Function-string syntax](#function-string-syntax)
- [Security model](#security-model)
- [allStatic optimization](#allstatic-optimization)

## installDynamicResolver()

Call once at app startup, before mounting any `<AsForm>`:

```typescript
// main.ts
import { installDynamicResolver } from "@atscript/ui-fns";

installDynamicResolver();
```

Internally:

```typescript
export function installDynamicResolver(): void {
  setResolver(new DynamicFieldResolver());
  setDefaultValidatorPlugins([uiFnsValidatorPlugin()]);
}
```

Without this:

- `@ui.form.fn.*` annotations silently evaluate to `undefined` (the static resolver ignores `.fn.` keys).
- `@ui.form.validate` does nothing — the validator plugin isn't registered.

**SSR**: call it from BOTH the client and the server entry (`entry-client.ts` + `entry-server.ts`). Forms render on the server too: without the resolver there, the server HTML carries the static values (a `@ui.form.fn.hidden` field shows, a computed label is missing) and differs from the markup the client hydrates. The function strings then run in the Node process as well — the same trust rule applies (only `.as` files of your own build).

Proof of life — add a hidden-when-empty test to any `.as` file and verify it works after install:

```atscript
@meta.label 'Hide me'
@ui.form.fn.hidden '(_, data) => !data.name'
hint?: string

@meta.label 'Name'
name: string
```

Type something in `name`; `hint` appears. Without `installDynamicResolver()`, `hint` is always visible.

## TFnScope

Every compiled function receives the scope object — its keys become the variables `v`, `data`, `context`, `entry`, `action` inside the function body.

```typescript
export interface TFnScope<V = unknown, D = Record<string, unknown>, C = Record<string, unknown>> {
  v?: V; // current field value (this field)
  data: D; // form data, unwrapped (the inner domain object)
  context: C; // form-wide context (from <AsForm :form-context> / useAsForm({ context }))
  entry?: TFieldEvaluated; // minimal snapshot of THIS field's evaluated state
  action?: string; // present only when invoked from an action handler
}
```

`TFieldEvaluated`:

```typescript
export interface TFieldEvaluated {
  field: string; // the field's path in the form data (`rows.0.qty` in an array row)
  type: string; // the field def's type ('text', 'number', 'select', ...)
  component?: string; // @ui.form.component value
  name: string; // last path segment
  disabled?: boolean;
  optional?: boolean;
  hidden?: boolean;
  readonly?: boolean;
  options?: TFormEntryOptions[];
}
```

`data` is the unwrapped domain data — already de-referenced from the `{ value: ... }` container. `context` is whatever you passed to `<AsForm :form-context>`.

`entry` has ONE builder: `buildFieldEntry(field, baseScope, path, opts?)` from `@atscript/ui-fns` (takes the `FormFieldDef`) — `<AsField>`, `useAsFieldScope().scopeFor` and the `@ui.form.validate` plugin. A rule sees the same `entry` live and at submit (`field` the path in the form data, `type` / `component` the def's — a number field is `"number"`; flags always booleans: core `isFieldDisabled(prop, scope)` / `isFieldHidden` / `isFieldReadonly(field, scope)`, derived → read-only); a field validated on its own passes its path as `createFieldValidator(...)(value, { data, context, t, path })` (`TValidatorContext.path`).

Form-level functions — root-interface `@ui.form.fn.title`, `@ui.form.fn.description`, `@ui.form.fn.submit.text`, `@ui.form.fn.submit.disabled` — compile via `compileTopFn`:

```typescript
const code = `return (${fnStr})(data, context, t)`;
```

So form-level fns receive `(data, context, t)` and field-level fns receive `(v, data, context, entry, t)`. The same `fn.title` / `fn.description` keys on a nested object field (its section header) are field-level.

**`t` and translated results.** `t(text, params?)` = the text in the app's language (server-served `$i18n` by exact match, else `text`; `{name}` filled from `params`). A string result of `fn.label/description/hint/placeholder/title/submit.text`, a computed option `label` (never `key`) and a `@ui.form.validate` message are shown translated when they exactly match a served text. Write whole literals (`t("Hello {name}", { name })`), never concatenations. Data-derived results are matched too (`(v, data) => data.name` → a user named "Admin" shows a served "Admin" translation; the app's `translate` is called with it): return literals, inject data via `t` params, wrap data in `t` only deliberately. `fn.value/attr` results are never matched — wrap their texts in `t(...)` (their literals are served — `fn.value`'s too, e.g. a `ui.paragraph`'s text). `fn.classes/styles` hold no texts. Rules: atscript-ui skill `references/i18n.md` (S5).

## `@ui.form.fn.*` exhaustive table

| Annotation                       | Signature                                                         | Replaces / defaults from | Purpose                                                                                                                             |
| -------------------------------- | ----------------------------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `@ui.form.fn.label`              | `(v, data, context, entry) => string`                             | `@meta.label`            | Computed field label.                                                                                                               |
| `@ui.form.fn.placeholder`        | `(v, data, context, entry) => string`                             | `@ui.form.placeholder`   | Computed placeholder.                                                                                                               |
| `@ui.form.fn.description`        | `(v, data, context, entry) => string`                             | `@meta.description`      | Computed inline description (on a field).                                                                                           |
| `@ui.form.fn.hint`               | `(v, data, context, entry) => string`                             | `@ui.form.hint`          | Computed hint (renders under description).                                                                                          |
| `@ui.form.fn.hidden`             | `(v, data, context, entry) => boolean`                            | `@ui.form.hidden`        | Hide the field. The form's validator still judges it — its errors show in the form's banner; `useAsField` rules under it never run. |
| `@ui.form.fn.disabled`           | `(v, data, context, entry) => boolean`                            | `@ui.form.disabled`      | Disable input.                                                                                                                      |
| `@ui.form.fn.readonly`           | `(v, data, context, entry) => boolean`                            | `@meta.readonly`         | Read-only mode. When `readonly === true` AND `@ui.form.fn.value` is set, AsField writes the computed value back into the model.     |
| `@ui.form.fn.options`            | `(v, data, context, entry) => TFormEntryOptions[]`                | `@ui.form.options`       | Computed select/radio options.                                                                                                      |
| `@ui.form.fn.value`              | `(v, data, context, entry) => unknown`                            | `@meta.default`          | For phantom paragraphs/actions — display value. For data fields — also writes back when readonly.                                   |
| `@ui.form.fn.attr`               | array `[{ name, fn }]`                                            | `@ui.form.attr`          | Computed attribute key-values forwarded to the input element.                                                                       |
| `@ui.form.fn.classes`            | `(v, data, context, entry) => string \| Record<string, boolean>`  | `@ui.form.classes`       | Computed extra CSS classes on the field wrapper.                                                                                    |
| `@ui.form.fn.styles`             | `(v, data, context, entry) => Record<string, string>`             | `@ui.form.styles`        | Computed inline styles on the field wrapper.                                                                                        |
| `@ui.form.fn.title`              | `(v, data, context, entry) => string`                             | `@meta.label`            | On a nested object/array/union field — computed title in the collapsible header.                                                    |
| `@ui.form.fn.title` (root)       | `(data, context) => string`                                       | `@meta.label`            | Form-level: computed form title.                                                                                                    |
| `@ui.form.fn.description` (root) | `(data, context) => string`                                       | `@meta.description`      | Form-level: computed form description.                                                                                              |
| `@ui.form.fn.submit.text`        | `(data, context) => string`                                       | `@ui.form.submit.text`   | Form-level: computed submit-button text.                                                                                            |
| `@ui.form.fn.submit.disabled`    | `(data, context) => boolean`                                      | n/a                      | Form-level: computed submit-button disabled state.                                                                                  |
| `@ui.form.validate`              | `(v, data, context, entry) => true \| string`                     | n/a                      | Custom validator. Returns `true` for valid; any string is the error message.                                                        |
| `@ui.form.validate` (root)       | `(v, data, context, entry) => true \| string`, `v` = whole object | n/a                      | Form-level rule shown in the form banner — see `forms.md` → "Form-level rule".                                                      |

The static counterpart (e.g. `@ui.form.label`) is read when the `.fn.` variant is absent. When both are present, the `.fn.` value wins.

A field with its own `@ui.form.attr` / `@ui.form.fn.attr` does not get those of its type (same key replaces): repeat the ones it needs. Only `@ui.form.classes` and `@ui.form.styles` add up.

## Recipes

All examples assume `installDynamicResolver()` has been called.

### Hide a field unless a sibling is set

```atscript
country: string

@ui.form.fn.hidden '(_, data) => !data.country'
state?: string
```

### Compute a label from a sibling

```atscript
country: string

@ui.form.fn.label '(_, data, ctx, entry, t) => t("Phone for {country}", { country: data.country || t("unknown") })'
phone: string
```

### Options list driven by data

```atscript
country: 'US' | 'CA' | 'UK'      // literal union → select with these options

@ui.form.fn.options '(_, data) => { const map = { US: ["NY","CA"], CA: ["ON","QC"], UK: ["LDN","SCT"] }; return (map[data.country] || []).map(v => ({ value: v, label: v })); }'
@ui.form.fn.disabled '(_, data) => !data.country'
region?: string
```

### Custom validator

```atscript
@ui.form.validate '(v) => v.length > 500 ? "Too long, keep it under 500 chars" : true'
message?: string
```

Cross-field validator — read another field via `data`:

```atscript
password: string

@ui.form.validate '(v, data) => v === data.password ? true : "Passwords do not match"'
passwordConfirm: string
```

Form-level rule on the interface (banner, not a field error) — see `forms.md` → "Form-level rule".

### Conditional submit text + disabled

```atscript
@ui.form.fn.submit.text '(data) => data.id ? "Update" : "Create"'
@ui.form.fn.submit.disabled '(data) => !data.email'
export interface User {
    id?: number
    email: string
    name: string
}
```

### Phantom paragraph displaying computed text

```atscript
@meta.label 'Summary'
@ui.form.type 'paragraph'
@ui.form.fn.value '(_, data, ctx, entry, t) => t("{count} items, total {total}", { count: data.items.length, total: data.items.reduce((s, i) => s + i.price, 0).toFixed(2) })'
summary?: string
```

The field never enters the data — `paragraph` is a phantom renderer. `_` is `v` (always `undefined` for phantoms). The whole sentence is one `t(...)` template, so a translating server serves it in `$i18n`; `"… items" + x` concatenation could never match a translation.

### Readonly field that auto-fills

```atscript
quantity: number
unitPrice: number

@meta.readonly
@ui.form.fn.value '(_, data) => data.quantity * data.unitPrice'
total: number
```

`readonly === true` AND `@ui.form.fn.value` set → AsField writes the computed value into `data.total` whenever inputs change. A function that throws writes nothing: the field keeps its value, the error is logged once with the field's path (Vue: `app.config.errorHandler`, when set), and the value is computed as soon as the data has what the function reads, another computed field's value included (any order). Guard late data: `data.address?.city`.

Defaults (new form, `reset()`, added row / optional object / variant): `data` is `{}` for a new form and there is no `entry`; a function that throws is asked again once the other defaults are there (`data.lines.length` → `0`), else the field starts unset. An editable field is not computed later.

React, any other fn that throws: in the first render of its field an error of the page (error boundary); later the last text stays, all else of the field goes on, and the error goes to `reportError` once.

Banner and section error counts are isolated per field: a label that throws lists the error under the field's name, a `fn.hidden` that throws lists the field's error (never lost), a rule that throws leaves its field the error it had. Vue: `app.config.errorHandler`, else the console, once per message.

## Function-string syntax

`compileFieldFn` wraps the string in:

```typescript
return (${fnStr})(v, data, context, entry)
```

So the string is treated as a single expression that produces a function. Accepted forms:

```typescript
// Arrow expression
"(v, data) => !data.foo";

// Arrow with block body
"(v, data) => { const out = !data.foo; return out; }";

// Comma-operator (early-return style without a block)
'(v) => (v == null ? "Required" : true)';

// Function expression
'function(v, data) { return v > data.limit ? "Too high" : true }';
```

Compilation is **lazy** (first read) and **cached** by string body via `FNPool` from `@prostojs/deserialize-fn`. Two fields whose annotations share an identical string share one compiled function — no extra `new Function` cost.

## Security model

`new Function` runs in the host's full scope — these functions can call any globals available at runtime (`fetch`, `localStorage`, `window`, ...). The design assumes:

- `.as` files are **compile-time-validated, trusted source** under your repository.
- Annotation strings are **author-controlled, not user-controlled**.

Never store user-authored annotation strings and feed them into `installDynamicResolver()`. If you must accept user-authored validation, write a regular submit handler in your component instead.

The compiler does NOT sandbox. There is no allow-list of identifiers.

**Content-Security-Policy:** every function string (`@ui.form.fn.*`, `@ui.table.fn.*`, `@ui.form.validate`) is compiled in the browser with `new Function`. A page with a CSP runs them only if its `script-src` allows `'unsafe-eval'` — otherwise the browser refuses to compile them. Under a CSP without `'unsafe-eval'`, keep these annotations off the models that page renders.

## allStatic optimization

`FormFieldDef.allStatic === true` when the field's prop carries NO `@ui.form.fn.*` / `@ui.table.fn.*` annotations. AsField's hot path checks this:

```typescript
if (props.field.allStatic) {
  // Fast path: no fn keys → no scope, no computeds.
  hasCustomValidators = false;
  disabled = getFieldMeta(prop, UI_FORM_DISABLED) !== undefined;
  // ... read every prop once, return raw values (not ComputedRefs)
}
```

- Without dynamic fns, all field props are plain values (no reactive subscriptions, no scope construction).
- The `emptyScope` is a module-level singleton shared across every `allStatic` AsField mount.

When at least one `@ui.form.fn.*` is present, AsField takes the dynamic path:

- Computes the field-level scope lazily (`baseScope` for boolean constraints, `fullScope` adds `entry`).
- Wraps every annotation read in a `computed()` that subscribes to the scope changes.

Cost model: a form with N fields where none use dynamic fns has zero reactive overhead beyond the model bindings. Adding one dynamic field costs one scope + one computed per dynamic annotation on that field. Static fields in the same form stay on the fast path.
