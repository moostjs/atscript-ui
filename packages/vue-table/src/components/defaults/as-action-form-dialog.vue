<script setup lang="ts">
// Class extractor safelist: the scope's class is put together below, so its literals are here:
//   as-action-form-submit-good
//   as-action-form-submit-warn
//   as-action-form-submit-error
//   as-action-form-submit-primary
//   as-action-form-submit-secondary
//   as-action-form-submit-neutral
import { computed, onScopeDispose, ref, useId, watch } from "vue";
import { focusFirstField } from "@atscript/ui-core/form";
import { createChipRow } from "@atscript/ui-core/table";
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from "reka-ui";
import { AsForm, createDefaultTypes } from "@atscript/vue-form";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useTableContext } from "../../composables/use-table-state";

const { state, formTypes, formComponents } = useTableContext();
const { t } = useAsTexts();

const open = computed({
  get: () => state.actionFormRequest.value !== null,
  set: (v: boolean) => {
    if (!v) state.dismissActionForm();
  },
});

// The table loads the form (`state.actionForm`) for the RETAINED request, not
// the live one: `actionFormRequest` is nulled the instant the user submits or
// cancels, but Reka keeps the content mounted until its exit animation ends.
// `releaseActionForm`, bound to the content's `after-leave`, lets it go.
const form = state.actionForm;

const resolvedTypes = formTypes ?? createDefaultTypes();

const formId = `as-action-form-${useId()}`;

const submitClass = computed(() =>
  form.value?.scope ? `as-action-form-submit-${form.value.scope}` : undefined,
);

const idsRef = ref<HTMLElement | null>(null);
const measureRef = ref<HTMLElement | null>(null);
// The targeted rows as the table names them (a labelled row:
// `Dune (3f2a9c1e-7b4d-4e2a-9f10-6c8b2d4e1a05)`).
const chips = createChipRow({
  texts: () => form.value?.identifierTexts ?? [],
  row: idsRef,
  measure: measureRef,
});
onScopeDispose(chips.start());
const { measured, visible, hiddenCount } = chips;

// The first field has the focus, not the close button. A form that takes a moment to load gets it
// then, unless the user has gone elsewhere: until then the dialog itself has it.
let dialog: HTMLElement | undefined;
function onOpenAutoFocus(event: Event) {
  event.preventDefault();
  dialog = event.currentTarget as HTMLElement;
  dialog.focus({ preventScroll: true });
  focusFirstField(dialog);
}
watch(
  () => form.value?.def,
  (def) => def && focusFirstField(dialog),
  { flush: "post" },
);

function onSubmit(payload: unknown) {
  state.acceptActionForm(payload);
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="as-action-form-overlay" />
      <DialogContent
        class="as-action-form-content"
        @open-auto-focus="onOpenAutoFocus"
        @after-leave="state.releaseActionForm()"
      >
        <template v-if="form">
          <header class="as-action-form-header">
            <DialogTitle class="as-action-form-title">{{ form.title }}</DialogTitle>
            <div ref="idsRef" class="as-action-form-ids">
              <span v-for="(id, idx) in visible" :key="idx" class="as-action-form-id">{{
                id
              }}</span>
              <span v-if="hiddenCount > 0" class="as-action-form-id-more">{{
                t("UI_ACTION_MORE_IDS", { count: hiddenCount })
              }}</span>
            </div>
            <div
              v-if="measured.length > 1"
              ref="measureRef"
              class="as-action-form-ids-measure"
              aria-hidden="true"
            >
              <span
                v-for="(id, idx) in measured"
                :key="idx"
                data-id-chip
                class="as-action-form-id"
                >{{ id }}</span
              >
              <span data-id-more class="as-action-form-id-more">{{
                t("UI_ACTION_MORE_IDS", { count: form.identifierTexts.length })
              }}</span>
            </div>
            <DialogClose type="button" class="as-action-form-close" :aria-label="t('UI_CLOSE')">
              <span class="i-as-close" aria-hidden="true" />
            </DialogClose>
          </header>
          <div class="as-action-form-body">
            <!-- Always rendered: Reka warns and leaves
                 `aria-describedby="undefined"` on the surface when the action
                 declares no description, so the fallback copy is kept
                 screen-reader-only. -->
            <DialogDescription
              :class="form.request.action.description ? 'as-action-form-description' : 'as-sr-only'"
              >{{
                form.request.action.description ||
                t("UI_ACTION_PROVIDE_INPUT", { action: form.title })
              }}</DialogDescription
            >
            <p v-if="form.loading" class="as-action-form-status">
              {{ t("UI_ACTION_LOADING_FORM") }}
            </p>
            <p v-else-if="form.error" class="as-action-form-error">{{ form.error }}</p>
            <AsForm
              v-else-if="form.def && form.data"
              :id="formId"
              :def="form.def"
              :form-data="form.data"
              :errors="form.errors"
              :loading="form.busy"
              :types="resolvedTypes"
              :components="formComponents"
              hide-root-title
              hide-submit
              @submit="onSubmit"
            />
          </div>
          <footer v-if="form.def" class="as-action-form-footer">
            <button type="button" class="as-action-form-cancel" @click="state.dismissActionForm()">
              {{ t("UI_CANCEL") }}
            </button>
            <button
              type="submit"
              :form="formId"
              class="as-action-form-submit"
              :class="submitClass"
              :disabled="form.busy"
            >
              {{ form.submitText }}
            </button>
          </footer>
        </template>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
