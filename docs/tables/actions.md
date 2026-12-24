---
outline: deep
---

# Actions & Selection

Actions are server-callable operations on a row, on a set of rows,
or on the table itself. They're declared on the server next to the
table's controller and the table renders them in the right place — a
dropdown in the row, a button on the toolbar, or a bulk button that
lights up only when rows are selected. Each action can declare an
`@InputForm` so the table opens a form dialog before submitting.

## Action levels

Three scopes:

| Scope   | Where it renders      | Operates on      |
| ------- | --------------------- | ---------------- |
| `row`   | per-row dropdown      | one row          |
| `rows`  | toolbar (bulk button) | selected rows    |
| `table` | toolbar               | the table itself |

The actions of a row are in a column of their own (`rowActionsColumn` of
`<AsTable>`) — a single button when the row has exactly one action, a `…`
dropdown when it has more. `<AsTableActions>` in your toolbar has those of
the table and of the selection:

::: vue

```vue
<AsTableRoot url="/api/db/tables/orders">
  <AsTableActions />
  <AsTable select="multi" row-actions-column="last" />
</AsTableRoot>
```

:::

::: react

```tsx fragment
<AsTableRoot url="/api/db/tables/orders">
  <AsTableActions />
  <AsTable select="multi" rowActionsColumn="last" />
</AsTableRoot>
```

:::

Declaration lives on the server — `@atscript/moost-db`'s `@DbAction`
decorator on the table's controller. The level is **inferred** from
the handler's parameter decorators (`@DbActionID()` → `row`,
`@DbActionIDs()` → `rows`, neither → `table`), and the table receives
the finished list — name, label, level, icon, intent — from the
`/meta` response's `actions` array:

```typescript
import {
  AsDbController,
  TableController,
  DbAction,
  DbActionID,
  DbActionIDs,
} from "@atscript/moost-db";
import { Post } from "@moostjs/event-http";
import { Order } from "./schema/order.as";
import { ordersTable } from "./db";

@TableController(ordersTable)
export class OrdersController extends AsDbController<typeof Order> {
  @Post("actions/ship")
  @DbAction("ship", { label: "Ship" })
  async ship(@DbActionID() id: { id: string }) {
    // one identifier → level: 'row'
  }

  @Post("actions/export")
  @DbAction("export", { label: "Export" })
  async exportOrders(@DbActionIDs() ids: { id: string }[]) {
    // identifier array → level: 'rows'
  }
}
```

`@DbAction` carries the full server-side wiring — handler, input
form, intent, gating, and the level itself. See the
[db.atscript.dev annotations reference](https://db.atscript.dev)
for the full surface. The table just renders what `/meta` reports.

## Input forms

An action with `@InputForm` declares a `.as` type as its input
schema:

```atscript
export interface RefundInput {
    @meta.label 'Amount'
    amount: number

    @meta.label 'Reason'
    reason: string
}
```

```typescript
@Post("actions/refund")
@DbAction("refund", { label: "Refund" })
async refund(@DbActionID() id: { id: string }, @InputForm(RefundInput) input: RefundInput) {
  // ...
}
```

When the user runs `refund`, the table loads that form and shows it in a
dialog. The fields are those of your forms: `@ui.form.*` annotations work, and
`formTypes` / `formComponents` of `<AsTableRoot>` replace the components
([field types](/forms/field-types)).

The dialog stays open while the action runs and closes when it succeeds.
When the server refuses the input, the dialog keeps what the user typed and
shows why: field errors on their fields, any other message at the top of the
form. The user corrects the input and submits again.

To replace the dialog, give yours as `actionFormDialog` of the
[`controls`](/tables/customization#controls-map-controls):

::: vue

It renders `state.actionForm` — loading, error, form, title, submit text, and
`busy` / `errors` of the submitted run — and answers with
`state.acceptActionForm(input)` / `state.dismissActionForm()`. See
[Action form](/api/vue-table#action-form).

:::

::: react

```tsx
import { AsForm, createDefaultTypes } from "@atscript/react-form";
import { useAsActionForm } from "@atscript/react-table";
import { Modal } from "./Modal";

const types = createDefaultTypes();

export function MyActionForm() {
  const { form, isOpen, submit, dismiss, release } = useAsActionForm();
  if (!isOpen || !form) return null;
  const cancel = () => {
    dismiss();
    release();
  };
  return (
    <Modal label={form.title} onCancel={cancel}>
      <h2>{form.title}</h2>
      {form.error && <p role="alert">{form.error}</p>}
      {form.def && form.formData && (
        <AsForm
          def={form.def}
          formData={form.formData}
          errors={form.errors}
          types={types}
          onSubmit={submit}
        />
      )}
      <button onClick={cancel}>Cancel</button>
    </Modal>
  );
}
```

`Modal` is a component of yours around `<dialog>`: [Dialogs of your own](/tables/own-ui-react#dialogs-of-your-own) has one.

`form` has the loaded form with its `title`, `submitText`, and `busy` and
`errors` of the submitted run.

:::

## Selection

`select` of `<AsTable>` says how rows are selected:

- `"none"` (default) — not at all.
- `"single"` — a click on a row selects it, and only it.
- `"multi"` — a column with checkboxes; clicks toggle.

`selectedRows` of the state is the list of what is selected: `rowValueFn` of
each row. Without it that is the row object itself. Give the table one that
returns a key, when the selection should outlive the rows it was made on:

::: vue

```vue
<AsTableRoot
  v-model:selected-rows="ids"
  url="/api/db/tables/orders"
  :row-value-fn="(row) => row.id"
>
  <AsTable select="multi" />
</AsTableRoot>
```

:::

::: react

```tsx fragment
const [ids, setIds] = useState<unknown[]>([]);

<AsTableRoot
  url="/api/db/tables/orders"
  rowValueFn={(row) => row.id}
  selectedRows={ids}
  onSelectedRowsChange={setIds}
>
  <AsTable select="multi" />
</AsTableRoot>;
```

:::

`selectionPersistence` says what a new query does to the selection:

| Value              | After a new query                              |
| ------------------ | ---------------------------------------------- |
| `"trim"` (default) | Rows that are loaded again stay selected       |
| `"clear"`          | Nothing is selected                            |
| `"persist"`        | Everything stays selected, also on other pages |

`selectedCount` of the state is the number to show, and `isPkSelected(key)`
says whether one is selected. To act on every row matching the filter, not only
the loaded ones, see [Select All Matching Rows](/tables/select-all-matching).

`rowDelete` of `<AsTable>` adds an action that deletes a row, with a question
before it, when the server lets the user delete. It is `true`, or an object
with its label, icon and question.

### Per-row selectability

`rowSelectable` decides, per row, whether it may be selected at
all. Return `false`, or a string — the string becomes the disabled
reason, surfaced on the control as `title` and inside its accessible
name. A row for which it
[throws](./customization.md#a-row-function-that-throws) is not selectable.

::: vue

```vue
<AsTable
  select="multi"
  :row-selectable="(row) => (row.archived ? 'Archived rows cannot be picked' : true)"
/>
```

:::

::: react

```tsx fragment
<AsTable
  select="multi"
  rowSelectable={(row) => (row.archived ? "Archived rows cannot be picked" : true)}
/>
```

:::

It holds for every way to select: a click, Space and Enter, and the checkbox
in the header, in `<AsWindowTable>` as in `<AsTable>`. An
ineligible row renders `aria-disabled="true"` on its control and
`data-selectable="false"` on the `<tr>`, and it is excluded from the
select-all count — so the header checkbox reads fully checked once
every _eligible_ row is picked.

Select-all never un-picks: a row that is already selected but is now
ineligible keeps its selection, and it does not hold the header back
from reading fully checked.

The header's select-all control is a `role="checkbox"` too, with
`aria-label="Select all rows"` and Space / Enter activation.

### What the header checkbox acts on

The header checkbox acts on the **loaded** rows only —
the rows the table is showing — and never touches the rest of the
selection:

| Header state           | Reads as                               | Click                                                  |
| ---------------------- | -------------------------------------- | ------------------------------------------------------ |
| `none` (unchecked)     | no eligible loaded row is selected     | adds every eligible loaded row to the selection        |
| `some` (indeterminate) | some eligible loaded rows are selected | adds the rest                                          |
| `all` (checked)        | every eligible loaded row is selected  | removes the eligible loaded rows; picks elsewhere stay |

A pick on another page (with
`selectionPersistence` `"persist"`) survives both
directions, and does not move the header off `none`. To empty the
selection for real, call `clearSelection()`.

`<AsWindowTable>` renders the header checkbox only once **every** row
of the dataset is loaded; it then behaves as above over all rows. While
part of the dataset is unloaded there is no select-all control —
selecting whatever blocks happen to be cached would pick rows the user
never saw. Put a count and a clear button of your own there
([below](#custom-selection-controls)).

`selectAll(rows)` and `deselectAll(rows)` of the table do the same for
controls of yours: they add or remove the eligible rows and leave every other
one alone. `toggleAll(rows)` is the click on the header.

### Row click vs. checkbox

By default a click anywhere on a row toggles it. With
`selectOn` set to `"control"` only the row's checkbox toggles; a click just
makes the row the active one (and is still reported as a row click), which
suits rows the user clicks to inspect.

::: vue

```vue
<AsTable select="multi" select-on="control" @row-click="(row) => inspect(row)" />
```

:::

::: react

```tsx fragment
<AsTable select="multi" selectOn="control" onRowClick={(row) => inspect(row)} />
```

:::

By keyboard Space toggles the active row, in both modes, and on a
focused checkbox that row. Enter does what a click on the row is for: it
toggles the active row by default, and with `selectOn` `"control"` runs its
[main action](#row-level-default-action), as a double-click does (with no
main action it toggles). A click on the checkbox is then no click on the row,
and no part of a double click.

### Custom selection controls

::: vue

The selection column is addressed like a pseudo-column named
`__select` (as `__actions` is for row actions), on both `<AsTable>`
and `<AsWindowTable>`.

```vue
<AsTable select="multi" select-on="control">
  <template #header-__select="{ state, toggle, selectedCount }">
    <MyCheckbox
      v-if="state"
      :checked="state === 'all'"
      :indeterminate="state === 'some'"
      aria-label="Select all rows"
      @click.stop="toggle"
    />
    <span v-else-if="selectedCount">{{ selectedCount }}</span>
  </template>
  <template #cell-__select="{ selected, selectable, reason, toggle }">
    <MyCheckbox
      :checked="selected"
      :disabled="!selectable"
      :title="reason"
      aria-label="Select row"
      @click.stop="toggle"
    />
  </template>
</AsTable>
```

| Slot               | Props                                                                                                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `#header-__select` | `state` — `'none' \| 'some' \| 'all'`, or `undefined` when no select-all is available; `toggle()` — the header's action; `selectedCount` — size of the whole selection |
| `#cell-__select`   | `row`; `index` (absolute in `<AsWindowTable>`); `selected`; `selectable` + `reason` from `:row-selectable`; `toggle()` — toggles the row (gated) and makes it active   |

- Call `toggle` from a handler that stops propagation (`@click.stop`):
  in the default `select-on="row"` the click would otherwise also reach
  the row and toggle it back.
- The slot replaces the default control's accessibility too — give
  yours a checkbox role, `aria-checked` and a name.

:::

::: react

`renderSelectCell` and `renderSelectHeader` of `<AsTable>` and
`<AsWindowTable>` are in place of the checkboxes:

```tsx fragment
<AsTable
  select="multi"
  selectOn="control"
  renderSelectHeader={({ state, toggle, selectedCount }) =>
    state ? (
      <MyCheckbox
        checked={state === "all"}
        indeterminate={state === "some"}
        aria-label="Select all rows"
        onChange={toggle}
      />
    ) : (
      selectedCount > 0 && <span>{selectedCount}</span>
    )
  }
  renderSelectCell={({ selected, selectable, reason, toggle }) => (
    <MyCheckbox
      checked={selected}
      disabled={!selectable}
      title={reason}
      aria-label="Select row"
      onChange={toggle}
    />
  )}
/>
```

| Prop                 | Gets                                                                                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `renderSelectHeader` | `state` — `"none"`, `"some"` or `"all"`, `undefined` when there is nothing to select all of; `toggle()`; `selectedCount`; `mode`, `canSelectAllMatching`, `selectAllMatching()` for [all matching rows](/tables/select-all-matching) |
| `renderSelectCell`   | `row`; `index` (in `<AsWindowTable>` the place in all rows); `selected`; `selectable` and `reason` of `rowSelectable`; `toggle()`                                                                                                    |

- With `selectOn` `"row"`, the default, a click on your control is a click on
  the row too, which would toggle it back: stop its propagation.
- Your control is in place of ours for a screen reader too: give it a name,
  and a checkbox role if it is no `<input>`.

:::

### Announcing a running action

While an action runs, its button in `<AsTableActions>` has
`aria-busy="true"`, and its accessible name says that it is running. A
screen reader also hears when it starts and when it has finished or failed,
with buttons of your own inside `<AsTableActions>` too. The words are the
texts `UI_ACTION_RUNNING`, `UI_ACTION_FINISHED` and `UI_ACTION_FAILED`
([Language & Translations](/guide/i18n)).

## Custom action triggers

A button of your own — in a cell, a toolbar, a menu — runs an action with
`trigger`, as ours do.

::: vue

```ts
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();

// A row's action: its identifier is built from the row.
await state.actions.trigger(action, { row, event });
// A toolbar's: no opts — the current selection (picked rows, or every row
// matching a select-all-matching selection).
await state.actions.trigger(action);
```

:::

::: react

In a toolbar, `useAsActionsToolbar()` has the actions for what is selected now,
and in a cell `useAsRowActions({ row })` those of the row:

```tsx
import { useAsActionsToolbar } from "@atscript/react-table";

export function Actions() {
  const { resolved, trigger, isRunning } = useAsActionsToolbar();
  const { defaultAction, otherActions } = resolved;
  const actions = defaultAction ? [defaultAction, ...otherActions] : otherActions;
  return actions.map((action) => (
    <button
      key={action.name}
      disabled={!!action.disabledReason || isRunning(action)}
      title={action.disabledReason}
      onClick={(event) => void trigger(action, event)}
    >
      {action.label}
    </button>
  ));
}
```

Everywhere else there is `trigger` of the table:

```ts fragment
// A row's action: its identifier is built from the row.
await table.actions.trigger(action, { row, event });
// Without options: the current selection.
await table.actions.trigger(action);
```

:::

1. A disabled action (`disabledReason`) does nothing.
2. A query `target` — a select-all-matching selection: the matching rows
   are counted, and the count is confirmed — see
   [Select All Matching Rows](/tables/select-all-matching). An action
   without a query target is refused it; a table action ignores it and
   runs on the table.
3. An action with an `inputForm` opens its input form; the form is its
   confirmation.
4. Any other asks its `promptText`, if it has one — `$1` is the first row (its
   key, with the label the table's rows declare —
   [`@ui.dict.label`](/forms/references#a-code-with-its-text-ui-dict-label)),
   `$N` the row count.
5. It then runs (`invoke`) and `trigger` resolves with the
   `ActionResult` — `undefined` when cancelled or refused. An input form
   stays open until the run succeeds.

While an action runs on a target, another `trigger` of it on the same
target does nothing, so a double click runs it once.

What it acts on: `ids` (identifiers, built from
`tableDef.identifierFields`), else the `row`'s, else — for a row or rows
action called with none of `row` / `ids` / `target` — the current
selection: a query selection's `target`, or the selected rows' `ids` (and
the `row` when exactly one is selected). A client-only `extra` action's
`onInvoke(row, pk)` gets the `row`.

::: vue

A toolbar of your own that chooses which actions to offer gates the bulk
ones with `applyRowsGate(buckets, state.selectedRowObjects.value)` (and
`queryTargetGate(count)` under a query selection), as `<AsTableActions>`
does.

:::

`actions.href(action, { row })` (or `{ ids }`) is the action's
link: a [navigate action](#navigate-actions)'s `value` with `$1` filled,
or a client-only action's `href(row)`, mapped through `resolveHref`;
`undefined` for any other action, one with an input form, a disabled
one, and an address that is a script. Render an anchor when there is a link and no `promptText`; a
prompted navigate action stays a button, and its cmd/ctrl- or
middle-click runs `trigger(action, { row, newTab: true })` — confirm,
then the link in a new tab (never on a query `target`: a link carries no
query).

**DON'T** call `actions.invoke` from a button: it asks nothing —
no confirm, no input form — and does not refuse a disabled action.

## Programmatic invocation

`actions.invoke(action, pk?, opts?)` runs any action as is —
no question, no input form, no disabled check:

::: vue

```ts
import { useTableActions } from "@atscript/vue-table";

const actions = useTableActions();

// One row; for more, a list of such objects.
const result = await actions.invoke(action, { id: "order-123" });

if (result.ok) {
  // result.kind: 'backend' | 'navigate' | 'custom' | 'remove'
} else {
  // result.kind === 'error', result.error: ClientError | Error
}
```

:::

::: react

```ts
import type { AsTableHandle, TTableActionInfo } from "@atscript/react-table";

async function run(table: AsTableHandle, action: TTableActionInfo) {
  // One row; for more, a list of such objects.
  const result = await table.actions.invoke(action, { id: "order-123" });
  if (result.ok) {
    // result.kind: 'backend' | 'navigate' | 'custom' | 'remove'
  } else {
    // result.kind === 'error', result.error: ClientError | Error
  }
}
```

:::

`pk` is always an identifier **object** (or array of objects),
never a bare scalar: also a table with one key takes `{ id: "..." }`.

`opts.input` is the input of an action with a form, `opts.row` is the record for the
`href` or `onInvoke` of an [`extra` action](#selecting-and-extending-row-actions), `opts.suppressRefresh`
keeps the table from asking for its rows afterwards, and `opts.event` is handed
on to your [listener](#the-action-emit). It never throws: what went wrong is in
the result.

## When an action has run {#the-action-emit}

`<AsTableRoot>` tells you of the result of every action: with the `@action`
event in Vue, `onAction` in React. This is also where the **custom** ones run,
those with the `processor` `'custom'`, for which the server is not asked:

::: vue

```vue
<script setup lang="ts">
import { AsTable, AsTableRoot } from "@atscript/vue-table";
import type { ActionResult, TVueTableActionInfo } from "@atscript/vue-table";
import { printLabels } from "./labels";
import { toast } from "./toast";

function onAction(action: TVueTableActionInfo, ids: unknown[], result: ActionResult) {
  if (!result.ok) {
    toast(`${action.label} failed: ${result.error.message}`);
  } else if (action.processor === "custom" && action.name === "print-labels") {
    printLabels(ids);
  } else if (result.kind === "remove") {
    toast("Deleted.");
  }
}
</script>

<template>
  <AsTableRoot url="/api/db/tables/orders" @action="onAction">
    <AsTable row-actions-column="last" />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsTable, AsTableRoot } from "@atscript/react-table";
import type { ActionResult, TTableActionInfo } from "@atscript/react-table";
import { printLabels } from "./labels";
import { toast } from "./toast";

function onAction(action: TTableActionInfo, ids: unknown[], result: ActionResult) {
  if (!result.ok) {
    toast(`${action.label} failed: ${result.error.message}`);
  } else if (action.processor === "custom" && action.name === "print-labels") {
    printLabels(ids);
  } else if (result.kind === "remove") {
    toast("Deleted.");
  }
}

export const Orders = () => (
  <AsTableRoot url="/api/db/tables/orders" onAction={onAction}>
    <AsTable rowActionsColumn="last" />
  </AsTableRoot>
);
```

:::

For a **CSV export** there is [`useTableExport()`](/tables/export): it uses
the table's own query, column order and texts, and reads every matching row.
A custom action is for an export that must run on the server (a signed URL, a
heavy report).

::: warning A link opened in a new tab is not reported
When the user opens a [navigate action](#navigate-actions) or a link of your own in a new tab
(middle-click, cmd/ctrl+click), the browser does it, and you are not told.
Only a plain click on one is reported, with `kind: 'navigate'`.
:::

## Navigate actions

An action declared with `processor: 'navigate'` (see the
[db.atscript.dev annotations reference](https://db.atscript.dev)) sends
the user to a URL instead of mutating a row. The table renders these as
real `<a href>` anchors — so all native link affordances work:
middle-click and cmd/ctrl+click open a new tab, right-click offers "copy
link address" / "open in new tab", and the URL previews in the status
bar on hover. Menu items in the `…` dropdown render as links too.

Declare one server-side with `processor: 'navigate'` and a `value`
template — `$1` is the row identifier placeholder (see the
[db.atscript.dev annotations reference](https://db.atscript.dev)):

```typescript
@DbRowActions({
  view: { label: "View", processor: "navigate", value: "/customers/$1" },
})
class CustomersController extends AsDbController<typeof Customer> {}
```

### When it renders as a link

An action becomes an anchor when **all** hold:

- `processor === 'navigate'`;
- it has no confirm prompt (`promptText`);
- it has no `@InputForm`;
- a href is computable.

The href is computed at render time from the action's `value`. For a
row-level action, `$1` is replaced with the row's URL-encoded
`preferredId` — the same interpolation the client performs on invoke.
A row with no identifiable primary key (empty `preferredId`) yields no
href and the action falls back to a `<button>`. Confirmable navigate
actions and `@InputForm` navigate actions also stay buttons.

[`navigateHrefFor`](/api/ui#navigate-action-hrefs) of `@atscript/ui` makes
such an address without a table.

### Click semantics

| Gesture                                      | What happens                                                                                          |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Plain left click                             | The `navigate` hook of the client goes there, and you are told of the action with `kind: 'navigate'`. |
| Middle click / cmd(ctrl)+click / right click | What the browser does with any link (new tab, copy link, …). You are not told.                        |

A plain click, Enter in a menu and a double click on the row go to an address by
the same rule. A path of your app goes to the `navigate` hook of the client. When there is
none, the browser loads the address in the link, the one of
[`resolveHref`](#wiring-vue-router-both-halves). It does so with any other address
(`https://…`, `mailto:…`), never the hook: a router has no such page. A `javascript:` address is
never a link, neither yours nor the server's, so data in an `href` cannot run a script. A
navigate action of the server with one is a plain button, and a click on it gives an error. The
links of your own [`extra` actions](#selecting-and-extending-row-actions) follow this rule, too.

Confirmable navigate actions (those with a confirm prompt) stay
`<button>`s, because a confirm dialog can't guard a native anchor
navigation. On them a middle-click / cmd+click runs the **same
confirmation**, then on accept opens the target in a new tab via
`window.open(href, "_blank", "noopener,noreferrer")` — still without telling
you. A plain left click confirms, then goes there.

### Connecting your router {#wiring-vue-router-both-halves}

It has two halves, and an app with a router needs **both**:

- **`navigate`** of the client goes to another page after a plain click. Without
  it the browser loads the whole page anew, and your app starts again.
- **`resolveHref`** of the table makes the address in the link, for an app that
  does not live at the root of its domain (a router with a base path). The
  link of `/customers/1` must be `/crm/customers/1` there. The
  `navigate` hook gets the path without it, since the router adds the base itself.

::: vue

```ts
// main.ts, once the router exists
import { Client } from "@atscript/db-client";
import { setDefaultClientFactory } from "@atscript/vue-table";
import { router } from "./router";

setDefaultClientFactory(
  (url, options) => new Client(url, { ...options, navigate: (to) => router.push(to) }),
);
```

```vue
<script setup lang="ts">
import { useRouter } from "vue-router";
import { AsTable, AsTableRoot } from "@atscript/vue-table";

const router = useRouter();
const resolveHref = (url: string) => router.resolve(url).href;
</script>

<template>
  <AsTableRoot url="/api/db/tables/customers" :resolve-href="resolveHref">
    <AsTable row-actions-column="last" />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// main.tsx, once the router exists
import { Client } from "@atscript/db-client";
import { setDefaultClientFactory } from "@atscript/react-table";
import { router } from "./router";

setDefaultClientFactory(
  (url, options) => new Client(url, { ...options, navigate: (to) => void router.navigate(to) }),
);
```

```tsx
import { AsTable, AsTableRoot } from "@atscript/react-table";
import { createPath, useHref } from "react-router";

export function CustomersPage() {
  const base = useHref("/");
  return (
    <AsTableRoot
      url="/api/db/tables/customers"
      resolveHref={(url) => createPath({ pathname: base + url.replace(/^\//, "") })}
    >
      <AsTable rowActionsColumn="last" />
    </AsTableRoot>
  );
}
```

`router` is the one of `createBrowserRouter`. A `clientFactory` prop on one
table is read once, when the table is made.

:::

With both in place a plain click stays in your app, cmd/middle-click opens a
new tab at the right address, and "copy link address" gives one that works.

Navigate actions are gated by per-row `$actions` exactly like any other
action (see [Per-row action availability](#per-row-action-availability)),
and the result of a plain click is `{ ok: true, kind: 'navigate' }`.

## Selecting and extending row actions

The row-actions cell shows every row / rows action the server declared
for the table. One screen often wants fewer of them, different wording,
or an action the server has no idea about. That is the `rowActions`
prop on `<AsTableRoot>`.

::: vue

```vue
<AsTableRoot
  url="/api/db/tables/orders"
  :row-actions="{
    include: ['approve', 'cancel'],
    overrides: { cancel: { label: 'Void', intent: 'negative' } },
    extra: [
      { name: 'audit', label: 'Audit trail', icon: 'i-as-list', onInvoke: (row) => openAudit(row) },
      { name: 'print', label: 'Print', href: (row) => `/print/orders/${row.id}` },
    ],
  }"
>
  <AsTable row-actions-column="last" />
</AsTableRoot>
```

:::

::: react

```tsx fragment
<AsTableRoot
  url="/api/db/tables/orders"
  rowActions={{
    include: ["approve", "cancel"],
    overrides: { cancel: { label: "Void", intent: "negative" } },
    extra: [
      { name: "audit", label: "Audit trail", icon: "i-as-list", onInvoke: (row) => openAudit(row) },
      { name: "print", label: "Print", href: (row) => `/print/orders/${row.id}` },
    ],
  }}
>
  <AsTable rowActionsColumn="last" />
</AsTableRoot>
```

:::

| Field       | Effect                                                                       |
| ----------- | ---------------------------------------------------------------------------- |
| `include`   | Allowlist of **server** action names. Omit for "all of them".                |
| `exclude`   | Denylist, applied after `include`. Also removes an `extra` of the same name. |
| `overrides` | Per-name `label` / `icon` / `intent` / `promptText` patch.                   |
| `extra`     | App-owned actions, appended after the server ones.                           |

**The server stays authoritative.** The per-row `$actions` gate runs
_first_; `include` can only narrow what a row was already allowed, and
`overrides` change appearance only. Naming a gated action in `include`
does not bring it back.

`extra` actions are the app's own, so `include` does not apply to them —
being listed in `extra` _is_ the opt-in. `include: []` therefore hides
every server action while keeping the extras, which is how a screen
replaces the row actions wholesale. Each takes either:

- **`href(row)`** — a link like that of a [navigate action](#navigate-actions):
  a real `<a>` through `resolveHref`, and a [plain click](#click-semantics) goes there,
  with `kind: 'navigate'`. Give a path without the base path of your app. An empty one, or a
  `javascript:` address, means no link for this row: the action is not offered there; or
- **`onInvoke(row, pk)`** — called and awaited; you are told of the result
  as of any action, with `kind: 'custom'` (or `'error'` when it rejects).

With both, a plain click runs `onInvoke`, and the `href` is for the browser: a new
tab, "copy link address".

Add `promptText` for a confirmation, and `enabled(row)` to hide the
action on rows it doesn't apply to (`false`) or show it disabled with a
reason (a string — see [Disabled with a reason](#disabled-with-a-reason)).
An `enabled` that throws hides the action on that row
(see [A function that throws](./customization.md#a-row-function-that-throws)).

It holds everywhere the actions of a row show: in its cell, in the toolbar and
for the [main action](#row-level-default-action). Pass `actions` to
`<AsRowActions>` to render exactly those instead.

With the type of the rows, its functions need no casts. The type is taken as you say
it; which fields a row has depends on what the table asks for:

::: vue

```ts
import type { LocalRowAction } from "@atscript/vue-table";

interface Order {
  id: number;
  customer: string;
}

export const extra: LocalRowAction<Order>[] = [
  { name: "print", label: "Print", href: (row) => `/print/orders/${row.id}` },
  { name: "greet", label: "Greet", onInvoke: (row) => alert(row.customer.toUpperCase()) },
];
```

:::

::: react

```ts
import type { LocalRowAction } from "@atscript/react-table";

interface Order {
  id: number;
  customer: string;
}

export const extra: LocalRowAction<Order>[] = [
  { name: "print", label: "Print", href: (row) => `/print/orders/${row.id}` },
  { name: "greet", label: "Greet", onInvoke: (row) => alert(row.customer.toUpperCase()) },
];
```

The same type is that of the row in `onMainAction`: `useTable<Order>({ … })`, or
`<AsTableRoot<Order> …>`.

:::

### DOs and DON'Ts

- **DO** use `include` / `exclude` for per-screen presentation; keep
  authorization on the server.
- **DO** give every `extra` action a name that can't collide with a
  server action.
- **DON'T** expect `overrides` to unlock anything — it is cosmetic.
- **DON'T** put a mutation behind `onInvoke` that the server should own;
  `extra` is for client-side affordances (drawers, print views, audit
  panels).

## Row-level default action

A row action can be the default one. A **double click** on a row and **Enter**
run it, when the table has `select` `"none"` or selects with
[`selectOn` `"control"`](#row-click-vs-checkbox). A single click never does.

To do something else, such as opening a page, listen for the main action
yourself:

::: vue

```vue
<AsTableRoot url="/api/db/tables/orders" @main-action="(row) => open(row)">
  <AsTable />
</AsTableRoot>
```

:::

::: react

```tsx fragment
<AsTableRoot url="/api/db/tables/orders" onMainAction={(row) => open(row)}>
  <AsTable />
</AsTableRoot>
```

:::

It gets the row, its index and the event. With a listener the default action
does not run.

Without one, the default action is the one the row's cell shows: the row's
[availability](#per-row-action-availability) first, then
[`rowActions`](#selecting-and-extending-row-actions). So **Enter** and a double
click do nothing on a row whose default action the server has hidden or
disabled, or that `rowActions` leaves out; `overrides` apply (an overridden
`promptText` asks first).

When `select` changes from `"multi"` to `"none"`, the selection is cleared.

## Per-row action availability

With `rowActionsColumn` the table asks the server which actions each row
allows: `$actions`, the names of those the server evaluated as **enabled** for
that row. It does so when the column has anything to show: an action of a row,
one of several rows (they are in every row's menu too), or an app-owned
[`extra` action](#selecting-and-extending-row-actions).

What is offered follows that list:

- **Per-row dropdown** and the **single-selection toolbar** hide any
  action whose name is absent from that row's `$actions` — unless the
  server gave a reason (see [Disabled with a reason](#disabled-with-a-reason)).
- **Bulk selection** (≥2 rows) enables a bulk action when **at least
  one** selected row allows it — the union of the selected rows'
  `$actions`. An action enabled for only part of the selection stays
  available; the server re-checks every row at invoke time: with
  `onDisabledRows: 'skip'` it runs on the rows that qualify, with the
  default `'reject'` it answers 409 with the per-row reasons (an error
  result, see below).
- The toolbar goes by the **loaded** rows of the selection. A selected row that is no longer loaded (another
  page, scrolled out of the window cache) has no verdict on the client:
  it never enables an action by itself, and a selection with no loaded
  row at all is not gated — the server's invoke-time check decides.

Every server-declared action is gated this way **regardless of its
processor** (`backend`, `navigate`, `custom`). The one exemption is the
delete action of `rowDelete`: its name never
appears in `$actions`, so it shows when the server lets the user delete
(`canRemove`) instead — the server still authorises the delete at
call time. Tables that don't opt into the actions column (no `$actions`
in the payload) skip gating entirely and render every declared action.

### Disabled with a reason

When a server `disabled` predicate returns a **string** instead of
`true`, the row carries it in `$disabledReasons` (see the server's
[disabled reasons](https://db.atscript.dev/http/actions#disabled-reasons)).
The table then **shows** the action disabled instead of hiding it.

```ts
@DbAction<Order, ["status"]>("ship", {
  label: "Ship",
  requiredFields: ["status"],
  disabled: perRow((o) => (o.status === "shipped" ? "Order already shipped" : false)),
})
```

| Row verdict                 | In the table                    |
| --------------------------- | ------------------------------- |
| name in `$actions`          | enabled                         |
| name in `$disabledReasons`  | shown disabled, with the reason |
| in neither (`true` verdict) | hidden                          |

How a disabled action looks and behaves:

- **Rendered, focusable, inert.** Buttons and menu items carry
  `aria-disabled="true"` and dimmed styling but stay reachable by Tab /
  arrow keys, and their accessible name appends the reason
  (`"Ship, Order already shipped"`; buttons also use it as `title`).
  Menu items show the reason on its own line under the label. Click,
  Enter, middle-click and cmd-click do nothing, and a disabled
  `navigate` action is never a link.
- **Bulk:** an action no selected row allows is shown disabled when any
  row gave a reason, listing the distinct reasons, up to three
  (`"Locked; Already archived; +2 more"`). Enabled for any row wins.
- `overrides` of `rowActions` relabel a disabled action and keep its
  reason; `include` / `exclude` still hide it. A client-only
  [`extra` action](#selecting-and-extending-row-actions) is disabled the
  same way when `enabled(row)` returns a non-empty string.
- **In a button of your own** test `disabledReason`, the verdict for this row or
  selection: an action that has one must look disabled, and `trigger` ignores it.
  `disabled` is not the verdict but the text of the server's rule: every action
  with a rule has it, on every row. The parts of `<AsTableActions>`
  you can replace (the `button` and `menu-item` slots in Vue, `renderButton`
  and `renderMenuItem` in React) are only what is in the element, which keeps
  the disabled state.

The server stays authoritative: a request that gets past the UI anyway
is rejected with a 409 `ActionDisabledError` whose `message` is the
reason, so `result.error.message` can be shown as it is. The db-client error also exposes `.reason` / `.reasons`.

**DO** return reasons the user can act on ("Only processing orders can
be shipped"). **DON'T** put data the caller may not see into a reason —
it reaches the browser verbatim. **DON'T** return a reason for actions
that make no sense on a row; `true` keeps them hidden.

## Row actions on a view

A view controller that declares `@DbActionsFrom(() => SourceController)`
(moost-db, see [view-delegated actions](https://db.atscript.dev/http/view-actions))
lists its source table's row actions in its own `/meta` and `$actions`.
The table needs nothing extra: the row menu, the toolbar, disabled
reasons, input forms and confirmations work as for the table's own
actions.

What it means for your screen:

- Each delegated entry carries `owner` (the source's base path) and,
  usually, `idMap` — the source's identifier field → the view column that
  holds it (`{ id: "taskId" }`). The table keeps those columns on every
  identifier it builds (`tableDef.identifierFields` = `preferredId` + the
  `idMap` paths) and the client maps them to the source's id before
  POSTing to the source's route (`value`). Input forms load from the
  source (`formUrl`).
- The view usually has no `preferredId`; identifiers are then built from
  the `idMap` columns alone. The server adds those columns to `$select`
  even when they are not visible, so hiding the column is fine.
- A selection key whose row is not loaded (a scalar `rowValueFn` after
  paging away) cannot be mapped; the action settles as an error result
  naming the missing column. Keep the default `rowValueFn` (the row
  object) on view tables, or a key that is one of the `idMap` columns.
- Delegated actions that accept a query target run on
  [all matching rows](/tables/select-all-matching) like own ones — the
  request goes to the view (`queryTarget.url`), which resolves the view
  rows and runs the source action on them.

## Next steps

- [Customization](/tables/customization) — replace dialogs and the row
  actions.
- [Server-Side Presets](/tables/server-presets) — wire up the
  Moost backend.
