---
description: The server side of workflows with forms, for Moost - step decorators, the endpoint, the answer at the end of a run, the annotations, and the store for a database table.
outline: [2, 3]
---

# @atscript/moost-wf

Workflows with forms on a server with [Moost](https://moost.org/wf/): a [step](https://moost.org/wf/steps) asks for a form and gets the checked answer. The guide is [Workflows](/workflows/). The page in the browser is made with [`@atscript/vue-wf`](/api/vue-wf) or [`@atscript/react-wf`](/api/react-wf).

```bash
npm install @atscript/moost-wf @moostjs/event-wf @moostjs/event-http moost
```

```ts fragment
import { finishWf, WfAction, WfInput } from "@atscript/moost-wf";
```

The [annotations](#annotations) come from `@atscript/moost-wf/plugin`, the [store](#aswfstore) from `@atscript/moost-wf/store`.

## In a step

### `@WfInput()` {#wfinput}

```typescript
function WfInput(opts?: UseAtscriptWfOpts & { pass?: boolean }): ParameterDecorator;
```

Gives the step the answer of the user, checked with the type of the parameter. Without an answer the page gets the form, and the body of the step does not run.

| Option      | Default | Meaning                                                                                                                         |
| ----------- | ------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `pass`      | `false` | The step also runs for an [action](/workflows/actions) without data. The parameter is `undefined` then, so write `input?: Form` |
| `translate` | `true`  | As in [`serializeFormSchema()`](#serializeformschema)                                                                           |

What comes in, and what the step gets:

| Request                                                    | Result                                                                                                                 |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| A submit                                                   | The data: normalized, checked, without properties that the type does not have. Or the form again, with the errors      |
| No answer yet, or one without data                         | The form                                                                                                               |
| An action with data (`@wf.action.withData`)                | The data as the user has filled it in so far. What is empty or missing is no error. What is filled in and wrong is one |
| An action without data (`@ui.form.action`), with `pass`    | `undefined`                                                                                                            |
| An action without data, without `pass`; or data next to it | The form again, with an error                                                                                          |
| An action that the form does not declare                   | The form again, with an error                                                                                          |

::: warning The draft of an action has the type of the full form
For an action with data, texts can be `""`, numbers `null`, and any field can be missing, although TypeScript says otherwise. Check before you use a value.
:::

`@WfInput()` is the check of this parameter. A global `validatorPipe()` of [`@atscript/moost-validator`](https://atscript.dev/packages/moost-validator/) leaves it alone. The type must be there at run time: import the form without `type`, and do not write `Form | undefined`. Guide: [Form Input & Errors](/workflows/form-input).

### `@WfAction()` {#wfaction-form}

```typescript
function WfAction<T extends TAtscriptTypeDef>(
  type: TAtscriptAnnotatedType<T>,
  opts?: UseAtscriptWfOpts,
): ParameterDecorator;
```

Gives the step the name of the [action](/workflows/actions), or `undefined` for a submit. `type` is the form of the step. An action that this form does not declare is refused, and the body does not run: so a step gets no name that somebody made up.

### `useAtscriptWf()` {#useatscriptwf-type-opts}

```typescript
function useAtscriptWf<T extends TAtscriptTypeDef>(
  type: TAtscriptAnnotatedType<T>,
  opts?: UseAtscriptWfOpts,
): {
  resolveInput(opts?: { partial?: "deep" }): InferDataType<T>;
  resolveAction(): string | undefined;
  requireInput(opts?: {
    errors?: Record<string, string>;
    formMessage?: string;
  }): StepRetriableError<{
    outlet: "http";
    payload: unknown;
    context: Record<string, unknown>;
  }>;
};

/** `{ translate?: boolean }`, see `serializeFormSchema()`. */
type UseAtscriptWfOpts = SerializeFormSchemaOpts;
```

The parts of the two decorators, as functions. Call it in a step.

| Function        | What it does                                                                                                                                                                                                                       |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resolveInput`  | Returns the checked data, or throws `requireInput()` with the errors. `partial: "deep"` takes a half-filled form, as for an action with data. It does not look at the action                                                       |
| `resolveAction` | Returns the name of the action, or `undefined`. Throws for one that the form does not declare. It does not look at the data                                                                                                        |
| `requireInput`  | Makes the error that shows the form again: **throw it**. `errors` has a message for each path (`"address.zip"`), `formMessage` is one for the whole form. With a [translator](/guide/i18n-server) both are looked up by their text |

```ts fragment
throw useAtscriptWf(AddressForm).requireInput({ errors: { zip: "We do not deliver there yet" } });
```

Guide: [Refuse a valid answer](/workflows/form-input#refuse-a-valid-answer).

## The endpoint

### `handleAsOutletRequest()` {#handleasoutletrequest-opts-deps}

```typescript
function handleAsOutletRequest(
  config: WfOutletTriggerConfig,
  deps: WfOutletTriggerDeps,
): Promise<unknown>;
```

Starts and resumes the runs of a route. `config` and `deps` are those of `handleWfOutletRequest()` of Moost: see [the trigger](https://moost.org/wf/outlets-api#the-trigger). `deps` is the `MoostWf` of your constructor, as it is. Guide: [The endpoint](/workflows/server-authoring#the-endpoint).

What it adds is `finished: true` in the answer of a finished run, by which `<AsWfForm>` knows it. The answers:

| Answer                                    | For the page                                                                                                                                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `{ inputRequired: { payload, context } }` | A form: `payload` is the type, `context` the keys of `@wf.context.pass` and `errors`                                                                                                             |
| `{ finished: true, … }`                   | The end                                                                                                                                                                                          |
| `{ sent: true }`, `{ outlet: "…" }`       | The run waits elsewhere, for a link in an email for example. A `message` next to it, a text or a [`WfMessage`](#wffinished), is [shown on the page](/workflows/finish-screens#goes-on-elsewhere) |
| `{ waiting: true }`                       | The same, from an [outlet of your own](/workflows/outlets-resume#other-ways-out) without a response                                                                                              |
| `{ error }`                               | A failure                                                                                                                                                                                        |

Next to it stands the new token (`wfs`), if there is one. A list, a text or `null` as the result of a run goes out as it is, and `<AsWfForm>` does not take it for an end. For a client that is not ours, use `handleWfOutletRequest()` and [`createHttpOutlet()`](https://moost.org/wf/outlets-api#createhttpoutlet-options) of Moost.

### `createAsHttpOutlet()` {#createashttpoutlet}

```typescript
function createAsHttpOutlet(): WfOutlet;
```

The outlet that sends a form to `<AsWfForm>`. Put it into `outlets` of the endpoint. A payload with `finished`, `sent`, `outlet` or `error` goes out as it is. So a step can wait for a webhook with `outletHttp({ outlet: "awaiting-payment" })`: the page takes it as the end, and the answer still has the token.

## The end of a run {#finish-screen-envelope}

### `finishWf()`, `abortWf()` {#finishwf}

```typescript
function finishWf<T = unknown>(opts?: FinishWfOpts<T>): void;
function abortWf(reason: string, opts?: FinishWfOpts): void;

interface FinishWfOpts<T = unknown> {
  /** Anything that your page wants to know. It is not shown. */
  data?: T;
  /** A text on the finish screen. */
  message?: WfMessage;
  /** What comes then: a redirect, a countdown, or buttons. */
  next?: WfNext;
}
```

::: warning The next steps still run
They set the answer for the end of the run. Neither ends it: see [End a run early](/workflows/server-authoring#end-a-run-early).
:::

`abortWf()` adds `aborted: true` and your `reason`, which is for code and is never translated. The texts of the message and the buttons are, with a [translator](/guide/i18n-server). The last call wins. Neither can set a cookie: see [Set a cookie at the end](/workflows/finish-screens#set-a-cookie-at-the-end). Guide: [Finish Screens](/workflows/finish-screens).

### `WfFinished` {#wffinished}

```typescript
interface WfFinished<TData = unknown> {
  finished: true;
  data?: TData;
  message?: WfMessage;
  next?: WfNext;
  aborted?: boolean;
  reason?: string;
}

interface WfMessage {
  level: "info" | "success" | "warn" | "error";
  text: string;
}

type WfNext =
  | { trigger: "immediate"; action: WfActionRequest }
  | {
      trigger: "auto";
      timeoutMs: number;
      action: WfActionRequest;
      /** `behavior` is `"now"` unless given. */
      skipButton?: { label: string; behavior?: "now" | "cancel" };
    }
  | { trigger: "manual"; primary?: WfButton; options?: WfButton[] };

interface WfButton {
  label: string;
  action: WfActionRequest;
}

type WfActionRequest =
  | { type: "redirect"; target: string; reason?: string }
  | { type: "reload" }
  | { type: "dismiss" };
```

What goes out. The same types are in `@atscript/vue-wf` and `@atscript/react-wf`.

### `isWfFinished()` {#iswffinished}

```typescript
function isWfFinished(v: unknown): v is WfFinished;
```

`true` for an object with `finished: true`. For an endpoint or an outlet of your own.

## Send a form yourself

For a step that returns [`outletHttp()`](https://moost.org/wf/outlets-api#outlethttp-form-context), or an outlet of your own. A step with `@WfInput()` needs none of these.

### `serializeFormSchema()` {#serializeformschema}

```typescript
function serializeFormSchema(type: TAtscriptAnnotatedType, opts?: SerializeFormSchemaOpts): unknown;

interface SerializeFormSchemaOpts {
  /** Default `true`: the texts are sent in the language of the request. `false`: as they are in the type. */
  translate?: boolean;
}
```

The type of a form as JSON, as the page needs it. The names in `@wf.context.pass` are not in it. Of a table that a field refers to, it has the name, the address and the other annotations of the table, but not its fields. Translating needs a [translator](/guide/i18n-server).

::: warning Do not change the result
All requests get the same object. A change in it reaches every user. Return a changed copy instead.
:::

### `extractPassContext()` {#extractpasscontext}

```typescript
function extractPassContext(
  type: TAtscriptAnnotatedType,
  wfContext: Record<string, unknown>,
): Record<string, unknown>;
```

The part of the context that the form lets through with `@wf.context.pass`.

```ts fragment
return outletHttp(serializeFormSchema(AddressForm), extractPassContext(AddressForm, ctx));
```

### `getFormActions()` {#getformactions}

```typescript
function getFormActions(type: TAtscriptAnnotatedType): {
  /** Those of `@ui.form.action`. */
  actions: string[];
  /** Those of `@wf.action.withData`. */
  actionsWithData: string[];
};
```

The ids of the actions that a form declares, also inside nested objects. A field with both annotations counts as one with data. Actions in the rows of a list or in a variant of a union are not among them, and are refused.

## Annotations

Plugin for the compiler, next to that of `@atscript/ui`:

```js
// atscript.config.js
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";
import wfPlugin from "@atscript/moost-wf/plugin";

export default {
  plugins: [ts(), uiPlugin(), wfPlugin()],
};
```

| Annotation                        | On                 | What it does                                                                                                                                                                                                                                                 |
| --------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@wf.context.pass 'total'`        | a form, repeatable | Sends this key of the context to the page. **Every other key stays on the server.** See [Pass Context to the Form](/workflows/context)                                                                                                                       |
| `@wf.action.withData 'saveDraft'` | a field            | An action that sends the data of the form. A `@ui.form.action` on the same field gives it the text of its link, and needs the same id. See [Actions](/workflows/actions)                                                                                     |
| `@wf.store.fromContext 'orderId'` | a column           | A copy of a value of the context, in the table of [`AsWfStore`](#aswfstore). The argument is a path with dots, without lists. The column is a `string`, a `number` or a `boolean`, optional or with a default. See [Find a run](/workflows/store#find-a-run) |

## The store

### `AsWfStore` {#aswfstore}

```typescript
import type { AtscriptDbTable } from "@atscript/db";
import type { WfState, WfStateStore } from "@moostjs/event-wf";

class AsWfStore implements WfStateStore {
  constructor(opts: AsWfStoreOptions);

  set(handle: string, state: WfState, expiresAt?: number): Promise<void>;
  /** `null` for an unknown or expired run. */
  get(handle: string): Promise<{ state: WfState; expiresAt?: number } | null>;
  delete(handle: string): Promise<void>;
  /** Of several calls at once, one gets the run, the others `null`. */
  getAndDelete(handle: string): Promise<{ state: WfState; expiresAt?: number } | null>;
  /** Deletes expired rows, and returns how many. */
  cleanup(opts?: { retention?: number }): Promise<number>;
  /** Fills the columns of `@wf.store.fromContext` in old rows, and returns how many. */
  heal(opts?: { filter?: Record<string, unknown>; batchSize?: number }): Promise<number>;
}

interface AsWfStoreOptions {
  table: AtscriptDbTable<any>;
  actor?: () => string | undefined;
  clock?: { now(): number };
}
```

Keeps the waiting runs in a [table](https://db.atscript.dev/api/tables) of your Atscript DB. Give it to [`HandleStateStrategy`](https://moost.org/wf/outlets-api#handlestatestrategy) of Moost. Guide, with the options: [Store Runs in Your Database](/workflows/store).

- `handle` is the text that the strategy passes in. With `hashHandles: true` it is a hash, so the table has [no working token](/workflows/state-persistence#handles-hashed-at-rest).
- **`cleanup()` is your part**: nothing deletes all expired rows by itself. `retention` keeps them so many milliseconds longer, default `0`. `Infinity` deletes nothing.
- `heal()` reads `batchSize` rows at a time, default `100`.

### `AsWfStateRecord` {#aswfstaterecord}

```typescript
class AsWfStateRecord {
  handle: string;
  /** The workflow, with a slash in front: `/orders/checkout`. */
  schemaId: string;
  expiresAt?: number;
  createdAt: number;
  updatedAt: number;
  createdBy?: string;
  lastUpdatedBy?: string;
  // … `state`: the run as JSON. Its context is `state.context`.
}
```

The record that your table extends with a key of its own. `handle` is unique; `schemaId`, `expiresAt` and `updatedAt` have an index. `handle` and `schemaId` have at most 256 characters, `createdBy` and `lastUpdatedBy` 128. The import path is the same in a `.as` file: [the table](/workflows/store#the-table).

### Extend the store {#subclassing}

Protected methods of `AsWfStore`, for a class of your own:

| Method                                          | Override it to                                                                                                                                                            |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getActor()`                                    | Say who is at work, for `createdBy` and `lastUpdatedBy`. By default the option `actor`                                                                                    |
| `findRow(handle)`                               | Look a run up another way, such as within one tenant. **Return the whole row**: its key, `createdAt` and `updatedAt` say which row is used up, or `getAndDelete()` throws |
| `buildSetPayload(handle, state, opts)`          | Write columns of your own. `opts` has `expiresAt`, `existing` (the row until now, or `null`), `now` and `actor`                                                           |
| `assembleResult(row)`                           | Make the state from a row                                                                                                                                                 |
| `applyShadows(payload, state)`                  | Change what is written into the columns of `@wf.store.fromContext`                                                                                                        |
| `scanShadowFields()`                            | Say which columns these are                                                                                                                                               |
| `resolvePath(obj, path)`                        | Read a value from the context. A list on the way gives `undefined`                                                                                                        |
| `coerceShadowValue(raw, spec)`                  | Convert a value. `undefined`: write none                                                                                                                                  |
| `onShadowTypeMismatch(field, expected, actual)` | Report a value of the wrong type. By default a warning in the console, once for each column                                                                               |
| `resolveFieldPrimitive(fieldType)`              | Say the type of such a column                                                                                                                                             |

The types `StoredRow` (a row with its state) and `ShadowFieldSpec` (one such column) are exported for these methods.

`findRow()` and `buildSetPayload()` do not cover `delete()`, `cleanup()`, `heal()` and the replacing of a row in `set()`: see [Several customers in one table](/workflows/store#several-customers-in-one-table).
