---
description: The package that runs the functions in your types - its plugin, the one call that installs it, what the functions get, and the compilers for tests and own renderers.
outline: [2, 3]
---

# @atscript/ui-fns

Runs the functions that stand in annotations: `@ui.form.fn.*`, `@ui.table.fn.*` and `@ui.form.validate`. Without this package they are ignored, without a message. How to write them is in [Dynamic Fields](/forms/dynamic-fields); this page has the exports.

```bash
npm install @atscript/ui-fns
```

```ts
// src/main.ts
import { installDynamicResolver } from "@atscript/ui-fns";

installDynamicResolver();
```

::: danger These functions are code
The browser turns the text of an annotation into code (`new Function`). Load types only from servers you trust, and never put a text there that a user has written. A Content-Security-Policy has to allow `'unsafe-eval'`. More: [Security](/forms/dynamic-fields#security).
:::

## Set up

### Plugin {#plugin}

```js
// atscript.config.js
import ts from "@atscript/typescript";
import uiFnsPlugin from "@atscript/ui-fns/plugin";
import uiPlugin from "@atscript/ui/plugin";

export default {
  rootDir: "src",
  plugins: [ts(), uiPlugin(), uiFnsPlugin()],
};
```

Teaches the compiler the annotations with functions, next to the [plugin of `@atscript/ui`](/api/ui#plugin). A function with a syntax error stops the compiler.

### `installDynamicResolver()` {#installdynamicresolver}

```typescript
function installDynamicResolver(): void;
```

Call it once, before the first form or table, and on a server that renders your pages too. Annotations with fixed values work as before.

It **replaces** the list of [default validator plugins](/api/ui-forms#setdefaultvalidatorplugins), so add your own after it.

## What a function gets

### `TFnScope` {#tfnscope}

```typescript
interface TFnScope<V = unknown, D = Record<string, unknown>, C = Record<string, unknown>> {
  /** The value of the field. */
  v?: V;
  /** The data of the whole form. */
  data: D;
  /** The `formContext` of your page. */
  context: C;
  /** What the form knows about the field. */
  entry?: TFieldEvaluated;
  /** A text in the language of the user. Default: that of the app. */
  t?: UiT;
}
```

A function at a field is called as `(v, data, context, entry, t)`, one above the type as `(data, context, t)`. Where you pass a `scope` yourself, as to [`isFieldHidden()`](/api/ui#isfieldhidden), it is such an object. Guide: [What a function gets](/forms/dynamic-fields#scope-passed-to-every-function).

### `TFieldEvaluated` {#tfieldevaluated}

```typescript
interface TFieldEvaluated {
  /** The path in the data of the form: `"lines.0.pieces"`. */
  field: string;
  /** Its last part: `"pieces"`. */
  name: string;
  type: string;
  component?: string;
  optional?: boolean;
  disabled?: boolean;
  hidden?: boolean;
  readonly?: boolean;
  options?: TFormEntryOptions[];
}
```

The argument `entry`. A function of `@ui.form.fn.options` gets it without `options`.

### `TTableFnScope` {#ttablefnscope}

```typescript
interface TTableFnScope<R = Record<string, unknown>> {
  row: R;
  /** `searchTerm`, `filters`, `sorters` and `rowIndex` of the table. */
  ctx: Record<string, unknown>;
  t?: UiT;
}
```

For the functions of [`@ui.table.fn.*`](/tables/annotations), called as `(row, ctx, t)` for each cell.

`TComputed<T>` is a type for your own code: a value, or a function that makes it from a `TFnScope`.

```typescript
type TComputed<T> = T | ((scope: TFnScope) => T);
```

## Run a function yourself

### `compileFieldFn()` and others {#compilefieldfn}

```typescript
/** `(v, data, context, entry, t) => …` */
function compileFieldFn<R = unknown>(fnStr: string): (scope: TFnScope) => R;
/** `(data, context, t) => …`, for the title and the submit button. */
function compileTopFn<R = unknown>(fnStr: string): (scope: TFnScope) => R;
/** `(row, ctx, t) => …` */
function compileTableFn<R = unknown>(fnStr: string): (scope: TTableFnScope) => R;
/** As `compileFieldFn()`, for a rule: `true`, or the message. */
function compileValidatorFn(fnStr: string): (scope: TFnScope) => boolean | string;
```

Make a function from the text of an annotation, for example to test it. The same text gives the same function. A syntax error throws here, and what the function itself throws is not caught.

```ts
import { compileFieldFn } from "@atscript/ui-fns";

const hidden = compileFieldFn<boolean>("(v, data) => !data.gift");
hidden({ data: { gift: false }, context: {} }); // true
```

## Rules in a validator of your own

### `uiFnsValidatorPlugin()` {#uifnsvalidatorplugin}

```typescript
function uiFnsValidatorPlugin(): TValidatorPlugin;
```

A [validator plugin](https://atscript.dev/packages/typescript/validator-plugins). Runs `@ui.form.validate` in a [validator of Atscript](https://atscript.dev/packages/typescript/validation) that you make yourself. In forms it works already. A rule passes only with `true`. A text that it returns is the message, anything else gives "Validation failed".

```ts
import { uiFnsValidatorPlugin } from "@atscript/ui-fns";
import { Order } from "./order.as";

export function check(order: Order) {
  const validator = Order.validator({ plugins: [uiFnsValidatorPlugin()] });
  // the third argument is what the rules get
  return validator.validate(order, true, { data: order, context: {} }) || validator.errors;
}
```

After a failed rule, the other rules of a single field are skipped. The fields inside an object, a list or a tuple are still checked.

### `TValidatorContext` {#tvalidatorcontext}

```typescript
interface TValidatorContext {
  data: Record<string, unknown>;
  context: Record<string, unknown>;
  /** The texts for the messages. Default: those of the app. */
  t?: UiT;
  /** Where the value is in the data of the form, when you validate a single field. Default `""`. */
  path?: string;
}
```

The third argument of `validate()`. Without it the rules get empty objects.

## For adapters

Exported for the packages for Vue and React, and for an adapter of your own. An app does not need them.

### `buildFieldEntry()` {#buildfieldentry}

```typescript
function buildFieldEntry(
  field: FormFieldDef,
  baseScope: TFnScope,
  path: string,
  opts?: TBuildFieldEntryOpts,
): TFnScope;

type TBuildFieldEntryOpts = Partial<Pick<TFieldEvaluated, "disabled" | "hidden" | "readonly">> & {
  /** Translates the labels and descriptions of options in the type. Leave it out for a type that a server has translated. */
  modelT?: UserTextT;
};
```

A copy of a scope with the `entry` of a field, for functions and rules that read it. `path` is the place of the field in the data of the form. `opts` has the states that you know already, such as the lock of an object around the field; the others are read from the type.

| Export                 | What it does                                                                                             |
| ---------------------- | -------------------------------------------------------------------------------------------------------- |
| `DynamicFieldResolver` | the [`FieldResolver`](/api/ui#field-resolver) that `installDynamicResolver()` sets, as a class to extend |
