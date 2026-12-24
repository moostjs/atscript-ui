<!--
  THE canonical form example. Kept here (and type-checked + mounted by
  `src/__tests__/canonical-form.spec.ts`) so the copy in
  `docs/forms/canonical-example.md` can never drift from something that runs.

  Covers, in one component:
    - a compiled `.as` import → `createAsFormDef(type)` → `{ def, formData }`,
      where `formData` is the WRAPPED container `{ value: domainData }`,
    - `createDefaultTypes()` plus ONE control of our own, by `@ui.form.component`,
    - change tracking → `getPatch()` (PATCH body) with the `$cas`
      optimistic-concurrency sibling, and "unchanged ⇒ no request at all",
    - fetch-then-fill: the row is assigned into the wrapped container after the
      form has mounted, and the clean swap re-baselines the tracker,
    - `VersionMismatchError` → reload + `rebaseOnto()` (keep local edits),
    - a server 400 validation envelope mapped onto fields via `:errors`,
    - a save without an answer (offline) in the form's banner.

  Only the imports differ from the documented version: inside the repo they
  point at the sources instead of `@atscript/vue-form`.
-->
<script setup lang="ts">
import { ref, watch } from "vue";
import { deepClone } from "@atscript/ui";
import {
  ClientError,
  TransportError,
  VersionMismatchError,
  type Client,
} from "@atscript/db-client";
import AsForm from "../../components/as-form.vue";
import type { AsFormExposed } from "../../components/types";
import { createAsFormDef } from "@atscript/ui-core/form";
import { createDefaultTypes } from "../../composables/create-default-types";
import { ServiceTicket } from "./canonical-ticket.as";
import TicketPriority from "./canonical-priority.vue";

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
// read-only and unsent).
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
    // tracker onto the loaded row (since 0.1.134), so the form is not born
    // dirty against the defaults `createAsFormDef` seeded. Only a swap on a
    // DIRTY form keeps the old baseline; that one needs an explicit
    // `rebase()` / `rebaseOnto()`.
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
