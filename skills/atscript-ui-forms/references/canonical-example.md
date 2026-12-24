# canonical-example

ONE complete edit form wired to a db client: compiled `.as` type →
`createAsFormDef` → `<AsForm track-changes>` → `getPatch()` PATCH with `$cas`,
`VersionMismatchError` recovery via `rebaseOnto()`, a 400 validation envelope
mapped onto fields, a save without an answer shown in the banner, and one custom
control registered through `components`. Copy this
when asked "wire a form to the db client", "OCC form example", or "show server
field errors on the fields".

The component below is mounted by the library's test suite — every claim here
is an assertion there.

## Contents

- [The type](#the-type)
- [The component](#the-component)
- [The custom control](#the-custom-control)
- [Invariants](#invariants)
- [See also](#see-also)

## The type

```atscript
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

## The component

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

// Mount with `:key="id"`: a form for each row.
const props = defineProps<{ id: number; client: Client<typeof ServiceTicket> }>();

const types = createDefaultTypes();
// The control `@ui.form.component 'priority'` names.
const components = { priority: TicketPriority };
// `formData` is the WRAPPED container `{ value: domainData }`.
const { def, formData } = createAsFormDef(ServiceTicket, undefined, { mode: "edit" });

// `AsForm` is generic: type the template ref with `AsFormExposed`,
// never `InstanceType<typeof AsForm>` (does not compile).
const asForm = ref<AsFormExposed<typeof formData> | null>(null);
const loading = ref(true);
const serverErrors = ref<Record<string, string>>({});
const notice = ref("");

async function load(): Promise<void> {
  loading.value = true;
  notice.value = "";
  try {
    const row = await props.client.one(props.id);
    // Fill the SAME container whenever you like — a CLEAN swap re-baselines
    // the tracker onto the loaded row, no `v-if` gate needed.
    if (row) formData.value = row;
    else notice.value = "There is no such ticket";
    loading.value = !row;
  } catch {
    // The form stays locked: without the row there is nothing to edit.
    notice.value = "The ticket could not be loaded";
  }
}
watch(() => props.id, load, { immediate: true });

let saving = false; // one save at a time; the user may type on meanwhile
async function onSubmit(): Promise<void> {
  if (saving) return;
  const form = asForm.value!;
  const patch = form.getPatch(); // minimal diff + `$cas`
  if (Object.keys(patch).length === 0) {
    notice.value = "No changes"; // nothing changed ⇒ NO request at all
    return;
  }
  serverErrors.value = {};
  notice.value = "";
  const sent = deepClone(formData); // the container, as this request sends it
  saving = true;
  try {
    // getPatch() is a runtime diff — cast at the typed client boundary.
    await props.client.update({ id: props.id, ...patch } as never);
    // What was sent is the baseline: whatever was typed since is an unsaved
    // edit, also a value typed back to the one from before the save.
    form.rebase(sent);
    // The write returns no new version: re-read and fold in, else the next save
    // is a 409.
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
  if (e instanceof VersionMismatchError) {
    // Somebody wrote first: reload and fold upstream UNDER the local edits.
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
    <p v-if="notice">{{ notice }}</p>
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

## The custom control

`@ui.form.component` names it, `:components` registers it (`@ui.type` takes
built-in ids only). The control receives the resolved field state (`TAsComponentProps<T>`) including the
`options` derived from the literal union — it owns the look only.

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
      <div :id="inputId" role="group" :aria-describedby="ariaDescribedBy">
        <button
          v-for="opt in options"
          :key="optKey(opt)"
          type="button"
          class="ticket-priority-option"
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

## Invariants

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `createAsFormDef(type)` → `{ def, formData }`; `formData` is `{ value: domainData }` (what `:form-data` expects). `@submit` / `@action` / `@change` emit the **unwrapped** domain data, typed as the model (`TAsFormValue<typeof formData>`), so `save(p: Product)` binds as `@submit="save"`. Navigation fields the form leaves out (`@db.rel.*` without `@ui.form.*`) are absent from the `submit` payload.                                                                                                                 |
| 2   | Fill the container whenever you like: replacing `formData.value` on a CLEAN form re-baselines the tracker onto the new value, so a form mounted before the row lands is not born dirty. A DIRTY swap keeps the old baseline — call `rebase()` (drop the edits) or `rebaseOnto()` (keep them) yourself.                                                                                                                                                                                                                        |
| 3   | An unchanged submit yields `getPatch() === {}` — and an empty patch carries **no `$cas`**. Return before calling the client: send nothing.                                                                                                                                                                                                                                                                                                                                                                                    |
| 4   | A changed submit sends only the diff plus `$cas: { version }`; the `@db.column.version` column is never sent as a normal field. After the write, `rebase(sent)`, then re-read the row and `rebaseOnto({ value: fresh })`: the form is clean (the next submit sends nothing) and the next `$cas` carries the version the save wrote. In this order: text typed during the save stays an unsaved edit, also when it equals the value from before the save. A submit during a save is ignored; the form is still dirty after it. |
| 5   | `VersionMismatchError` (409) → reload + `rebaseOnto({ value: fresh }, { conflict: 'ours' })`: local edits survive, `conflicts` lists diverged paths, and the retry lifts the FRESH `$cas` automatically.                                                                                                                                                                                                                                                                                                                      |
| 6   | `ClientError.errors` is `{ path, message, details? }[]`. Map to `Record<path, message>` for `:errors`; a pathless entry goes under `__form` (the banner). External errors auto-dismiss on edit.                                                                                                                                                                                                                                                                                                                               |
| 7   | No answer (offline, server down) = `TransportError`, not a `ClientError`: show it (`__form`), never rethrow into nothing. The write may have been stored: keep the edits, the next save is then a version mismatch and rule 5 settles it.                                                                                                                                                                                                                                                                                     |

## See also

- [form-change-tracking.md](form-change-tracking.md) — the full patch / dirty /
  rebase surface.
- [customization.md](customization.md) — `TAsComponentProps` and the override
  tiers.
- [forms.md](forms.md) — validation and the external-error lifecycle.
- Docs: https://ui.atscript.dev/forms/canonical-example
