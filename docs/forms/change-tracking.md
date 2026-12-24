---
outline: deep
---

# Change tracking

By default `<AsForm>` is a fire-and-once affair: the user fills it in, hits
submit, and you get the whole domain object. That is exactly
right for "create" flows. **Edit** flows want something narrower — was
anything changed at all, _which_ fields changed, and a minimal patch that
updates only those fields instead of overwriting the whole row.

Atscript-ui ships an opt-in change tracker for precisely this. Turn it on
and the form gives you two outputs against the data it was first handed:

- a **changed-fields list** — `{ path, kind, before, after }` per field, and
- an **[`@atscript/db`](https://db.atscript.dev) patch object** — flat,
  keyed by field, ready to feed straight into `table.updateOne()`.

Both are revert-aware: a value edited and then edited back to its original
drops out of the list, and the form reports itself clean again.

A `decimal` or `long` value is compared by value, not by its text: `"36"`,
`"36.0"` and `"36.00"` are one number. The decimal input
pads what it writes to the column's scale (`"36.00"` under
`@db.column.precision 9, 2`), while a re-read row holds the store's own text,
such as `"36"` — no change, in a nested object or an array row too. Every
other field compares its value as it is: in a `string` field `"36"` and
`"36.00"` differ. So a `decimal` or `long` field saved and re-read with
[`rebaseOnto()`](#folding-in-fresh-server-data-rebaseonto) is not marked as
changed, and typing the value it already shows is no change.

## Opt in

Change tracking is **off by default** — zero overhead when you don't ask
for it. Enable it per form:

::: vue

```vue
<AsForm :def="def" :form-data="formData" :types="types" track-changes @submit="onSubmit" />
```

If you drive the form through the composable instead of the component, pass
`trackChanges`:

```ts
import { useAsForm } from "@atscript/vue-form";

const form = useAsForm({
  def: () => def,
  formData: () => formData,
  trackChanges: () => true,
});
```

:::

::: react

```tsx fragment
<AsForm def={def} formData={formData} types={types} trackChanges onSubmit={save} />
```

An edit page needs the handle of the form, to ask it for the patch. Make the form
with `useAsForm`, and the option goes there:

```tsx fragment
const form = useAsForm({ def, formData, trackChanges: true, onSubmit: save });

return <AsForm form={form} types={types} />;
```

:::

When tracking is on, the form captures a deep-clone **baseline** of its
data the moment real data is available, so a page that loads its row after the
form has appeared baselines the loaded row, not the empty placeholder. Every output is computed against
that baseline.

::: tip Baseline vs. live data
The baseline is a frozen, proxy-free snapshot. The form keeps editing the
live container; the tracker never mutates the baseline, so the diff stays
accurate no matter how much the user changes. Re-baseline after a
successful save with [`rebase(sent)`](#after-a-successful-save-rebase).
:::

### Filling the container after mount

::: vue

`createAsFormDef()` seeds the container with the type's defaults right away,
so a fetch-then-fill page assigns the loaded row into a container that already
holds data. Replacing the container's `value` **while the form is clean**
re-captures the baseline onto the new value. You can mount
`<AsForm>` immediately and fill it whenever the request resolves — no `v-if`
gate, and the form is not born dirty against the defaults.

:::

::: react

A form starts with the defaults of its type. When the row arrives, hand it to
`useAsFormDef` as `data`: it replaces the defaults, and **while the form is
clean** it also becomes the baseline. So render `<AsForm>` at once, and set the
row whenever the request resolves; the form is not born dirty.

:::

Values the form [computed](/forms/dynamic-fields) into a record that came
without them show as changes, as a save has to send them. They are no edits of
the user's: another record still becomes the baseline.

A swap on a form **with edits** is deliberately left alone: the baseline stays put
and the user's unsaved edits keep showing as changes, because silently
adopting the new row would drop work they never agreed to lose. Move the
baseline yourself there — [`rebase()`](#after-a-successful-save-rebase) to
discard the edits, or
[`rebaseOnto()`](#folding-in-fresh-server-data-rebaseonto) to keep them on top
of the new row.

A union shows the variant of the new data, with change tracking or without: see
[Variant detection](/forms/unions#variant-detection).

## The two outputs

::: vue

Everywhere the tracking surface is exposed (slots, descendant composable,
template ref) you get the same members:

:::

::: react

The handle of `useAsForm` has the functions, for your event handlers. While
rendering, read them and the values from
[`useAsFormState`](/api/react-form#useasformstate-select-form):

:::

| Member              | Type                                 | What it gives you                                                                              |
| ------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `isDirty`           | `boolean`                            | `true` when current data differs from the baseline.                                            |
| `changes`           | `readonly FormFieldChange[]`         | The changed-fields list.                                                                       |
| `getChanges()`      | `() => FormFieldChange[]`            | Same list, built on demand (snapshot-safe).                                                    |
| `getPatch(opts?)`   | `(opts?) => Record<string, unknown>` | The `@atscript/db` patch object, built on demand.                                              |
| `isDirtyPath(path)` | `(path: string) => boolean`          | Did one specific field change? See [per-field dirty](#marking-changed-fields-per-field-dirty). |

### The changes list

Each entry is a `FormFieldChange` — `{ path, kind, before, after }`, where
`path` is the dot-path relative to the form root (`"address.city"`) and `kind`
is `"set"` (scalar / object / union / tuple) or `"array"` (membership or item
content). An edited nested object is listed by its changed leaves; a removed one
is a single entry at its own path. Full signature in the
[API reference](/api/ui#form-diff-engine).

Use it to render a "you changed N fields" summary, a confirm-before-leave
prompt, or a diff preview.

### The patch object

`getPatch()` returns an `@atscript/db`
[patch object](https://db.atscript.dev/api/update-patch): flat, keyed by
field name, holding only what changed. Empty `{}` when nothing changed.
Hand it directly to a table client's `updateOne` (or a moost-db REST
`update`) — no manual field-picking:

::: vue

```ts
const patch = asForm.value.getPatch();
// → { name: "New name", "address": { ... } }  // only changed fields
await table.updateOne({ id, ...patch });
```

:::

::: react

```ts fragment
const patch = form.getPatch();
// → { name: "New name", "address": { ... } }  // only changed fields
await table.updateOne({ id, ...patch });
```

:::

Say what the patch is for, and a typed client takes it without a cast. The type is
taken as you say it:

```ts fragment
import type { PatchOf } from "@atscript/db-client";

const patch = form.getPatch<PatchOf<typeof Ticket>>();
await client.update({ id, ...patch }); // client: Client<typeof Ticket>
```

`getPatch()` and `getChanges()` snapshot a frozen, proxy-free copy of the
current data at call time, so they are safe to call at submit time —
even mid-edit, and a later
keystroke can't mutate a patch you already built.

## Marking changed fields — per-field dirty {#marking-changed-fields-per-field-dirty}

The changes list answers _what_ changed; sometimes you want the inverse — given
**one field**, did it change? That's what powers a visual mark on every edited
input (an accent bar, a "modified" badge), so on an edit form the user sees at a
glance what they touched. Every field can read its own dirty state with zero
plumbing, derived from the same change model.

::: vue

Inside a custom field component, [`useAsField()`](/forms/custom-components#useasfield)
returns an `isDirty` flag alongside `model` / `error` / `onBlur` — bind it to a
class or marker:

```ts fragment
const { model, error, isDirty } = useAsField({
  getValue,
  setValue,
  path: () => fullPath,
});
// isDirty.value → true once this field differs from the baseline
```

Anywhere else under the form, ask the handle directly with `isDirtyPath(path)`:

```ts fragment
const { isDirtyPath } = useAsFormPatch();
isDirtyPath("address.city"); // boolean
```

The framework-agnostic predicate behind both is
[`isPathDirty(changes, path)`](/api/ui#form-diff-engine) — reuse it in a non-Vue
renderer.

:::

::: react

A field component gets `isDirty` as a prop. Anywhere else in the form, ask by path:

```tsx
import { useAsFormState } from "@atscript/react-form";

export function AddressTab() {
  const changed = useAsFormState((state) => state.isDirtyPath("address"));
  return <a href="#address">Address{changed && " (changed)"}</a>;
}
```

Take `isDirtyPath` of `useAsFormState` while rendering, not the one of the handle:
only the first follows the form.

:::

### What lights up

The predicate matches a field against the change list, whose granularity it
inherits (leaf-grained for scalars/objects, **whole-array** for arrays). A field
at `path` is dirty iff some change path equals `path` **or** starts with
`path + "."`:

- **scalar / leaf field** (incl. a nested leaf like `address.city`) — exact
  match.
- **object / section container** — _prefix_ match: it lights up because its
  changed leaves are nested under it. A removed object has one entry at its own
  path, and its leaves none.
- **whole-array field** — exact match: the array diff emits a single change at
  the array root.
- **a field rendered for an array-_item_ leaf** (e.g. `items.0.qty`) — **not
  detectable.** The whole-array diff exposes no per-item paths, so this returns
  `false`; the array / iterator **container** lights up instead. Known,
  documented limitation.
- **empty path `''`** (the wrapped form root) — dirty iff there are _any_
  changes.

No false positives: a field `item` never matches a change at `items` (the prefix
is `path + "."`, not a bare string compare). And without change tracking
every path reads `false`.

### The default marker (and how to restyle it)

Out of the box, each default field paints `data-dirty=""` on its root when it's
dirty (the attribute is present when dirty, absent when clean), and
`@atscript/ui-styles` draws a subtle `scope-primary` left accent bar via the
`as-default-field` shortcut's `[&:is([data-dirty])]:` variant. It is
deliberately restrained — a glance, not a shout.

To change or drop the look, override that variant key of the shortcut in your
own shortcuts, merged after `allShortcuts` as in
[Overriding a built-in shortcut](/styling/shortcuts#overriding-a-built-in-as-shortcut) —
no need to touch the component:

```ts
import { defineShortcuts } from "@atscript/ui-styles";
import { replaceShortcut } from "vunor/theme";

defineShortcuts({
  "as-default-field": {
    // a wider amber rail: replaceShortcut drops the built-in rail classes
    "[&:is([data-dirty])]:before:": replaceShortcut(
      'content-[""] absolute left-[-0.4em] top-0 bottom-0 w-[0.25em] rounded-full scope-warn bg-current-hl',
    ),
    // or no rail at all:
    // "[&:is([data-dirty])]:before:": "",
  },
});
```

`""` drops the built-in classes under the key — and under every key nested below
it, so `"[&:is([data-dirty])]:": ""` drops both the `scope-primary` tint and the
rail — and `replaceShortcut("…")` puts yours in their place. A plain string is
appended after the built-in classes instead, and wins only where it outranks
them in the CSS — see
[the key mechanic](/styling/shortcuts#the-key-mechanic-append-clear-or-replace).

### Sections light up too

`AsObject`, `AsArray` and `AsTuple` forward their dirty flag into
`AsCollapsible`, which paints `data-dirty=""` on **two** nodes: the section root
(`as-collapsible-section` / `as-collapsible-island`) and its heading
(`as-collapsible-title` / `as-collapsible-title-nested`). Nothing else inside
the section is marked — otherwise one changed leaf would make every label in the
subtree look modified. The section gets the same restrained left rail as a leaf
field; restyle it exactly the same way:

```ts
defineShortcuts({
  "as-collapsible-section": {
    "[&:is([data-dirty])]:before:": "", // drop the rail on sections only
  },
});
```

Pass `isDirty` yourself if you render `AsCollapsible` directly — see
[Collapsible sections](/forms/collapsible-sections).

### Announcing it to screen readers

The rail is a purely visual cue, so `AsFieldShell` also renders a visually
hidden status node while the field is dirty:

```html
<span id="as-field-v-1-status" class="as-field-status">Modified</span>
```

`AsField` appends that node's id to the input's `aria-describedby` on exactly
the same condition, so assistive tech reads "Modified" alongside the error or
description — and a clean field never points at a node that isn't there.

`AsFieldShell` lets you replace the whole error/hint/announcement area of the
footer, to change the wording or render a visible badge instead:

::: vue

```vue
<AsFieldShell v-bind="props">
  <template #status="{ isDirty, error, hint, statusId }">
    <div v-if="error || hint" class="as-error-slot">{{ error || hint }}</div>
    <!-- Keep `statusId` on your node — `aria-describedby` points at it. -->
    <span v-if="isDirty" :id="statusId" class="as-field-status">Gewijzigd</span>
  </template>
</AsFieldShell>
```

:::

::: react

```tsx fragment
<AsFieldShell
  {...props}
  renderStatus={({ isDirty, error, hint, statusId }) => (
    <>
      {(error || hint) && <div className="as-error-slot">{error || hint}</div>}
      {/* Keep `statusId` on your element: `aria-describedby` points at it. */}
      {isDirty && (
        <span id={statusId} className="as-field-status">
          Gewijzigd
        </span>
      )}
    </>
  )}
>
  …
</AsFieldShell>
```

:::

The header part receives `isDirty` and `statusId` too, if you would rather put
the indicator next to the label.

### A visible "Changed" badge

The status node is already in the field's footer whenever the field is dirty —
only visually hidden. To show it as a badge, replace its shortcut; drop the
rail if the badge is enough:

```ts
import { defineShortcuts } from "@atscript/ui-styles";
import { replaceShortcut } from "vunor/theme";

defineShortcuts({
  // visible instead of screen-reader-only
  "as-field-status": replaceShortcut(
    "scope-primary bg-current-hl/10 text-current-hl text-callout font-600 rounded-base px-$xs",
  ),
  "as-default-field": { "[&:is([data-dirty])]:before:": "" },
});
```

The badge reads the UI text `UI_FORM_MODIFIED` ("Modified"). To word it
"Changed", answer that code in your [translator](/guide/i18n) —
`(id) => (id === "UI_FORM_MODIFIED" ? "Changed" : undefined)`, or the entry in
your translation files. Screen readers then announce the same word, since
`aria-describedby` points at this node. Sections have no status node and keep
their rail.

## End to end

::: vue

A complete edit page: load a row, enable tracking, gate a Save button on
`isDirty` in the footer slot, build the patch on save, and re-baseline to what
was sent, so the form goes clean again — all without a remount.

```vue fragment
<script setup lang="ts">
import { ref, watch } from "vue";
import { deepClone } from "@atscript/ui";
import {
  AsForm,
  createDefaultTypes,
  createAsFormDef,
  type AsFormExposed,
} from "@atscript/vue-form";
import { Product } from "../forms/Product.as";

const props = defineProps<{ id: string | number }>();
const types = createDefaultTypes();

// `mode: "edit"`: the form edits a stored row — an emptied optional field
// holds its empty value, server-stamped fields stay read-only.
const { def, formData } = createAsFormDef(Product, undefined, { mode: "edit" });
const asForm = ref<AsFormExposed<typeof formData> | null>(null);

// Fetch the row and fill the wrapped container. The tracker baselines the
// loaded row once `formData.value` resolves to real data.
async function load() {
  formData.value = await table.one(props.id);
}
watch(() => props.id, load, { immediate: true });

const saving = ref(false);
async function onSave() {
  const form = asForm.value!;
  const patch = form.getPatch();
  if (Object.keys(patch).length === 0) return; // nothing to do
  const sent = deepClone(formData);
  saving.value = true;
  try {
    await table.updateOne({ id: props.id, ...patch });
    form.rebase(sent); // clean again; what was typed during the save stays an edit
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

`hide-submit` suppresses the built-in Submit button so the footer owns the
save affordance. The footer is inside the `<form>`, so a button without a
`type` submits it: the data is checked, then `@submit` saves, and Enter in a
field does the same. What to do when the save fails is in
[the canonical example](/forms/canonical-example). The Save button is dead until the user changes something,
and goes dead again the instant they revert their edits. A type with a version
column also folds in the stored row — see
[After a successful save](#after-a-successful-save-rebase).

Every `<AsForm>` slot receives the tracking surface — `#form.footer`,
`#form.header`, `#form.before`, `#form.after`. Reach for whichever slot
fits your chrome:

```vue
<template #form.header="{ changes }">
  <p v-if="changes.length">{{ changes.length }} unsaved change(s)</p>
</template>
```

## Save button in a descendant — `useAsFormPatch()`

When the Save button doesn't live in a slot — it's in a toolbar, a dialog
footer, or any component nested _under_ `<AsForm>` — inject the same handle
with `useAsFormPatch()`:

```vue fragment
<script setup lang="ts">
import { useAsFormPatch } from "@atscript/vue-form";

const { isDirty, getPatch } = useAsFormPatch();

function save() {
  emit("save", getPatch());
}
</script>

<template>
  <button :disabled="!isDirty" @click="save">Save</button>
</template>
```

`useAsFormPatch()` returns an `AsFormPatchHandle` — `isDirty` and `changes`
as `ComputedRef`s, plus `getPatch`, `getChanges`,
[`isDirtyPath`](#marking-changed-fields-per-field-dirty), `rebase` and
[`rebaseOnto`](#folding-in-fresh-server-data-rebaseonto). It **throws a
clear error** when called outside a form, or inside a form that did not
enable `track-changes`. That's deliberate: a Save button that silently
reports "not dirty" because tracking was never turned on is worse than one
that fails loudly at development time.

## Parent template ref — the `defineExpose` surface {#parent-template-ref-the-defineexpose-surface}

A parent that owns `<AsForm>` via a template ref gets the tracking surface
on the instance, alongside the form's own controls. Type the ref with
`AsFormExposed<typeof formData>`:

```ts fragment
asForm.value.submit(); // validate + @submit / @error → { ok: true, data } | { ok: false, errors }
asForm.value.reset(); // fields back to a new form's values (also re-baselines)
asForm.value.revert(); // fields back to the baseline — discards unsaved edits
asForm.value.isDirty; // boolean
asForm.value.changes; // readonly FormFieldChange[]
asForm.value.getPatch(opts?); // @atscript/db patch
asForm.value.getChanges(); // FormFieldChange[]
asForm.value.isDirtyPath(path); // did one field change? → boolean
asForm.value.rebase(sent); // re-baseline to a copy of the data, made when the save began
asForm.value.rebase(); // re-baseline to current data
asForm.value.rebaseOnto(upstream, opts?); // fold in fresh server data → { conflicts, reapplied }
```

When `track-changes` is **off**, these still exist and are safe to call —
`isDirty` is `false`, `changes` is empty, and `getPatch()` returns `{}` —
so a generic parent can call them unconditionally without a feature check.

:::

::: react

A complete edit page: the row comes as a prop, a Save button is there while
something has changed, the patch is sent, and the form is clean again. The form
stays open during the save, and what is typed meanwhile is kept.

```atscript
@meta.label 'Product'
export interface ProductCard {
    @meta.id
    @ui.form.hidden
    id: string

    @meta.label 'Name'
    @meta.required 'Name is required'
    name: string

    @meta.label 'Notes'
    notes?: string
}
```

```tsx
import {
  AsForm,
  createDefaultTypes,
  useAsForm,
  useAsFormDef,
  useAsFormState,
} from "@atscript/react-form";
import { useRef } from "react";
import { ProductCard } from "./product-card.as";
import { products } from "./api";

const types = createDefaultTypes();

export function EditProduct({ product }: { product: ProductCard }) {
  // `mode: "edit"`: the form edits a stored row. An emptied optional field holds
  // its empty value, and server-stamped fields stay read-only.
  const { def, formData } = useAsFormDef(ProductCard, { data: product, mode: "edit" });
  const form = useAsForm({ def, formData, trackChanges: true, onSubmit: save });
  const changes = useAsFormState((state) => state.changes.length, form);
  const saving = useRef(false);

  async function save() {
    if (saving.current) return; // one save at a time
    const patch = form.getPatch();
    if (Object.keys(patch).length === 0) return; // nothing to do
    const sent = form.getState().data;
    saving.current = true;
    try {
      await products.updateOne({ id: product.id, ...patch });
      form.rebase(sent); // clean again; what was typed during the save stays an edit
      const fresh = await products.one(product.id);
      if (fresh) form.rebaseOnto(fresh); // what the server set
    } finally {
      saving.current = false;
    }
  }

  return (
    <>
      <AsForm id="product" form={form} types={types} hideSubmit />
      <button form="product" disabled={!changes}>
        Save
      </button>
      {changes > 0 && <p>{changes} unsaved change(s)</p>}
    </>
  );
}
```

The button names the form it submits: the data is checked, then `onSubmit`
saves, and Enter in a field does the same. (A `type="button"` that calls
`form.submit()` saves too, but then Enter does nothing.) What to do when the save
fails is in [the canonical example](/forms/canonical-example). The button is off until the user changes something, and off again as soon as the
edits are taken back. Why the save goes in this order:
[After a successful save](#after-a-successful-save-rebase).

## Save button inside the form

A component inside the form needs no handle passed to it: `useAsFormContext()`
returns the one of the form around it, and `useAsFormState` reads that form.

```tsx
import { useAsFormContext, useAsFormState } from "@atscript/react-form";

export function FormButtons() {
  const { revert } = useAsFormContext();
  const isDirty = useAsFormState((state) => state.isDirty);
  return (
    <>
      <button disabled={!isDirty}>Save</button>
      <button type="button" disabled={!isDirty} onClick={() => revert()}>
        Discard changes
      </button>
    </>
  );
}
```

Put it into `renderSubmit={() => <FormButtons />}`. A button without a `type`
submits the form around it.

Without `trackChanges` nothing here fails: `isDirty` is `false`, `changes` is
empty and `getPatch()` returns `{}`. A Save button that never comes on is a form
without `trackChanges`.

:::

### After a successful save — `rebase()` {#after-a-successful-save-rebase}

After the server confirms the write, `rebase()` moves the baseline without a
remount, and the next edit diffs against the saved state. Which baseline is
right depends on whether the user can type during the save.

**The form stays open.** Copy the form's data when the save begins, and pass
the copy to `rebase()` once it is stored:

::: vue

```ts fragment
import { deepClone } from "@atscript/ui";

let saving = false;

async function save() {
  if (saving) return; // one save at a time
  const form = asForm.value!;
  const patch = form.getPatch();
  if (Object.keys(patch).length === 0) return;
  const sent = deepClone(formData); // the container, as this request sends it
  saving = true;
  try {
    await table.updateOne({ id: props.id, ...patch });
    form.rebase(sent); // what was sent is the baseline
    const fresh = await table.one(props.id);
    if (fresh) form.rebaseOnto({ value: fresh }); // the new version, and what the server set
  } finally {
    saving = false;
  }
}
```

:::

::: react

```tsx fragment
const saving = useRef(false);

async function save() {
  if (saving.current) return; // one save at a time
  const patch = form.getPatch();
  if (Object.keys(patch).length === 0) return;
  const sent = form.getState().data; // the data, as this request sends it
  saving.current = true;
  try {
    await products.updateOne({ id: product.id, ...patch });
    form.rebase(sent); // what was sent is the baseline
    const fresh = await products.one(product.id);
    if (fresh) form.rebaseOnto(fresh); // the new version, and what the server set
  } finally {
    saving.current = false;
  }
}
```

:::

- `rebase(sent)` leaves the form's data alone. Whatever was typed since the
  copy was made is an unsaved edit: newer text, a row added or removed, and
  also a value typed back to what it was _before_ the save. The next
  `getPatch()` sends it.
- [`rebaseOnto()`](#folding-in-fresh-server-data-rebaseonto) then brings in the
  stored row. A versioned form (an integer version column or a version token)
  needs it: the write returns no new version, so without it the baseline keeps
  the old one, and the next save is answered as a version mismatch (409). On any
  form it brings in the fields the server sets, and text as the server
  normalized it. Without a version and such fields, `rebase(sent)` is enough.
- Keep the order. `rebaseOnto()` tells the user's edits by comparing with the
  baseline: without `rebase(sent)` before it, a value typed back to the old
  baseline counts as untouched and is replaced by the saved one.
- A save that fails calls neither. All edits stay, and the next patch has them.
- One save at a time: a second patch is made against the baseline from before
  the first save, so a value typed back to that would be missing from it, while
  the server has the first save's. Disable your Save button until the answer;
  what was typed meanwhile keeps the form dirty for the next save.

::: vue

The answer belongs to the record that was sent. Where the page can move to
another record meanwhile, give each record its own form (`:key="id"`).

Copy the container `formData`, not the data `@submit` hands you: that is
[normalized](/forms/validation#normalized-before-validation) and lacks the
fields the server owns, while the baseline is compared with the form's own data.
Anything but a `{ value }` container of the form's data — the bare row, the
answer of a request — makes the current data the baseline, as without an
argument, and in development the console says so. So write
`.then(() => form.rebase())`, not `.then(form.rebase)`, which passes the answer
on. As an event handler (`rebase` without a call) it needs no wrapper.

**Nothing can be typed during the save.** With `:loading="saving"`, which locks
the form until the answer, or when there is no request to wait for, call
`rebase()` without an argument: the current data is what was saved. On a form
that stays open, what was typed meanwhile would count as saved and never be
sent. A version, and what the server sets, still come from `rebaseOnto()` with
the stored row, after it.

:::

::: react

The answer belongs to the record that was sent. Where the page can move to
another record meanwhile, give each record its own form (`key={id}`).

Take the copy from the form, `form.getState().data`: it does not change while
the user goes on typing. The data `onSubmit` hands you is something else: it is
[normalized](/forms/validation#normalized-before-validation) and lacks the
fields the server owns, while the baseline is compared with the form's own data.
Anything that is no data of this form — the answer of a request, or `undefined` —
makes the current data the baseline, as without an argument, and in development
the console says so. So write
`.then(() => form.rebase())`, not `.then(form.rebase)`, which passes the answer
on. As an event handler (`onClick={form.rebase}`) it needs no wrapper.

**Nothing can be typed during the save.** With `loading: saving`, which locks
the form of `<AsForm>` until the answer, or when there is no request to wait
for, call `rebase()` without an argument: the current data is what was saved. On
a form that stays open, what was typed meanwhile would count as saved and never
be sent. A version, and what the server sets, still come from `rebaseOnto()`
with the stored row, after it.

:::

`reset()` re-baselines too, but with the form's fields **emptied**, not
back to the loaded row (see
[What `reset()` does](/forms/validation#what-reset-does)); the version
column is kept, so `$cas` still carries the stored version. To throw the
unsaved edits away instead, call [`revert()`](#discard-changes-revert).

::: react

### A row from a query library {#a-row-from-a-query-library}

TanStack Query, SWR and the like read the row again by themselves: after a save, when
the window gets the focus back. Hand the form the first row, and each later one to
`rebaseOnto()`:

```tsx fragment
export function EditProduct({ id }: { id: number }) {
  const { data } = useQuery({ queryKey: ["products", id], queryFn: () => products.one(id) });
  return data ? <ProductForm key={id} product={data} /> : <p>Loading…</p>;
}

function ProductForm({ product }: { product: ProductCard }) {
  const [first] = useState(product);
  const { def, formData } = useAsFormDef(ProductCard, { data: first, mode: "edit" });
  const form = useAsForm({ def, formData, trackChanges: true, onSubmit: () => save.mutate() });

  // Not `useEffect`: by then the form may have computed values from the old row and the new context.
  useLayoutEffect(() => {
    form.rebaseOnto(product); // the user's edits stay on top
  }, [form, product]);

  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: async () => {
      const patch = form.getPatch();
      const sent = form.getState().data;
      await products.updateOne({ id: product.id, ...patch });
      form.rebase(sent); // before the row is read again
      await queryClient.invalidateQueries({ queryKey: ["products", product.id] });
    },
  });

  return (
    <AsForm form={form} types={types} renderSubmit={() => <SaveButton saving={save.isPending} />} />
  );
}
```

`<SaveButton>` is a component of yours, disabled while the save runs.

Don't give `useAsFormDef` every new row as `data`: on a form with edits it replaces them,
and the form goes on comparing with the row from before. The saved row then counts as
an edit, and the next save sends the old version and is refused (409). In development
the console says so.

:::

## Discard changes — `revert()` {#discard-changes-revert}

`revert()` throws the user's unsaved edits away: the form's
fields go back to the baseline — the loaded row, or the data the last
`rebase()` or `rebaseOnto()` made the baseline. It is where `reset()` is.

::: vue

```vue
<AsForm :def="def" :form-data="formData" :types="types" track-changes hide-submit>
  <template #form.footer="{ isDirty, revert }">
    <button :disabled="!isDirty">Save</button>
    <button type="button" :disabled="!isDirty" @click="revert">Discard changes</button>
  </template>
</AsForm>
```

:::

::: react

```tsx fragment
<button type="button" disabled={!isDirty} onClick={() => form.revert()}>
  Discard changes
</button>
```

:::

Afterwards the data equals the baseline, so the form is clean (`isDirty` is
`false`, `changes` is empty); the baseline itself does not move. Otherwise a
revert works like a [reset](/forms/validation#what-reset-does), with the
baseline's values in place of a new form's:

- the values are written into the object you bound, at the form's fields only —
  what the form does not render (the `@db.column.version` column, navigation
  rows, other keys) stays as it is;
- the fields mount afresh, so rows added since are gone and a union shows the
  baseline's variant again;
- touched state and validation errors are cleared; a server error (`errors`)
  is dismissed on a field whose value the revert changed — elsewhere it stays;
- when the revert removed or disabled the focused element (the Discard button
  above, disabled once the form is clean), `<AsForm>` moves focus to the first
  field control.

A revert restores the baseline exactly: the `resetValue` of a custom field is
not written. Without change tracking there is no baseline, and `revert()` does
nothing.

## Folding in fresh server data — `rebaseOnto()` {#folding-in-fresh-server-data-rebaseonto}

`rebase()` re-baselines to the form's _current_ data, and a hard reset
(replacing `formData`) throws unsaved edits away. Neither folds **fresh
server data into a form that already has unsaved local edits** — which is
exactly what you need when the server writes to a bound field out of band,
when a post-save reload picks up server-computed fields while other
sections are still dirty, or when two people edit the same row at once.

`rebaseOnto()` is that 3-way merge. It sets the baseline to the fresh
upstream snapshot and reapplies the user's local diff on top: fields the
user never touched adopt the server's new values, and the user's own edits
survive — all in a single write, no remount.

::: vue

```ts
const fresh = await table.one(props.id);
if (!fresh) return notify("Somebody has deleted this row");
const { conflicts } = asForm.value.rebaseOnto({ value: fresh }, { conflict: "ours" });
if (conflicts.length) {
  notify("Some fields changed on the server", "Kept your edits to: " + conflicts.join(", "));
}
```

:::

::: react

```ts fragment
const fresh = await table.one(id);
if (!fresh) return notify("Somebody has deleted this row");
const { conflicts } = form.rebaseOnto(fresh, { conflict: "ours" });
if (conflicts.length) {
  notify("Some fields changed on the server", "Kept your edits to: " + conflicts.join(", "));
}
```

:::

::: vue

The first argument is the **wrapped** container — the same `{ value: domainData }`
shape as the form's data. With a bare row, or with no row in the container
(`null`, because it was not found), nothing changes, and in development the
console says so.

:::

::: react

The first argument is the row itself. With no row (`null` or `undefined`, because
it was not found), or with something that is no data of this form, nothing
changes, and in development the console says so.

:::

The call returns
`{ conflicts, reapplied }`: `conflicts` is the list of paths edited on both
sides to _different_ values, and `reapplied` is the surviving local diff
(exactly what `getChanges()` reports after the rebase).

### Conflict policy

A field changed on **only one side** never conflicts — a local-only edit
reapplies, an upstream-only change flows in. A field changed on **both
sides to the same value** isn't a conflict either (revert-aware — it drops
out clean; a `decimal` or `long` by value, so a local `"36.00"` and the
server's `"36"` are the same). Only a field changed on both sides to a
_different_ value is a conflict, and `opts.conflict` decides who wins:

- `'ours'` (default) — keep the local edit; the path is still recorded in
  `conflicts` so you can tell the user what diverged.
- `'theirs'` — take upstream's value and drop the local edit; the path is
  still recorded.

An object the user removed stays removed, whole: it is a conflict — at the
object's path — only when upstream changed something inside it. The same holds the
other way round, for an object upstream removed and the user edited.

Either way you get the full conflict list back, so a "kept your edits"
(or "took the server's") toast is one line.

### What to keep in mind

- **Keyed arrays merge whole-array.** If both sides touch the same array,
  it's one whole-array conflict resolved by `opts.conflict` — there's no
  per-element 3-way merge. (Nested objects are leaf-grained: a local leaf
  edit and an upstream sibling-leaf change both survive.) So when the server
  fills in something of the rows it stored, such as a key of its own, and the
  user edited the array during the save, `'ours'` keeps the user's array
  without it; `conflicts` names the array.
- **After your own save, [`rebase(sent)`](#after-a-successful-save-rebase) comes
  first.** The merge compares with the baseline, which has to be what the
  server has stored.
- **Tracking off is a no-op.** Without it, `rebaseOnto()`
  returns `{ conflicts: [], reapplied: [] }` and does nothing — mirroring
  `rebase()` / `getPatch()`. To discard-and-adopt on a non-tracking form,
  replace its data.
- **Upstream values validate immediately.** Server-introduced values are
  treated as edits, so under the default on-change strategy they validate
  the moment they land — they are not suppressed as "fresh".

## Optimistic concurrency — `$cas` {#optimistic-concurrency-cas}

If your row can be edited from more than one place at once, a plain
read-modify-write is unsafe: whoever saves second silently clobbers the
first. Atscript-ui lifts the `@atscript/db`
[optimistic-concurrency](https://db.atscript.dev/api/versioning) (OCC)
mechanism into the patch automatically.

Annotate one integer column on your type with `@db.column.version`:

```atscript
@meta.label 'Version'
@db.column.version
version: number.int
```

Now `getPatch()` carries a top-level `$cas` sibling so the write only
succeeds if the row is still at the version the form loaded:

::: vue

```ts
asForm.value.getPatch();
// → { name: "New name", $cas: { version: 7 } }
```

:::

::: react

```ts fragment
form.getPatch();
// → { name: "New name", $cas: { version: 7 } }
```

:::

The version column is **never emitted as a normal field** — it is
server-managed, and a direct write to it is rejected. It only ever
round-trips through `$cas`. After a
[`rebaseOnto()`](#folding-in-fresh-server-data-rebaseonto), the new
baseline carries upstream's version, so the next `getPatch()` lifts `$cas`
against the fresh version automatically — provided upstream carries the
version column. The server bumps it on every successful write;
a stale submission is rejected (your table client surfaces this as a
version-mismatch error you can catch and turn into a "row changed, reload"
prompt).

`$cas` lifts automatically when **all** of these hold:

- the type has a `@db.column.version` field,
- `opts.cas !== false` (it defaults to `true`), and
- the baseline version value is an integer (i.e. the loaded row was
  actually populated) — or, on a version token, a non-empty string.

Opt out for a specific call with `getPatch({ cas: false })`.

On a store that issues its own row version — for example an HTTP entity tag —
the version field is a string with `@db.column.version.token` as well, and
`$cas` carries the baseline token: `{ note: "…", $cas: { etag: 'W/"a1"' } }`. A
patch that changes only a navigation field the form renders (relation data, no
column of the row itself) carries no `$cas` on such a field: the server refuses
that combination. Integer versions work as above.

::: tip See also
For the full OCC story — version-column schema sync, catching the
mismatch error in your submit handler, and the table edit-page wiring —
see [Edit forms with optimistic concurrency](/tables/edit-form-occ) and
the [atscript-db versioning reference](https://db.atscript.dev/api/versioning).
:::

## Limits & trade-offs

The patch is derived purely by diffing two values, so it honours the same
boundaries as the `@atscript/db`
[patch engine](https://db.atscript.dev/api/update-patch). These are
honest trade-offs, not bugs — surface them when you design the edit flow.

### Absolute values only — no `$inc`/`$dec`/`$mul`

A value diff can tell you a counter went from `5` to `6`; it cannot tell
you the user _meant_ "add one". Arithmetic is intent, not something
derivable from before/after, so the patch always emits the absolute
result (`{ count: 6 }`), never a `$inc`. If you need atomic field ops, set
them on the patch yourself rather than expecting the tracker to infer
them.

### Nested objects — replace by default, opt into merge

A changed nested object is emitted whole — the **replace** strategy. Edit
one field of `address` and the patch carries the entire `address`
sub-object. That's the safe default. If you want changed-leaves-only
partials (and atomic ops on nested fields), annotate the parent field
`@db.patch.strategy 'merge'` on the `.as` type — then the diff emits just
the touched sub-fields (the whole object when the row holds none yet). See
[nested patch strategies](https://db.atscript.dev/api/update-patch).

The diff sends a partial object only where the server applies the merge
strategy — see atscript-db
[Where Merge Applies](https://db.atscript.dev/api/update-patch#where-merge-applies).
Everywhere else the object goes out whole, `'merge'` or not: inside an array
or tuple element, a union member, a `@db.json` or `@db.encrypted` field, and
below the first repeat of a recursive type. A `'merge'` object inside an
object sent whole (a replaced parent, a `T | null` field) still keeps what
the patch leaves out, so a field cleared there goes out as `null`.

### Write-only fields — sent only when typed {#write-only-fields}

A `@db.writeOnly` field (a password, an API key) is never read back, so its
input starts empty. Left empty it is not in the patch and the stored value is
kept, also when the patch replaces the object around it; a typed value replaces
the stored one. A required one may stay empty on an edit form too.

### Arrays — keyed diff, with fallbacks

For a **keyed** array (items carry a key), the diff is fine-grained:
changed items become `$update`, new items `$insert` (whole), dropped items
`$remove` (key only). The db applies them in place and appends inserted
items at the end, so the diff falls back to a whole-array `$replace`
whenever that would not give the form's order — a reorder, a new row placed
before existing ones, an edited key on a row that isn't last — when keys are
duplicate or a row lacks all of its key values, and when a row the operators
would name (an updated, removed or inserted one) lacks any of its key values
(`null` / missing). With several `@expect.array.key` fields one missing value
is enough — e.g. a stored row whose `warehouse` column is NULL, edited or
removed: under `$replace` the db validates the whole array and reports the
missing field on its own path. A stored row with an incomplete key that the user
leaves alone does not stop other rows' edits from being key operators, and a row
the user adds holds `""` keys until filled in — present values, so it stays
`$insert`. A row appended at the end
stays `$insert`.
Unkeyed / primitive arrays always `$replace` (a `uniqueItems` primitive
array may use by-value `$insert`/`$remove` instead).

An optional array the user removes is sent as `null`, keyed or not; one emptied
to `[]` keeps the operators (`$replace: []`, `$remove`). An array of related rows
(`@db.rel.from`, `@db.rel.via`) keeps them in both cases.

A `$update` item follows the array field's patch strategy — the same rule
as nested objects (see
[array patch operators](https://db.atscript.dev/api/update-patch)):

- **Default (replace)** — `@atscript/db` replaces the matched item with the
  `$update` item, so the patch carries the **whole current item**: edit one
  quantity and the item holds every field of that line, changed or not.
- **`@db.patch.strategy 'merge'` on the array field** — the db merges the
  `$update` item into the stored one, one level deep, so the patch carries
  just the key plus the changed fields (a changed nested object whole, even
  a `'merge'` one, a cleared field as `null`).

```atscript
export interface Order {
    // $update items: key + changed fields only
    @db.patch.strategy 'merge'
    lines: OrderLine[]
}
```

Under the default strategy a cleared field travels as the form holds it
(see [Emptied inputs](/forms/validation#emptied-inputs)): unset —
turned off with the optional toggle, or emptied on a create form or in the
technical mode — it is `undefined` and left out of the item; emptied on a
required field, or on an optional one in a business edit form, it holds
`""` or `null`, sent as is.

Unset is one value to the diff: `null`, `undefined` and a missing field are
equal at any depth, so a row field loaded as `null` that the form now holds
as `undefined` changes nothing — in keyed and unkeyed arrays alike. `""` is
a value, not unset — but a field stored unset that now holds `""` is no
change either, at any depth: an optional text emptied on a business edit
form, or typed into and emptied again. A stored `""` that the form now holds
unset is a change, sent as `null`.

A `@db.json` or `@db.encrypted` field is stored as one value, which takes no
array operations, so a changed `@db.json` or `@db.encrypted` array is sent
**whole** as a plain array (`null` when cleared) — and an array inside a
`@db.json` object is sent with the whole object. An array inside an inlined
object without `merge` is sent with its whole sub-object, like any other leaf
there.

A form type that declares a field **by reference** to a table's field
(`synonyms: Product.synonyms`) must restate `@db.json`, `@db.encrypted` and
`@db.patch.strategy` on its own field. These annotations describe the table
and do not travel through a reference (value rules such as
`@expect.array.uniqueItems` do), so without them the form does not know how
the table stores or patches the value:

- without `@db.json` / `@db.encrypted` it treats the array as a plain one and
  sends array operations, which the db refuses (for a `@db.json` array the
  db-client preflight already does, with `ARRAY_OP_ON_JSON`);
- without `@db.patch.strategy 'merge'` it sends a changed object whole and
  leaves an emptied child out, and the table, which merges, keeps that child's
  old value.

```atscript fragment
export interface ProductForm {
    @db.json
    synonyms: Product.synonyms

    @db.patch.strategy 'merge'
    details: Product.details
}
```

In an interface or type that is not a `@db.table` / `@db.view`, the compiler
warns on a field declared by reference that misses `@db.json` /
`@db.encrypted` on an array, or `@db.patch.strategy 'merge'`, when its target
carries it. On a type embedded in a table, where restating would change that
table's storage, declare the field's type directly instead.

### `$cas` needs a populated integer version

`$cas` only lifts when the baseline version is an integer (a non-empty
string on a `@db.column.version.token` field). A row loaded
without its version column, or a `null`/missing version, produces a patch
with no `$cas` — the write proceeds last-write-wins. Make sure your load
query selects the version column if you rely on OCC.

## Reference

- `buildFormDiff(def, baseline, current, opts?)` — the framework-agnostic
  engine behind all of this, exported from `@atscript/ui`. Both
  `baseline` and `current` are the wrapped `{ value: domainData }`
  container. See [API: `@atscript/ui`](/api/ui).
- `buildFormRebase` / `applyFormChanges` — the framework-agnostic 3-way
  merge behind `rebaseOnto()` (and the pure change-list applier it builds
  on), exported from `@atscript/ui`. See
  [API: `@atscript/ui`](/api/ui#form-diff-engine).
- `isPathDirty(changes, path)` — the framework-agnostic per-field dirty
  predicate behind `isDirtyPath`, exported from `@atscript/ui`. See
  [API: `@atscript/ui`](/api/ui#form-diff-engine).
- `RebaseOntoResult`, `FormFieldChange`,
  `FormDiffOptions`, `FormRebaseOptions` — types exported from the form
  package and `@atscript/ui`.

## Next steps

- [The canonical example](/forms/canonical-example) — one type-checked
  component wiring all of this to a db client: patch-only submit, `$cas`,
  `rebaseOnto()` after a version mismatch, and server field errors.
- [Edit forms with optimistic concurrency](/tables/edit-form-occ) — the
  full table edit-page wiring and version-mismatch handling.
- [atscript-db: Update & Patch](https://db.atscript.dev/api/update-patch)
  — patch ops, nested strategies, keyed-array operators.
- [atscript-db: Optimistic Concurrency](https://db.atscript.dev/api/versioning)
  — `@db.column.version`, `$cas`, schema sync.
- [Actions](/forms/actions) — declare extra buttons (Save draft, Discard)
  as phantom fields.
