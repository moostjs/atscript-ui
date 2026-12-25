# form-change-tracking

Opt-in dirty tracking + `@atscript/db` patch building for `<AsForm>`: enable
`track-changes`, gate Save on `isDirty`, feed `getPatch()` to
`table.updateOne()`, `rebase(sent)` after a save, then re-read the row and
`rebaseOnto()` it. `rebaseOnto()` (3-way merge) folds
fresh server data into a form with unsaved edits. Revert-aware; `$cas` OCC
auto-lifts from `@db.column.version`.

## Contents

- [Quick start](#quick-start)
- [Per-field dirty](#per-field-dirty) — leaf `data-dirty`, dirty sections, the sr-only status node
- [Invariants](#invariants)
- [rebaseOnto — 3-way merge](#rebaseonto--3-way-merge)
- [Key imports](#key-imports)
- [References](#references)
- [See also](#see-also)

## Quick start

Turn it on with the boolean `track-changes` prop (composable form:
`useAsForm({ trackChanges: () => true })`). OFF by default = zero overhead. Gate
a Save button on `isDirty` in `#form.footer`, hand `getPatch()` to your table
client, and after the write `rebase(sent)` with a copy of the container made when
the save began: the form goes clean again without a remount, and what the user
typed meanwhile stays an edit (invariant 11).

```vue
<script setup lang="ts">
import { ref, watch } from "vue";
import { deepClone } from "@atscript/ui";
import {
  AsForm,
  createAsFormDef,
  createDefaultTypes,
  type AsFormExposed,
} from "@atscript/vue-form";
import { Product } from "../forms/Product.as";

const props = defineProps<{ id: string | number }>();
const types = createDefaultTypes();
// edit page → mode "edit": emptied optional fields hold "" / null (forms.md "Optional fields")
const { def, formData } = createAsFormDef(Product, undefined, { mode: "edit" });
// `AsForm` is generic: type the ref with `AsFormExposed`, not `InstanceType<typeof AsForm>`
const asForm = ref<AsFormExposed<typeof formData> | null>(null);

// Fetch-then-fill: assign whenever the request resolves. A CLEAN swap
// re-baselines the tracker onto the loaded row — no `v-if` gate.
watch(
  () => props.id,
  async () => {
    formData.value = await table.one(props.id);
  },
  { immediate: true },
);

const saving = ref(false);
async function onSave() {
  const form = asForm.value!;
  const patch = form.getPatch(); // @atscript/db patch — only changed fields
  if (Object.keys(patch).length === 0) return; // nothing to do
  const sent = deepClone(formData); // the container, as this request sends it
  saving.value = true;
  try {
    await table.updateOne({ id: props.id, ...patch });
    form.rebase(sent); // what was typed since `sent` stays an edit
    // versioned type / server-set fields: re-read and fold in
    const fresh = await table.one(props.id);
    if (fresh) form.rebaseOnto({ value: fresh });
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <AsForm
    ref="asForm"
    :def="def"
    :form-data="formData"
    :types="types"
    track-changes
    hide-submit
    @submit="onSave"
  >
    <template #form.footer="{ isDirty }">
      <button :disabled="!isDirty || saving">Save</button>
    </template>
  </AsForm>
</template>
```

`hide-submit` because an empty `<template #form.submit />` does NOT suppress the
default button (forms invariant 5) — the footer owns the save affordance. A
button without `type` submits (validation, then `@submit`, Enter in a field too);
`type="button"` + a click handler skips all of that. A button OUTSIDE of the
form: `<AsForm id="edit">` + `<button form="edit">`.

### Three surfaces, one handle

The same read-side tracking surface (`isDirty`, `changes`, `getPatch`,
`getChanges`, `isDirtyPath`) reaches you three ways — pick by where the Save
control lives:

| Surface                              | Reach it via                                          | When                                                     |
| ------------------------------------ | ----------------------------------------------------- | -------------------------------------------------------- |
| Slot props (every `<AsForm>` slot)   | `<template #form.footer="{ isDirty, getPatch }">`     | Save button lives in a form slot (footer/header/before). |
| Descendant composable                | `const { isDirty, getPatch } = useAsFormPatch()`      | Save button is nested UNDER `<AsForm>` (toolbar/dialog). |
| Parent template ref (`defineExpose`) | `asForm.value.getPatch()` / `.rebase()` / `.revert()` | A parent owns `<AsForm>` and drives it from outside.     |

`useAsFormPatch()` also exposes `rebase(sent?)`; `isDirty`/`changes` arrive as
`ComputedRef`s there (plain values in slot props / on the instance).

## Per-field dirty

**What/when:** ask whether ONE field changed since baseline — to mark changed
inputs (an accent/badge). Derived from the same change model; zero plumbing per
field. OFF (no `track-changes`) ⇒ always `false`, never throws.

Reach it three ways:

| Reach it via                           | Returns                                | When                                              |
| -------------------------------------- | -------------------------------------- | ------------------------------------------------- |
| `useAsField().isDirty` (`ComputedRef`) | this field's dirty (its `path()`)      | inside a custom field component (the common case) |
| handle `isDirtyPath(path)`             | dirty at any dot-path, live (reactive) | check a specific path anywhere under the form     |
| `isPathDirty(changes, path)`           | pure predicate over a change list      | framework-agnostic / React reuse / a tooling pass |

`isDirtyPath` rides the handle, so it reaches you via `useAsFormPatch()`,
`<AsForm>` slot props, AND the template ref (`defineExpose`) — same three
surfaces as `isDirty`/`getPatch`. No-op `() => false` when tracking is off.

### Matching rules — what lights up

| #   | Field kind                                  | Match  | Result                                                                                                                          |
| --- | ------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------- |
| 1   | scalar / leaf (incl. nested `address.city`) | EXACT  | dirty iff a change path === the field path.                                                                                     |
| 2   | object / section container (`address`)      | PREFIX | its leaves carry changes → dirty via `path + "."` prefix; REMOVED: one change at its own path, none per leaf.                   |
| 3   | whole-array field (`tags`)                  | EXACT  | the array diff emits ONE change at the array root → exact match.                                                                |
| 4   | array-ITEM leaf (`items.0.qty`)             | —      | **`false` — known limitation.** The whole-array diff exposes no per-item paths; the array/iterator CONTAINER lights up instead. |
| 5   | no `item` vs `items` false positive         | PREFIX | prefix is `path + "."`, so field `item` never matches a change at `items`. No false positives.                                  |
| 6   | empty root path `''`                        | ANY    | dirty iff there are ANY changes (the wrapped form root).                                                                        |
| 7   | tracking OFF                                | —      | `false` for every path; injected optionally, never throws.                                                                      |

### Default marker + override

`AsFieldShell` sets `data-dirty=""` (empty attr present when dirty, absent when
clean) on its `as-default-field` root. `@atscript/ui-styles` paints a subtle,
OVERRIDABLE `scope-primary` left accent bar via the `as-default-field`
shortcut's `[&:is([data-dirty])]:` variant (+ a `::before` bar). Override just
that variant key in a map merged AFTER `allShortcuts`
(`vunorShortcuts(mergeVunorShortcuts([allShortcuts, overrides]))`).
`""` at the key DROPS the built-in classes there and under
every nested key (`"[&:is([data-dirty])]:": ""` → tint + rail;
`"[&:is([data-dirty])]:before:": ""` → rail only); `replaceShortcut("…")` (from
`vunor/theme`) swaps them for yours — use it to recolor; a plain string is
APPENDED and wins only where it outranks them. Merge rules: `atscript-ui-styles`
skill, `references/shortcuts.md` rule 1.

```ts
import { defineShortcuts } from "@atscript/ui-styles";
import { replaceShortcut } from "vunor/theme";

defineShortcuts({
  "as-default-field": {
    "[&:is([data-dirty])]:before:": replaceShortcut(
      'content-[""] absolute left-[-0.4em] top-0 bottom-0 w-[0.25em] rounded-full scope-warn bg-current-hl',
    ), // amber rail; "" instead = no rail
  },
});
```

### Sections

`AsObject` / `AsArray` / `AsTuple` forward `isDirty` into `AsCollapsible`, which
paints `data-dirty=""` on the section root (`as-collapsible-section` /
`as-collapsible-island`) AND its heading (`as-collapsible-title*`) — and on
NOTHING else, so one changed leaf does not make every label in the subtree look
modified. Same left-rail recipe as the leaf; override
`"as-collapsible-section": { "[&:is([data-dirty])]:before:": "" }` to drop it.
A custom container renderer must pass `:is-dirty="props.isDirty"` itself.

### A11y status node

While dirty, `AsFieldShell` renders a visually hidden
`<span :id="statusId" class="as-field-status">Modified</span>` and `AsField`
appends `statusId` to the input's `aria-describedby` (space-separated, after
`errorId`/`descId`) on exactly the same condition — no dangling idref on a clean
field. The node lives in the new `status` slot, which owns the whole footer
error/hint/announcement area:

```vue
<template #status="{ isDirty, error, hint, statusId }">
  <div v-if="error || hint" class="as-error-slot">{{ error || hint }}</div>
  <span v-if="isDirty" :id="statusId" class="as-field-status">Modified</span>
</template>
```

Overriding it replaces the default markup wholesale — keep `statusId` on your
own node. The `header` slot also receives `isDirty` + `statusId`.

**Visible "Changed" badge** — no slot needed: the status node already renders in
the footer while dirty, only visually hidden (`as-field-status` = `as-sr-only`).
Replace its shortcut, optionally drop the rail, and word it through the
`UI_FORM_MODIFIED` text code (default "Modified") — the screen-reader text
follows, same node:

```ts
defineShortcuts({
  "as-field-status": replaceShortcut(
    "scope-primary bg-current-hl/10 text-current-hl text-callout font-600 rounded-base px-$xs",
  ),
  "as-default-field": { "[&:is([data-dirty])]:before:": "" },
});
provideAsLocale(getLocale, (id) => (id === "UI_FORM_MODIFIED" ? "Changed" : undefined));
```

Sections (`AsCollapsible`) have no status node — they keep their rail.

### Usage

```ts
// custom field component — per-field dirty for free
const { model, error, isDirty } = useAsField({ getValue, setValue, path: () => fullPath });
// bind isDirty to a class / badge in the template

// anywhere under the form (descendant / slot / template ref)
const { isDirtyPath } = useAsFormPatch();
isDirtyPath("address.city"); // boolean, reactive

// framework-agnostic predicate (React-reusable)
import { isPathDirty } from "@atscript/ui";
isPathDirty(changes, "address.city");
```

## Invariants

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Off by default = zero overhead.** No `track-changes` → no baseline snapshot, no deep watch, no provide. The slot-prop / `defineExpose` members still exist and are safe no-ops: `isDirty` is `false`, `changes` is empty, `getPatch()` returns `{}` — a generic parent calls them unconditionally without a feature check.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2   | **`useAsFormPatch()` THROWS when tracking is off** (or when called outside a form). Deliberate: a Save button that silently reports "not dirty" because `track-changes` was never set is worse than a loud dev-time failure. Slot props and `defineExpose` are the safe-no-op surfaces; the injector is the strict one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 3   | **`getPatch()` / `getChanges()` snapshot a frozen, proxy-free clone at call time.** Safe to call at submit time AND mid-edit — a later keystroke can't mutate a patch you already built, and no live Vue reactive proxy ever reaches the wire. (`buildFormDiff` itself returns LIVE references into `current`; the Vue layer clones `current` first to de-alias.)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 4   | **Revert-aware.** A value edited and then edited back to its baseline drops out of `changes` and the patch; `isDirty` flips back to `false`. `NaN` equals `NaN` for this purpose; `getPatch()` is `{}` when nothing (net) changed. A `decimal` / `long` compares BY VALUE, at any depth (nested object, array row, `decimal[]`): `"36.00"` (the decimal input pads to the column scale) over a stored `"36"` is no change; every other type compares as is — in a `string` field `"36"` ≠ `"36.00"`. Unset is one value: `null` ≡ `undefined` ≡ absent at any depth (also `deepEqual`, so the rebase too) — a field stored absent/`null`, typed into and emptied again, is reverted, and an `undefined` prop in an unkeyed array row does not re-send the array. `""` over a stored unset value is NO change either, at any depth, in both optional modes (the diff only — public `deepEqual` says `"" ≠ null`): an optional text emptied to `""` on a business edit form, a technical field switched on and left empty. Asymmetric: stored `""` → unset = a change, patched `null`. Emptying a stored value = a change to `""` / `null` (technical → `null`). Rules: [forms.md](forms.md#emptied-inputs).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 5   | **The patch is an `@atscript/db` patch — ready for `table.updateOne()`.** Flat, keyed by field name, holding only changed fields. Hand `{ id, ...patch }` straight to a table client's `updateOne` (or a moost-db REST `update`) — no manual field-picking.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 6   | **Nested objects REPLACE by default.** Edit one leaf of `address` and the whole `address` sub-object rides the patch (safe default). For changed-leaves-only partials, annotate the parent field `@db.patch.strategy 'merge'` on the `.as` type. `merge` does NOT propagate — a descendant object without its own `merge` again emits its full sub-object. A `merge` object the row does not hold yet goes out whole. A partial goes out ONLY where the server's merge strategy applies — atscript-db [Where Merge Applies](https://db.atscript.dev/api/update-patch#where-merge-applies), read from `mergeStrategyPaths` of `@atscript/db/validator`: inside an array/tuple element, a union member, a `@db.json`/`@db.encrypted` field and below a recursive type's first repeat the object rides WHOLE, `merge` or not. A `merge` object inside an object sent whole (a replaced parent, a `T \| null` field) still keeps what the patch leaves out, so a field cleared there goes out as `null`. Don't hand-trim objects there — the server answers 400 naming the missing required child.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 7   | **Keyed arrays diff fine-grained; fall back to `$replace`.** Items with `@expect.array.key` → `$update`, `$insert` (new, whole), `$remove` (key only). The db updates in place and appends inserts, so the diff sends `$replace` whenever the operators would not give the form's order — a reorder, a new row before existing ones, an edited key on a row that isn't last — on ambiguous identity (duplicate keys, a row missing ALL its key values, either side), and when a row an operator would name (updated / removed / inserted) lacks ANY key value (`undefined`/`null`; composite key: one missing is enough). An untouched stored row with an incomplete key does NOT force `$replace` for other rows' edits; a UI-added row holds `""` keys (present) → `$insert`. A row appended at the end stays `$insert`. A `$update` item follows the ARRAY field's `@db.patch.strategy`: default (replace — the db replaces the matched item) → the WHOLE current item, every field, a value the form holds as `undefined` (optional toggle off, an optional input emptied on a create form or in the technical mode) left out, a `null` or `""` (an input emptied on a required field, or on an optional one in a business edit form) sent as is; `@db.patch.strategy 'merge'` on the array field → key + changed top-level fields only (a changed nested object whole, even a `merge` one; cleared → `null`). Don't trim `$update` items to changed fields yourself — under replace that is a 400 `PATCH_FIELD_REQUIRED` or loses the item's unchanged optional fields. Unkeyed / primitive arrays always `$replace` (a `@expect.array.uniqueItems` primitive array may use by-value `$insert`/`$remove`). An optional array the user REMOVED → `null`; emptied to `[]` → the operators. **Rows of a related table** (`@db.rel.from` / `.via`, opted in with `@ui.form.*`) go by the related table's primary key (`@meta.id`), not by `@expect.array.key`: `$insert` for rows without a known key, `$update` = key + changed fields (cleared → `null`), `$remove` = key; another order is no change. A list absent or `null` in the baseline was not loaded (the server answers `[]` for none) → only `$insert`, stored rows stay. `$replace` only for a related table WITHOUT a primary key, when loaded rows were changed or removed. After a save that added rows, read the record again and `rebaseOnto` it: a changed or removed row whose key the form does not know is refused by the server. A `@db.rel.to` object → the key of the loaded row + its changed fields; typed in while none was loaded → refused. |
| 8   | **Absolute values only — never `$inc`/`$dec`/`$mul`.** A value diff sees `5 → 6`, not the intent "add one". The patch emits the absolute result. Set atomic field ops on the patch yourself if you need them.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 9   | **`$cas` OCC lifts automatically** when ALL hold: the type has a `@db.column.version` field, `opts.cas !== false` (default `true`), AND the baseline version is a populated integer. Result carries `$cas: { [versionColumn]: baselineVersion }`. Opt out per call with `getPatch({ cas: false })`. A `null`/missing/non-integer version → no `$cas` (proceeds last-write-wins; make sure your load query selects the version column). A `@db.column.version.token` field (a store-issued string, e.g. an entity tag) lifts its non-empty baseline string; on it a patch of navigation fields only carries NO `$cas` (the server refuses that).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 10  | **The version column is NEVER emitted as a SET.** It is server-managed (a direct write is rejected by `@atscript/db`); it only ever round-trips through `$cas`. Excluded from the field diff regardless of `opts.cas`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 11  | **Save: `sent = deepClone(formData)` → write → `rebase(sent)` → `rebaseOnto({ value: fresh })`.** `rebase(sent)` makes the copy the baseline and leaves the live data alone (no remount), so whatever was typed during the save stays an edit — also a value typed back to the one BEFORE the save, which `rebaseOnto` alone takes for untouched and overwrites. Then re-read and fold in: on a VERSIONED type (integer `@db.column.version` or a version token) the write returns no new version, so without it the next save is a 409; elsewhere it brings server-set fields and normalized text, and may be left out. Copy the CONTAINER, not the `@submit` payload (normalized, without server-owned fields). One save at a time (ignore a submit while one runs); a failed save calls neither. `rebase()` without argument = current data: only when nothing can be typed during the save (`:loading="saving"`, no request), else that text counts as saved. An event counts as no argument; any other argument (bare row, a response) = no argument + dev `console.error`: write `.then(() => form.rebase())`, never `.then(form.rebase)`. [canonical-example.md](canonical-example.md). `reset()` also re-baselines — onto the form with its fields EMPTIED (edit forms too, not back to the loaded row; [forms.md](forms.md#reset--clearerrors--seterrors)): clean, fields emptied, version column kept (`$cas` still the stored version). "Discard changes" = `revert()`: fields back to the baseline (loaded row / last `rebase` / `rebaseOnto`) with `reset()`'s remount + error clearing, but no `resetValue`s, no re-baseline → clean; no-op without tracking.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 12  | **Baseline is captured once real data is available.** With an async `:form-data` ref the tracker waits for `formData.value` to resolve to real data, so a fetch-then-fill edit page baselines the LOADED row, not the empty placeholder.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 13  | **A CLEAN container swap re-baselines.** Replacing `formData.value` by identity while `isDirty === false` re-captures the baseline onto the new value — so a form mounted over `createAsFormDef`'s seeded defaults and filled later is NOT born dirty, and no `v-if` gate is needed. A swap on a DIRTY form keeps the old baseline (the unsaved edits would be lost silently): call `rebase()` to discard them or `rebaseOnto()` to keep them on top of the new row. A swap landing another union variant shows it, tracked or not; the other fields keep their inputs.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 14  | **`@db.json` / `@db.encrypted` arrays are sent WHOLE.** A `@db.json` or `@db.encrypted` field is one stored value and takes no array ops: a changed `@db.json` or `@db.encrypted` array is a plain array in the patch (`null` when cleared); an array inside a `@db.json` object, or inside an inlined non-`merge` object, rides with its whole sub-object. Arrays in a plain `merge` object keep their ops. A form field declared by reference (`tags: Article.tags`) does NOT inherit `@db.json` / `@db.encrypted` / `@db.patch.strategy`: restate them on the form field, or its patch shape differs from what the table expects. The compiler warns (outside a `@db.table`/`@db.view`) when the field misses `@db.json`/`@db.encrypted` on an array or `@db.patch.strategy "merge"` its target carries; on a type embedded in a table (restating would change that table's storage) declare the field type directly instead. Don't post-process ops out of the patch.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 15  | **Navigation fields (`@db.rel.from/to/via`) are never in the patch** unless the field carries a `@ui.form.*` annotation (then it is a form field like any other).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

## rebaseOnto — 3-way merge

**What/when:** fold FRESH server data into a form that already has UNSAVED local
edits — baseline becomes `upstream`, the local diff is reapplied on top, so
untouched fields adopt the server's new values while the user's edits survive.
Use for out-of-band server writes to a bound field, post-save reloads that pick
up server-computed fields while other sections are dirty, and
concurrent/collaborative edits. NOT the same as `rebase(sent?)` (moves the
baseline only; after your own save it comes FIRST, invariant 11) or a hard reset
(replaces `formData`, drops edits).

`rebaseOnto` is a METHOD on the `AsFormPatchHandle` — reach it via
`useAsFormPatch()` (descendant) or the `<AsForm>` template ref (`defineExpose`).
NOT a slot prop (mirrors `rebase()`; slot props stay `isDirty`/`changes`/`getPatch`/`getChanges`).

```ts
import { useAsFormPatch } from "@atscript/vue-form";
import type { FormRebaseOptions, RebaseOntoResult } from "@atscript/vue-form"; // FormRebaseOptions re-exported from @atscript/ui
// Framework-agnostic engine + helpers it composes:
import { buildFormRebase, applyFormChanges, deepEqual, deepClone } from "@atscript/ui";
import type { FormRebaseResult } from "@atscript/ui"; // FormRebaseOptions also origin-exported here (imported above from vue-form)
```

Signature: `rebaseOnto(upstream, opts?) → { conflicts: string[]; reapplied: FormFieldChange[] }`.
`upstream` = the WRAPPED `{ value: domainData }` container (same shape as `:form-data`).
`opts = { conflict?: 'ours' | 'theirs' }`. `conflicts` = paths edited on both
sides to DIFFERENT values (plus the path of an object one side removed while the
other changed something inside it). `reapplied` = the surviving local diff = what
`getChanges()` returns after the rebase.

| #   | Invariant                                                                                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **`upstream` is the WRAPPED container.** Pass `{ value: domainData }` (same shape as `:form-data`), not the bare row a table client's `one()` returns: a bare row or `{ value: null }` changes nothing + dev `console.error`.                                                        |
| 2   | **Conflict policy = `opts.conflict`.** `'ours'` (default) keeps the local edit; `'theirs'` takes upstream's value and drops the local edit. EITHER way the path is recorded in `conflicts`. Changed on only ONE side never conflicts (local-only reapplies; upstream-only flows in). |
| 3   | **Same value on both sides is NOT a conflict.** Revert-aware: if local and upstream landed the identical value it drops out clean (no entry in `conflicts`, `next` already holds it). A `decimal` / `long` by value: local `"36.00"` = re-read `"36"`.                               |
| 4   | **Keyed arrays merge WHOLE-ARRAY.** If both sides touch the same array it is ONE whole-array conflict resolved by `opts.conflict` — no per-element 3-way merge.                                                                                                                      |
| 5   | **Nested objects are LEAF-grained.** A local leaf edit + an upstream sibling-leaf change BOTH survive, independent of the field's `@db.patch.strategy` patch granularity. An object the user REMOVED stays removed whole; conflict only when upstream changed something inside it.   |
| 6   | **Fetch-then-fill adopt.** No baseline yet (async data not resolved) → adopts `upstream` wholesale and returns `{ conflicts: [], reapplied: [] }`; no local diff exists to reapply.                                                                                                  |
| 7   | **Tracking OFF = pure no-op.** Returns `{ conflicts: [], reapplied: [] }` with NO side effects (mirrors `rebase()`/`getPatch()` off). To discard-and-adopt on a non-tracking form, assign your bound ref yourself.                                                                   |
| 8   | **`$cas` rides the upstream version.** The new baseline carries `upstream`'s `@db.column.version`, so the next `getPatch()` lifts `$cas` against the FRESH version automatically — provided `upstream` carries the version column.                                                   |
| 9   | **Upstream-introduced values validate IMMEDIATELY** under the default on-change strategy (treated as edits, not suppressed-fresh).                                                                                                                                                   |
| 10  | **Union variant remount.** If a rebase lands a DIFFERENT discriminated-union variant at a union path, that field subtree force-remounts so the picker re-detects.                                                                                                                    |
| 11  | **Single reactive write.** The bound `:form-data` container identity is preserved (one mutation, one watch pass); the new baseline is a deep clone of `upstream`, so the next `getPatch()` carries exactly the surviving local diff.                                                 |

```ts
const fresh = await client.one(id);
if (!fresh) return notify("Somebody has deleted this row");
const { conflicts } = asForm.value.rebaseOnto({ value: fresh }, { conflict: "ours" });
if (conflicts.length)
  notify("Some fields changed on the server", "Kept your edits to: " + conflicts.join(", "));
```

**Non-Vue reuse:** `rebaseOnto` is the thin Vue reactive wrapper over the
framework-agnostic engine `buildFormRebase(def, baseline, current, upstream, opts?, diffOptions?)`
in `@atscript/ui` — a pure 3-way merge (all containers wrapped `{ value }`)
returning `{ next, conflicts, reapplied }` (`next` = rebased container to
install). Keep `diffOptions` identical to your tracking options (forwarded to
both internal `buildFormDiff` passes so version/`$cas` exclusion matches).
`applyFormChanges(def, data, changes)` reapplies a change list onto a wrapped
container (MUTATING — pass a clone); `deepEqual` / `deepClone` are the shared
structural comparator / clone (`deepClone(value, unwrap?)` — the `unwrap` hook
lets a framework strip a reactive proxy, e.g. vue-form passes `toRaw`).
`deepEqual(a, b, type?)` — pass the values' annotated type (a field's `prop`,
or `def.type`) to compare `decimal` / `long` by value, as the diff and the
rebase do; without `type` it is strict (`"36"` ≠ `"36.00"`).

## Key imports

```ts
// Vue surface
import { useAsFormPatch, useAsField } from "@atscript/vue-form";
import type { FormFieldChange, FormDiffOptions, FormRebaseOptions } from "@atscript/vue-form"; // re-exported from @atscript/ui
import type { RebaseOntoResult } from "@atscript/vue-form"; // vue-form-local rebaseOnto result
// Per-field dirty: handle.isDirtyPath(path) (also on slot props + defineExpose);
// useAsField().isDirty: ComputedRef<boolean>.

// Framework-agnostic engine (the diff + 3-way rebase behind all of the above)
import {
  buildFormDiff,
  buildFormRebase,
  applyFormChanges,
  isPathDirty, // pure per-field dirty predicate: isPathDirty(changes, path)
  deepEqual,
  deepClone,
} from "@atscript/ui";
import type {
  FormFieldChange,
  FormDiffResult,
  FormDiffOptions,
  FormRebaseOptions,
  FormRebaseResult,
} from "@atscript/ui";
```

`buildFormDiff(def, baseline, current, opts?)` — `baseline` and `current` are
both the WRAPPED `{ value: domainData }` container; returns
`{ isDirty, changes, patch }`. `useAsFormPatch()` returns an `AsFormPatchHandle`
(`isDirty` / `changes` as `ComputedRef`, `getPatch` / `getChanges` / `rebase`).
The `track-changes` prop on `<AsForm>` enables it; `useAsForm({ trackChanges })`
is the composable equivalent.

## References

| Domain                      | Public API                                                               | Covers                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Vue handle + provide/inject | `useAsFormPatch()` — https://ui.atscript.dev/api/vue-form#useasformpatch | `rebaseOnto()` contract, baseline lifecycle, snapshot/clone semantics, single-write/remount, throw-when-off.              |
| `track-changes` prop wiring | `<AsForm track-changes>` — https://ui.atscript.dev/api/vue-form#asform   | The prop (≡ `useAsForm({ trackChanges })`) and the instance's exposed methods (incl. `rebaseOnto`).                       |
| Slot-prop bag + reset path  | `useAsForm()` — https://ui.atscript.dev/api/vue-form#useasform-options   | `isDirty`/`changes`/`getPatch`/`getChanges` in slot props (no `rebase`/`rebaseOnto` there); `reset()` calling `rebase()`. |
| Diff engine + patch shape   | `buildFormDiff` — https://ui.atscript.dev/api/ui#form-diff-engine        | Nested replace/merge, keyed-array ops, `$cas` lift, version-column exclusion.                                             |
| Rebase + apply engine       | `buildFormRebase` / `applyFormChanges` (`@atscript/ui`)                  | 3-way merge (conflict classify, ancestor-clear), write rules, `deepClone`/`deepEqual`.                                    |

## See also

- Docs: https://ui.atscript.dev/forms/change-tracking
- API: https://ui.atscript.dev/api/vue-form, https://ui.atscript.dev/api/ui
- OCC server-side mechanics (`@db.column.version`, `$cas`, `VersionMismatchError`): the `atscript-db` skill, and the [OCC-enabled edit forms](../SKILL.md) section of this skill.
