---
outline: deep
---

# The canonical example

One complete edit form, end to end: a compiled `.as` type, its form definition,
the default type map plus one custom control, a PATCH built from the change
tracker with optimistic concurrency, a version-mismatch recovery, and server
validation errors mapped back onto the fields.

Every other forms page zooms in on one of those pieces. This page is the piece
that shows how they fit together, so you don't have to guess which plausible
combination is the real one.

:::: vue

::: tip This page is executable
The component below is type-checked and mounted by the library's test suite,
which asserts the behaviours called out along the way.
:::

::::

## 1. The type

`src/forms/ServiceTicket.as`. Nothing about the form lives in the component that
could live here instead.

```atscript
/// One row of a support desk. `version` is the optimistic-concurrency column:
/// it is never written as a normal field, only round-tripped through `$cas`.
@meta.label 'Service Ticket'
@db.table 'tickets'
@ui.form.submit.text 'Save'
export interface ServiceTicket {
    @meta.id
    @ui.form.hidden
    id: number

    @meta.label 'Subject'
    @meta.required 'Subject is required'
    subject: string

    /// Rendered by the control registered as `priority` in `components`.
    @meta.label 'Priority'
    @ui.form.component 'priority'
    priority: 'low' | 'normal' | 'high'

    @meta.label 'Notes'
    notes?: string

    @db.column.version
    version: number
}
```

Three things the rest of the page depends on:

- `@db.column.version` makes the form's patch carry `$cas` — see
  [Change tracking](/forms/change-tracking#optimistic-concurrency-cas).
- `@ui.form.component 'priority'` names a control of your own, the one you
  register under that name in the `components` map. Every other field keeps its
  default control. (`@ui.type` picks among the [built-in ones](/forms/annotations#ui-type-—-built-in-renderer-override).)
- `@ui.form.hidden` keeps `id` in the data but off the screen. The version needs
  nothing: no form has an input for it.

## 2. The component

::: vue

```vue
<script setup lang="ts">
import { ref, watch } from "vue";
import { deepClone } from "@atscript/ui";
import {
  ClientError,
  TransportError,
  VersionMismatchError,
  type Client,
} from "@atscript/db-client";
import {
  AsForm,
  createAsFormDef,
  createDefaultTypes,
  type AsFormExposed,
} from "@atscript/vue-form";
import { ServiceTicket } from "../forms/ServiceTicket.as";
import TicketPriority from "./TicketPriority.vue";

const props = defineProps<{
  /** Primary key of the row being edited. Mount with `:key="id"`: a form for each row. */
  id: number;
  /** `new Client<typeof ServiceTicket>('/api/tickets')` in an app. */
  client: Client<typeof ServiceTicket>;
}>();

// The default control of each field type, and one of our own: the one
// `@ui.form.component 'priority'` names.
const types = createDefaultTypes();
const components = { priority: TicketPriority };

// `def` describes WHAT to render; `formData` is the wrapped container
// `{ value: domainData }` with every `@meta.default` already applied.
// `mode: "edit"` — the form edits a stored row (server-stamped fields stay
// read-only and unsent; an emptied optional field holds its empty value).
const { def, formData } = createAsFormDef(ServiceTicket, undefined, { mode: "edit" });

// The template ref: what `<AsForm>` exposes (`getPatch`, `rebase`, `rebaseOnto`, …).
const asForm = ref<AsFormExposed<typeof formData> | null>(null);
const loading = ref(true);
// Server-side field errors, keyed by dotted path (`__form` = form-level banner).
const serverErrors = ref<Record<string, string>>({});
const notice = ref("");

async function load(): Promise<void> {
  loading.value = true;
  notice.value = "";
  try {
    const row = await props.client.one(props.id);
    // Fill the SAME container, whenever you like — before or after the form
    // mounts. Replacing `.value` on a CLEAN form re-baselines the change
    // tracker onto the loaded row, so the form is not born
    // dirty against the defaults `createAsFormDef` seeded.
    if (row) formData.value = row;
    else notice.value = "There is no such ticket";
    loading.value = !row;
  } catch {
    // The form stays locked: without the row there is nothing to edit.
    notice.value = "The ticket could not be loaded";
  }
}
watch(() => props.id, load, { immediate: true });

// `@submit` fires with the unwrapped domain data once the type's own
// validation passes. An edit form ignores that payload and sends the PATCH
// instead: `getPatch()` is the minimal diff against the loaded row, and it
// carries `$cas: { version }` because the type has a `@db.column.version`
// column. Nothing changed ⇒ `{}` ⇒ no request at all.
//
// The form stays open during the save, and the user may go on typing. One save
// at a time: the next patch is made against what this one has stored.
let saving = false;
async function onSubmit(): Promise<void> {
  if (saving) return;
  const form = asForm.value!;
  const patch = form.getPatch();
  if (Object.keys(patch).length === 0) {
    notice.value = "No changes";
    return;
  }
  serverErrors.value = {};
  notice.value = "";
  // The form's data as this request sends it.
  const sent = deepClone(formData);
  saving = true;
  try {
    // `getPatch()` is a runtime diff (`Record<string, unknown>`), so the client's
    // typed write signature needs a cast at this boundary.
    await props.client.update({ id: props.id, ...patch } as never);
    // Saved: what was sent is the new baseline, and what was typed since is an
    // unsaved edit, also a value typed back to what it was before the save.
    form.rebase(sent);
    // The write returns no new version, so re-read the row and fold it in: the
    // next patch then carries the new `$cas`. Without it, the next save would be
    // a 409.
    const fresh = await props.client.one(props.id);
    if (fresh) form.rebaseOnto({ value: fresh });
    notice.value = "Saved";
  } catch (e) {
    // Reading the row again can fail too.
    await onSubmitFailed(e).catch(showError);
  } finally {
    saving = false;
  }
}

async function onSubmitFailed(e: unknown): Promise<void> {
  // 409 + `kind: 'version_mismatch'` — somebody else wrote the row first.
  // Reload it and fold the fresh values UNDER the user's unsaved edits, so
  // nothing they typed is lost and the new baseline carries the new version
  // (the next `getPatch()` lifts `$cas` against it).
  if (e instanceof VersionMismatchError) {
    const fresh = await props.client.one(props.id);
    if (!fresh) {
      notice.value = "Somebody has deleted this ticket";
      return;
    }
    const { conflicts } = asForm.value!.rebaseOnto({ value: fresh }, { conflict: "ours" });
    notice.value = conflicts.length
      ? `Row changed on the server — kept your edits to: ${conflicts.join(", ")}`
      : "Row changed on the server — your edits were merged in";
    return;
  }
  showError(e);
}

function showError(e: unknown): void {
  // 400: `{ message, statusCode, errors: [{ path, message }] }`. Onto the
  // fields; an entry without a path becomes the form banner.
  const mapped: Record<string, string> = {};
  if (e instanceof ClientError) {
    for (const err of e.errors) mapped[err.path || "__form"] = err.message;
  }
  // Everything else in the banner, also when nobody answered: the user has to
  // know that the ticket is not saved.
  if (Object.keys(mapped).length === 0) {
    mapped.__form =
      e instanceof TransportError ? "No answer from the server. Try again." : (e as Error).message;
  }
  serverErrors.value = mapped;
}
</script>

<template>
  <div class="ticket-editor">
    <p v-if="notice" class="ticket-notice">{{ notice }}</p>
    <!-- No `v-if` gate: the form may mount before the row lands, and `loading` locks it. -->
    <AsForm
      ref="asForm"
      :def="def"
      :form-data="formData"
      :types="types"
      :components="components"
      :errors="serverErrors"
      :loading="loading"
      track-changes
      @submit="onSubmit"
    />
  </div>
</template>
```

:::

::: react

```tsx
import {
  ClientError,
  TransportError,
  VersionMismatchError,
  type Client,
} from "@atscript/db-client";
import { AsForm, createDefaultTypes, useAsForm, useAsFormDef } from "@atscript/react-form";
import { useEffect, useRef, useState } from "react";
import { ServiceTicket } from "../forms/ServiceTicket.as";
import { TicketPriority } from "./ticket-priority";

// The default control of each field type, and one of our own: the one
// `@ui.form.component 'priority'` names.
const types = createDefaultTypes();
const components = { priority: TicketPriority };

interface TicketEditorProps {
  /** Primary key of the row being edited. Give the component `key={id}` too. */
  id: number;
  /** `new Client<typeof ServiceTicket>("/api/tickets")`, made once in an app. */
  client: Client<typeof ServiceTicket>;
}

export function TicketEditor({ id, client }: TicketEditorProps) {
  const [row, setRow] = useState<ServiceTicket>();
  // Server-side field errors, keyed by dotted path (`__form` = form-level banner).
  const [errors, setErrors] = useState<Record<string, string>>();
  const [notice, setNotice] = useState("");
  const saving = useRef(false);

  // `mode: "edit"`: the form edits a stored row (server-stamped fields stay
  // read-only and unsent; an emptied optional field holds its empty value).
  // The row may come later: it replaces the defaults, and is what changes are
  // tracked from.
  const { def, formData } = useAsFormDef(ServiceTicket, { data: row, mode: "edit" });
  const form = useAsForm({
    def,
    formData,
    errors,
    trackChanges: true,
    loading: !row,
    onSubmit: save,
  });

  useEffect(() => {
    let current = true;
    client.one(id).then(
      (found) => {
        if (!current) return;
        if (found) setRow(found);
        else setNotice("There is no such ticket");
      },
      // The form stays locked: without the row there is nothing to edit.
      () => current && setNotice("The ticket could not be loaded"),
    );
    return () => {
      current = false;
    };
  }, [client, id]);

  // `onSubmit` is called once the type's own validation passes. An edit form
  // ignores the data it gets and sends a patch instead: `getPatch()` is the
  // minimal diff against the loaded row, and it carries `$cas: { version }`
  // because the type has a `@db.column.version` column.
  //
  // The form stays open during the save, and the user may go on typing. One save
  // at a time: the next patch is made against what this one has stored.
  async function save() {
    if (saving.current) return;
    const patch = form.getPatch();
    if (Object.keys(patch).length === 0) {
      setNotice("No changes");
      return;
    }
    setErrors(undefined);
    setNotice("");
    // The form's data as this request sends it.
    const sent = form.getState().data;
    saving.current = true;
    try {
      // `getPatch()` is a runtime diff (`Record<string, unknown>`), so the client's
      // typed write signature needs a cast at this boundary.
      await client.update({ id, ...patch } as never);
      // Saved: what was sent is the new baseline, and what was typed since is an
      // unsaved edit, also a value typed back to what it was before the save.
      form.rebase(sent);
      // The write returns no new version, so read the row again and fold it in:
      // the next patch then carries the new `$cas`. Without it, the next save
      // would be a 409.
      const fresh = await client.one(id);
      if (fresh) form.rebaseOnto(fresh);
      setNotice("Saved");
    } catch (error) {
      // Reading the row again can fail too.
      await saveFailed(error).catch(showError);
    } finally {
      saving.current = false;
    }
  }

  async function saveFailed(error: unknown) {
    // 409: somebody else wrote the row first. Put the fresh values under the
    // user's unsaved edits, so nothing they typed is lost.
    if (error instanceof VersionMismatchError) {
      const fresh = await client.one(id);
      if (!fresh) {
        setNotice("Somebody has deleted this ticket");
        return;
      }
      const { conflicts } = form.rebaseOnto(fresh, { conflict: "ours" });
      setNotice(
        conflicts.length
          ? `Row changed on the server. Kept your edits to: ${conflicts.join(", ")}`
          : "Row changed on the server. Your edits were merged in.",
      );
      return;
    }
    showError(error);
  }

  function showError(error: unknown) {
    // 400: `{ message, statusCode, errors: [{ path, message }] }`. Onto the
    // fields; an entry without a path becomes the form banner.
    const mapped: Record<string, string> = {};
    if (error instanceof ClientError) {
      for (const { path, message } of error.errors) mapped[path || "__form"] = message;
    }
    // Everything else in the banner, also when nobody answered: the user has to
    // know that the ticket is not saved.
    if (Object.keys(mapped).length === 0) {
      mapped.__form =
        error instanceof TransportError
          ? "No answer from the server. Try again."
          : (error as Error).message;
    }
    setErrors(mapped);
  }

  return (
    <div className="ticket-editor">
      {notice && <p className="ticket-notice">{notice}</p>}
      <AsForm form={form} types={types} components={components} />
    </div>
  );
}
```

:::

## 3. The custom control

The component behind `@ui.form.component 'priority'`. It receives
the whole resolved field state as props, including the
`options` that `@atscript/ui` already derived from the literal union, so the
control owns the **look** only, never the option list.

::: vue

```vue
<script setup lang="ts">
import { optKey, optLabel } from "@atscript/ui";
import { AsFieldShell, type TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps<string>>();

function pick(next: string): void {
  props.model.value = next;
  props.onBlur();
}
</script>

<template>
  <AsFieldShell v-bind="$props" field-class="ticket-priority">
    <template #default="{ inputId }">
      <div
        :id="inputId"
        class="ticket-priority-group"
        role="group"
        :aria-describedby="ariaDescribedBy"
      >
        <button
          v-for="opt in options"
          :key="optKey(opt)"
          type="button"
          class="ticket-priority-option"
          :name="name"
          :value="optKey(opt)"
          :disabled="disabled"
          :aria-pressed="model.value === optKey(opt)"
          @click="pick(optKey(opt))"
        >
          {{ optLabel(opt) }}
        </button>
      </div>
    </template>
  </AsFieldShell>
</template>
```

:::

::: react

```tsx
import { AsFieldShell, optKey, optLabel, type AsComponentProps } from "@atscript/react-form";

export function TicketPriority(props: AsComponentProps<string>) {
  const { value, options = [], onChange, onBlur, disabled, inputId } = props;
  return (
    <AsFieldShell {...props} fieldClass="ticket-priority">
      <div
        id={inputId}
        className="ticket-priority-group"
        role="group"
        aria-describedby={props.ariaDescribedBy}
      >
        {options.map((option) => (
          <button
            key={optKey(option)}
            type="button"
            className="ticket-priority-option"
            disabled={disabled}
            aria-pressed={value === optKey(option)}
            onClick={() => {
              onChange(optKey(option));
              onBlur();
            }}
          >
            {optLabel(option)}
          </button>
        ))}
      </div>
    </AsFieldShell>
  );
}
```

:::

Wrapping `AsFieldShell` inherits label, description, error, dirty marker and
`aria-describedby` wiring.

## What the example shows

### The form-data contract

::: vue

`formData` is the **wrapped** container `{ value: domainData }`. The submit
handler goes the other way and hands you the **unwrapped** domain data. See [Hello World](/forms/hello-world#how-the-three-pieces-line-up).

:::

::: react

`formData` is a container that the form edits in place: hand it on as `useAsFormDef`
returned it. Everywhere else you get and give the data itself: `data` of `useAsFormDef`,
`onSubmit`, `getState().data`, `rebase` and `rebaseOnto`.

:::

### Fill the container whenever you like

::: vue

The example mounts `<AsForm>` immediately and assigns the row into `formData`
when the fetch resolves — no `v-if` gate. Replacing the
container's `.value` on a **clean** form re-baselines the change tracker onto
the new value, so the form is not born dirty against the defaults
`createAsFormDef` seeded, and the first `getPatch()` is a real diff rather than
the whole row.

The explicit `rebase()` is still the answer for a **dirty** swap: if the user
has unsaved edits, assigning a new row keeps the old baseline (dropping their
work silently would be the wrong default), so call `asForm.value!.rebase()`
yourself — or `rebaseOnto()` to keep the edits on top of the new row.

:::

::: react

The example renders `<AsForm>` at once and gives `useAsFormDef` the row as `data`
when the request has answered. Data that arrives while the form is **clean** is
the new state to track changes from, so the form is not born dirty against the
defaults of a new form.

Later `data` with other content replaces what the form holds, edits included.
That is why the example keeps the row it loaded first in state, and folds in the
fresh ones with `rebaseOnto()`.

:::

### An unchanged submit sends nothing

`getPatch()` returns `{}` when nothing changed — and because it is empty it
carries **no `$cas` either**, so there is nothing to mistake for a write. The
example returns before touching the client. That's the whole reason to send a
patch rather than the data of the submit: a full-object write would have re-sent
every field.

### A changed submit sends the diff plus `$cas`

One edited field produces `{ subject: "…", $cas: { version: 3 } }` — no other
field, and never `version` as a normal column (it is server-managed). After the
write, `rebase(sent)` makes what was sent the baseline, and the re-read row is
folded in with `rebaseOnto()`: the form is clean again without a remount, so an
immediate second submit sends nothing, and the next edit's `$cas` carries the
version the save wrote. Without the re-read the baseline keeps the loaded
version (the write returns none), and the next save would be answered as a
version mismatch.

### What is typed during a save is kept

The form stays open while the request runs. `sent` is a copy of the form's data
from the moment of the submit, so everything typed since is an unsaved edit that
the next save sends — also a subject typed back to the one from before the save.
A submit during a save does nothing: the form is still dirty afterwards, and the
user saves again. See
[After a successful save](/forms/change-tracking#after-a-successful-save-rebase).

### Version mismatch is recoverable

A stale write rejects with `VersionMismatchError`. Reload the row — when it is
gone, say so: there is nothing left to save — and hand it to
`rebaseOnto()` with `{ conflict: "ours" }`: untouched fields adopt
the server's values, the user's edits survive, `conflicts` names the paths that
diverged, and the new baseline carries the fresh version — so the retry lifts
`$cas: { version: 4 }` automatically. Details in
[Change tracking](/forms/change-tracking#folding-in-fresh-server-data-rebaseonto).

### Server field errors land on the fields

`ClientError.errors` is the structured envelope
(`{ path, message, details? }[]`) from a 400. Map it to
`Record<path, message>` and hand it to `errors`; an entry with no path belongs
under `__form`, which renders the form-level banner. The errors auto-dismiss as
the user edits the offending field — see
[Validation](/forms/validation#external-errors).

### A save without an answer is an error too

Offline, or with the server down, the client rejects with a `TransportError`:
nobody knows whether the row was written. The example says so in the banner and
keeps the edits. The next save settles it: if the first one did get through, it
is answered as a version mismatch, and the edits are folded onto the stored row.

## Next steps

- [Change tracking](/forms/change-tracking) — the full patch / rebase / `$cas`
  reference.
- [Validation](/forms/validation) — local rules and the external-error
  lifecycle.

::: vue

- [Custom components](/forms/custom-components) — the `TAsComponentProps`
  contract in full.

:::

::: react

- [Custom components](/forms/custom-components-react) — the props of a control
  in full.

:::

- [References (FK)](/forms/references) — value-help pickers for foreign keys.
