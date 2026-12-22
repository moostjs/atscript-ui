<script setup lang="ts">
import { computed, ref, useId, watch } from "vue";
import { useResizeObserver } from "@vueuse/core";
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

// `recomputeFit` breaks at the first overflow, so measure at most 50 chips — a
// 1000-row bulk action would otherwise render 950 hidden chips that are never
// visible. `idTotal` keeps the real count for "+N more".
const MEASURE_CAP = 50;

const formId = `as-action-form-${useId()}`;

// The targeted rows as the table names them (a labelled row:
// `Dune (3f2a9c1e-7b4d-4e2a-9f10-6c8b2d4e1a05)`): the first `MEASURE_CAP` to
// measure, and `total` for "+N more".
const chips = computed(() => {
  const texts = form.value?.identifierTexts ?? [];
  const all = texts.length > MEASURE_CAP ? texts.slice(0, MEASURE_CAP) : texts;
  return { all, total: texts.length };
});
const submitClass = computed(() =>
  form.value?.scope ? `as-action-form-submit-${form.value.scope}` : undefined,
);

const idsRef = ref<HTMLElement | null>(null);
const measureRef = ref<HTMLElement | null>(null);
const visibleIdsCount = ref(0);

function recomputeFit() {
  const len = chips.value.all.length;
  if (len <= 1) {
    if (visibleIdsCount.value !== len) visibleIdsCount.value = len;
    return;
  }
  const container = idsRef.value;
  const measure = measureRef.value;
  if (!container || !measure) return;
  const containerWidth = container.clientWidth;
  const chipEls = measure.querySelectorAll<HTMLElement>("[data-id-chip]");
  const moreEl = measure.querySelector<HTMLElement>("[data-id-more]");
  const moreWidth = moreEl?.offsetWidth ?? 0;
  const styles = window.getComputedStyle(measure);
  const gap = Number.parseFloat(styles.columnGap || styles.gap || "0") || 0;

  let used = 0;
  let count = 0;
  for (let i = 0; i < chipEls.length; i++) {
    const chipWidth = chipEls[i]!.offsetWidth;
    const sep = i === 0 ? 0 : gap;
    const next = used + sep + chipWidth;
    const isLast = i === chipEls.length - 1;
    const reserve = isLast ? 0 : gap + moreWidth;
    if (next + reserve > containerWidth) break;
    used = next;
    count++;
  }
  if (count !== visibleIdsCount.value) visibleIdsCount.value = count;
}

useResizeObserver(idsRef, recomputeFit);
watch(() => chips.value.all, recomputeFit, { flush: "post" });

function onSubmit(payload: unknown) {
  state.acceptActionForm(payload);
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="as-action-form-overlay" />
      <DialogContent class="as-action-form-content" @after-leave="state.releaseActionForm()">
        <template v-if="form">
          <header class="as-action-form-header">
            <DialogTitle class="as-action-form-title">{{ form.title }}</DialogTitle>
            <div ref="idsRef" class="as-action-form-ids">
              <span
                v-for="(id, idx) in chips.all.slice(0, visibleIdsCount)"
                :key="idx"
                class="as-action-form-id"
                >{{ id }}</span
              >
              <span v-if="chips.total - visibleIdsCount > 0" class="as-action-form-id-more">{{
                t("UI_ACTION_MORE_IDS", { count: chips.total - visibleIdsCount })
              }}</span>
            </div>
            <div
              v-if="chips.all.length > 1"
              ref="measureRef"
              class="as-action-form-ids-measure"
              aria-hidden="true"
            >
              <span
                v-for="(id, idx) in chips.all"
                :key="idx"
                data-id-chip
                class="as-action-form-id"
                >{{ id }}</span
              >
              <span data-id-more class="as-action-form-id-more">{{
                t("UI_ACTION_MORE_IDS", { count: chips.total })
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
