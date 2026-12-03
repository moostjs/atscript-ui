# @atscript/ui-fns

Opt-in dynamic resolver that wires `@ui.form.fn.*`, `@ui.table.fn.*`, and `@ui.form.validate` annotation strings into the global resolver in [`@atscript/ui`](/api/ui). Without this package every `@ui.fn.*` annotation is silently ignored.

## Contents

- [Plugin](#plugin)
- [Installer](#installer)
- [Dynamic resolver](#dynamic-resolver)
- [Compilers](#compilers)
- [Validator plugin](#validator-plugin)
- [Helpers](#helpers)
- [Types](#types)
- [Security](#security)
- [Performance](#performance)

## Plugin

`@atscript/ui-fns/plugin` registers the build-time `@ui.fn.*` annotation keys (form + table) and `@ui.form.validate`. Add it next to `uiPlugin()` in `atscript.config.ts`:

```typescript
import uiPlugin from "@atscript/ui/plugin";
import uiFnsPlugin from "@atscript/ui-fns/plugin";

export default {
  plugins: [uiPlugin(), uiFnsPlugin()],
};
```

## Installer

### `installDynamicResolver()`

One-shot installer. Calls `setResolver(new DynamicFieldResolver())` and `setDefaultValidatorPlugins([uiFnsValidatorPlugin()])`. Invoke once at app startup, before any form/table is built.

```typescript
import { installDynamicResolver } from "@atscript/ui-fns";

installDynamicResolver();
```

After this, every `resolveFieldProp`/`resolveFormProp` call walks the `ui.fn.*` keys first and compiles them on demand. Static annotations still work exactly as in `@atscript/ui`.

## Dynamic resolver

### `DynamicFieldResolver`

Class implementing [`FieldResolver`](/api/ui#field-resolver). Compiles and evaluates `@ui.form.fn.*` / `@ui.table.fn.*` annotation strings on demand, falling back to static resolution via `resolveStatic`.

```typescript
class DynamicFieldResolver implements FieldResolver {
  resolveFieldProp<T>(prop, fnKey, staticKey, scope, opts?): T | undefined;
  resolveFormProp<T>(type, fnKey, staticKey, scope, opts?): T | undefined;
  hasComputedAnnotations(prop: TAtscriptAnnotatedType): boolean;
}
```

`hasComputedAnnotations` returns true when at least one metadata key on the prop starts with `ui.form.fn.` or `ui.table.fn.` — the Vue form/table layers use this as a perf flag to skip per-keystroke re-resolution for fully static fields.

### Attr handling

Keys ending in `attr` (`UI_FORM_FN_ATTR`, `UI_TABLE_FN_ATTR`) store `[{ name, fn }]` arrays instead of a single fn string; the resolver evaluates each entry and merges into a single record.

## Compilers

The functions return a callable bound to a [`TFnScope`](#types) ([`TTableFnScope`](#ttablefnscope) for table fns). Compiled functions are cached in an internal `FNPool` keyed by the source string.

### `compileFieldFn(fnStr)`

```typescript
function compileFieldFn<R = unknown>(fnStr: string): (scope: TFnScope) => R;
```

The string is wrapped as:

```javascript
return (<fnStr>)(v, data, context, entry, t)
```

`t` is the scope's `t`, else the active UI texts (see [`TFnScope`](#tfnscope)).

So a field-level dynamic annotation reads like:

```atscript
@ui.form.fn.hidden '(v, data) => !data.optedIn'
```

### `compileTopFn(fnStr)`

```typescript
function compileTopFn<R = unknown>(fnStr: string): (scope: TFnScope) => R;
```

Form-level wrapping — no leaf value or entry:

```javascript
return (<fnStr>)(data, context, t)
```

Used for root-interface `@ui.form.fn.title`, `@ui.form.fn.description`,
`@ui.form.fn.submit.text`, `@ui.form.fn.submit.disabled`.

### `compileTableFn(fnStr)`

```typescript
function compileTableFn<R = unknown>(fnStr: string): (scope: TTableFnScope) => R;
```

Per-cell wrapping for `@ui.table.fn.*` (since 0.1.165):

```javascript
return (<fnStr>)(row, ctx, t)
```

### `compileValidatorFn(fnStr)`

Delegates to `compileFieldFn` with a narrowed return type. Returns `true` for valid, or a string error message for invalid.

```typescript
function compileValidatorFn(fnStr: string): (scope: TFnScope) => boolean | string;
```

## Validator plugin

### `uiFnsValidatorPlugin()`

Returns a [`TValidatorPlugin`](/api/ui#validators) that walks `@ui.form.validate` annotations on a field, compiles each, and reports the first non-`true` result as the field's validation error. On an object, array or tuple (including an interface-level rule), the error is reported at the container's path and the container's children are still validated. See [Form-level errors](/forms/validation#form-level-errors).

```typescript
function uiFnsValidatorPlugin(): TValidatorPlugin;
```

The plugin is auto-registered by `installDynamicResolver()`. Re-export and add it manually if you need a fine-grained Validator instance.

```atscript
@ui.form.validate '(v, data) => v === data.passwordConfirm || "Passwords do not match"'
password: string
```

See [Validation](/forms/validation) for end-to-end usage.

## Helpers

### `buildFieldEntry(field, baseScope, path, opts?)`

`baseScope` with the field's evaluated `entry` — the `entry` of a `@ui.form.fn.*` fn and of a `@ui.form.validate` rule. The one builder: `<AsField>`, `useAsFieldScope().scopeFor(field, { withEntry: true })` and the validator plugin all build it here.

```typescript
function buildFieldEntry(
  field: FormFieldDef,
  baseScope: TFnScope,
  path: string,
  opts?: TBuildFieldEntryOpts,
): TFnScope;

/** The field's own flags when the caller resolved them already; else resolved in `baseScope`. */
type TBuildFieldEntryOpts = Partial<Pick<TFieldEvaluated, "disabled" | "hidden" | "readonly">> & {
  /** Since 0.1.170: translates the model's option labels of `entry.options` (`useAsModelTexts()()`). */
  modelT?: UserTextT;
};
```

- `path` is the field's path in the form data — `entry.field`; its last segment is `entry.name`. `entry.type` and `entry.component` are the field def's (`FormFieldDef.type`, `.component`), `entry.optional` its prop's.
- `disabled`, `hidden` and `readonly` are the field's own state in `baseScope` — [`isFieldDisabled`, `isFieldHidden`, `isFieldReadonly`](/api/ui#standalone-helpers) (a server-owned field is read-only) — unless `opts` gives them: always booleans.
- `options` are resolved in the full scope `{ ...baseScope, entry }`, so an options fn reads the entry too. `opts.modelT` (_since 0.1.170_) translates the static option labels (`@ui.form.options`, `@ui.literalLabel`) of a type compiled into the client, with the source text as the key; omit it for a served type, which arrives translated. The default boolean labels are worded with `baseScope.t`. See [Types compiled into the client](/guide/i18n#types-compiled-into-the-client).

The validator plugin judges a node as the field a form of its type renders (`createFormDef(node).rootField`), at its path in the form data (`TValidatorContext.path` joined with the walk's path), so a rule gets the same `entry` live and at submit.

_Changed in 0.1.208:_ it took the prop (`buildFieldEntry(prop, baseScope, path, opts?)`) and `opts` could set `name`, `type`, `component` and `optional`; without them `type` was `@ui.form.type` / `@ui.type` or `"text"` — a number field's rule got `"text"` — and the flags could be `undefined`. A live `@ui.form.validate` rule got `field: ""`; an `@ui.form.fn.*` fn of a field in an array row got the path inside the row (`qty`, not `rows.0.qty`).

## Types

### `TFnScope`

The eval scope passed to every compiled function. Properties become positional arguments inside the wrapping shim:

```typescript
interface TFnScope<V = unknown, D = Record<string, unknown>, C = Record<string, unknown>> {
  /** Current field value (leaf). Undefined for form-level fns. */
  v?: V;
  /** Whole form's domain data. */
  data: D;
  /** Caller-supplied formContext. */
  context: C;
  /** Resolved field meta (label, type, disabled, hidden, options, …). */
  entry?: TFieldEvaluated;
  /** Action name when the fn is evaluated during action dispatch. */
  action?: string;
  /** `t(text, params?)` — the text in the app's language (since 0.1.165). */
  t?: UiT;
}
```

Without a `t` in scope, the active UI texts are used (`provideAsLocale` in the
browser, else `setUiLocale`). What `t` returns and which results the resolver
shows through it: [Texts in the user's language](/forms/dynamic-fields#texts-in-the-users-language).

### `TTableFnScope`

The scope of a `@ui.table.fn.*` function, called as `(row, ctx, t)`. `<AsTable>` passes the row, the table state and its app's `t`.

```typescript
interface TTableFnScope<R = Record<string, unknown>> {
  row: R;
  /** searchTerm, filters, sorters, rowIndex */
  ctx: Record<string, unknown>;
  t?: UiT;
}
```

### `TComputed<T>`

Convenience union for "static value or scope-bound function".

```typescript
type TComputed<T> = T | ((scope: TFnScope) => T);
```

### `TFieldEvaluated`

Resolved per-field snapshot passed to validators and computed annotations as `entry` — built by [`buildFieldEntry`](#buildfieldentry-field-basescope-path-opts): `field` is the path in the form data, `name` its last segment.

```typescript
interface TFieldEvaluated {
  field: string;
  type: string;
  component?: string;
  name: string;
  disabled?: boolean;
  optional?: boolean;
  hidden?: boolean;
  readonly?: boolean;
  options?: TFormEntryOptions[];
}
```

### `TValidatorContext`

Per-call context passed via `validator.validate(value, safe, context)` and unpacked by `uiFnsValidatorPlugin`.

```typescript
interface TValidatorContext {
  data: Record<string, unknown>;
  context: Record<string, unknown>;
  /** The rules' `t`; a string result is reported through it. Default: the active UI texts. */
  t?: UiT;
  /**
   * Since 0.1.208: where the validated value sits in the form data — a field validated on its
   * own is walked from `""`, so its rules' `entry.field` starts here. Default `""`.
   */
  path?: string;
}
```

### `TBuildFieldEntryOpts`

Defined above next to [`buildFieldEntry`](#buildfieldentry-field-basescope-path-opts).

## Security

`compileFieldFn`, `compileTopFn`, and `compileValidatorFn` all use `new Function` under the hood (via `@prostojs/deserialize-fn`'s `FNPool`). The compiled function runs in the host JS realm — it sees `globalThis`, can throw, can loop forever.

This is **only safe for compile-time-validated schemas you author or trust**. Never accept user-authored fn strings from the network and feed them through this resolver. The atscript compiler validates expression syntax at build time so a typo fails CI rather than at runtime.

A page served with a Content-Security-Policy needs `script-src 'unsafe-eval'` to run them — see [Dynamic Fields — Security](/forms/dynamic-fields#security).

## Performance

- Every fn string is compiled once and cached in `FNPool` for the lifetime of the process. Identical strings on different fields share the same compiled function.
- `hasComputedAnnotations` short-circuits Vue's per-keystroke re-resolution: fields where every annotation is static skip the resolver loop entirely. The `FormFieldDef.allStatic` flag mirrors this on the form side.
- `buildFieldEntry` resolves constraints once, then reuses the entry across `options` and the rules of one node.

## Cross-links

- [Forms — Dynamic Fields](/forms/dynamic-fields)
- [Forms — Validation](/forms/validation)
- [@atscript/ui — FieldResolver](/api/ui#field-resolver)
- [@atscript/ui — Validators](/api/ui#validators)
