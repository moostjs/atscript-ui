# Change tracking, conflicts, patches

With `trackChanges` (Vue `track-changes`) the form compares its data with what was loaded. A whole edit page: [canonical-example.md](canonical-example.md).

## What you get

| Name                              | Is                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `isDirty`                         | something has changed. A value typed back is no change                                                              |
| `changes`                         | `{ path, before, after }` of each changed field; a list is one change                                               |
| `isDirtyPath("shipTo")`           | the field, or something in the object, has changed. In a row, `"lines.0.pieces"`, always `false`: ask for `"lines"` |
| `getPatch()`                      | the changes for `client.update({ id, ...patch })`, `{}` without any                                                 |
| `revert()`                        | back to the loaded data, messages gone. `reset()` empties the form instead                                          |
| `rebase(copy)`, `rebaseOnto(row)` | see [below](#after-a-save)                                                                                          |

- **Vue:** in the slots of the form, through its `ref`, and inside the form with `useAsFormPatch()`. That one throws without `track-changes`; the others then say that nothing has changed.
- **React:** functions of the handle in events; while rendering `useAsFormState((s) => s.isDirty)` inside the form, `useAsFormState((s) => s.isDirty, form)` outside. Never `form.isDirtyPath()` in the markup: it does not follow.
- A Save button that never comes on: `trackChanges` is missing.

Buttons in the form that follow it. Vue:

```vue
<AsForm :def="def" :form-data="formData" :types="types" track-changes hide-submit @submit="save">
  <template #form.footer="{ isDirty, changes, revert }">
    <button :disabled="!isDirty">Save {{ changes.length }} changes</button>
    <button type="button" :disabled="!isDirty" @click="revert()">Discard</button>
  </template>
</AsForm>
```

React, `<AsForm form={form} types={types} renderSubmit={() => <Buttons />} />`:

```tsx
import { useAsFormContext, useAsFormState } from "@atscript/react-form";

export function Buttons() {
  const { revert } = useAsFormContext();
  const changed = useAsFormState((state) => state.changes.length);
  return (
    <>
      <button disabled={!changed}>Save {changed} changes</button>
      <button type="button" disabled={!changed} onClick={() => void revert()}>
        Discard
      </button>
    </>
  );
}
```

**Data that comes later** counts as loaded while the user has changed nothing. On a form with changes it replaces them and the comparison stays with the old row: use `rebaseOnto()` for a newer version of the same record, another `key` for another record.

A field that the form computes shows as changed when the stored value is another one.

## After a save

| Step                                                | Vue                                                 | React                               |
| --------------------------------------------------- | --------------------------------------------------- | ----------------------------------- |
| 1. copy, before the request                         | `const sent = deepClone(formData)` (`@atscript/ui`) | `const sent = form.getState().data` |
| 2. the copy is stored now                           | `form.value.rebase(sent)`                           | `form.rebase(sent)`                 |
| 3. the row read again: version, times, trimmed text | `form.value.rebaseOnto({ value: fresh })`           | `form.rebaseOnto(fresh)`            |

- Never the data of the submit callback as the copy: it is normalized and lacks fields of the server.
- **`rebase()` without the copy** takes everything in the form as stored, also what was typed meanwhile. Only when nothing could be typed (`loading`). Never `.then(form.rebase)`.
- Without step 2, step 3 overwrites a value that was typed back. Without a version, fields set by the server and rows of a related table, step 3 can be left out.
- A failed save calls neither: the changes stay.

`rebaseOnto(row, { conflict })` puts the user's changes onto a newer row:

| Field                        | Holds then                                                                                     |
| ---------------------------- | ---------------------------------------------------------------------------------------------- |
| not changed by the user      | the new value                                                                                  |
| changed by the user only     | the user's value                                                                               |
| changed by both, differently | the user's; with `conflict: "theirs"` the new one. In `conflicts` in both cases: show the list |

A list is one field here: one of the two wins as a whole. Rows of a related table are merged one by one. In Vue a bare row in place of `{ value: row }` changes nothing.

## Keep unfinished work

There is no draft feature: where unfinished work is kept is the app's decision (browser, or a table of the app with owner, key and JSON). Do not look for one, and **do not build your own diff**. Store two things as JSON while `isDirty`: `base`, the record as it was loaded, and `data`, the data of the form. Later, with `row` read today, **in this order**:

| Step                       | Vue                                                           | React, `useLayoutEffect` once for 2 and 3                        |
| -------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------- |
| 1. data back into the form | `formData.value = kept.data`                                  | `useAsFormDef(Order, { data: kept?.data ?? row, mode: "edit" })` |
| 2. what it was made from   | `form.value.rebase({ value: kept.base })`                     | `form.rebase(kept.base)`                                         |
| 3. merge with today's row  | `const { conflicts } = form.value.rebaseOnto({ value: row })` | `const { conflicts } = form.rebaseOnto(row)`                     |

- **Without step 2 the data counts as loaded**: `isDirty` is `false`, the patch `{}`, and the work is lost without a word.
- **The form does not give out its base.** Keep a copy of your own (Vue: `deepClone(row)`, as the form changes its data in place), and renew it: after `rebase(sent)` it is `sent`, after `rebaseOnto(fresh)` it is `fresh`.
- Store about a second after the last change, and at unmount. `isDirty` is `false` → delete what is kept: this covers save, undo and `revert()`.
- **Take typed secrets out before storing** (`@db.writeOnly`), and put the user's id into the key. On a server the owner comes from the session, never from the request.
- Store `data`, not `getPatch()`: no form reads a patch back.
- A new record: the base is the start data of the form, and step 3 falls away.
- A question before leaving: `onBeforeRouteLeave(() => !form.value?.isDirty || confirm("…"))` of vue-router, `useBlocker(() => form.getState().isDirty)` of react-router; for a closed tab `beforeunload` with `event.preventDefault()`.

Complete pages for both: https://ui.atscript.dev/forms/keep-unfinished.

## The version

`@db.column.version` in the type → the patch has `$cas: { version: 3 }`; when the row has another one, the server saves nothing and the client throws `VersionMismatchError`. **No check** when the row was loaded without its version, or with `getPatch({ cas: false })`. Without a version `update()` of a deleted row returns `matchedCount: 0` and no error; with one it is a `ClientError` with status `404`.

## What the patch holds

| The user                                                             | The patch                                                                                                  |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| changes a number from 5 to 6                                         | `{ discount: 6 }`, never "add one": for a stock send `$inc` yourself                                       |
| empties a field                                                      | `null`, `""` or `false`: [optional-fields.md](optional-fields.md#what-an-emptied-input-holds)              |
| changes the city in `shipTo`                                         | the whole object; with `@db.patch.strategy 'merge'` at the object only `{ shipTo: { city } }`              |
| removes an optional object or list                                   | `null`                                                                                                     |
| changes a list without a key                                         | `{ $replace: [all rows] }`                                                                                 |
| changes, adds at the end, removes in a list with `@expect.array.key` | `$update` (the whole row; with `merge` at the list only what changed), `$insert`, `$remove`                |
| sorts such a list, inserts in the middle, changes a key              | `{ $replace: [all rows] }`                                                                                 |
| changes a tuple, a union, a `@db.json` or `@db.encrypted` field      | the whole value                                                                                            |
| edits rows of a related table                                        | the touched rows only, by `@meta.id`: [structural-fields.md](structural-fields.md#rows-of-a-related-table) |

- `merge` has no effect in rows of a list, variants of a union, tuples and JSON.
- `null`, `undefined` and missing are the same; so is `""` in a field that was not stored. `decimal` and `long` are compared by value: `"36"` = `"36.00"`.
- **A changed number goes out with its currency or unit when that is in another field** (`@db.amount.currency.ref`, `@db.amount.minor.ref`, `@db.unit.ref`): `{ price: "25.00", currency: "EUR" }`. Not when the number was emptied, the currency or unit is empty, or the server does not take it in an update (`@db.writable.create`). `changes` does not list it. When several numbers share one currency or unit, give the table `@db.column.version`, else a save can put the currency back under the other amounts.
- Never in a patch: fields of the server, the version itself, actions, texts. The patch holds typed secrets: do not log it.
- **A form type with fields that refer to the table** (`labels: Product.labels`) has to repeat `@db.json`, `@db.encrypted` and `@db.patch.strategy 'merge'` there, else the save is refused (`ARRAY_OP_ON_JSON`) or an emptied field keeps its old value. The compiler warns.

## Marks at changed fields

With tracking on, a changed field and a section with a change have a bar at the left (`data-dirty` on their element). A list is marked as a whole.

```ts
// merge it after ours in uno.config.ts: skill atscript-ui-styles, shortcuts.md
import { defineShortcuts } from "@atscript/ui-styles";
import { replaceShortcut } from "vunor/theme";

export const changedStyles = defineShortcuts({
  "as-default-field": {
    // another color; "" in place of replaceShortcut(…) takes the bar away
    "[&:is([data-dirty])]:before:": replaceShortcut(
      'content-[""] absolute left-[-0.4em] top-0 bottom-0 w-[0.25em] rounded-full scope-warn bg-current-hl',
    ),
  },
  "as-collapsible-section": { "[&:is([data-dirty])]:before:": "" },
  // the word "Modified", else for screen readers only, as a badge
  "as-field-status": replaceShortcut("scope-primary text-current-hl text-callout font-600"),
});
```

- How to merge, and why a plain text is not enough: [shortcuts.md](../../atscript-ui-styles/references/shortcuts.md#overriding-a-built-in-shortcut), rules 1 and 2. The word is the text `UI_FORM_MODIFIED`.
- In a component of your own `isDirty` is a prop. Pass it on to `<AsCollapsible>`. When you replace what stands below the input (slot `status` / `renderStatus` of `<AsFieldShell>`), give an element of yours the id `statusId`.
