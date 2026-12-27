<script setup lang="ts">
import { nextTick, ref } from "vue";
import { createSelectionBanner } from "@atscript/ui-core/table";
import { useTableContext } from "../../composables/use-table-state";
import { useAsTexts } from "@atscript/vue-form/locale";

/**
 * The "select every row matching the query" strip (Gmail pattern), rendered
 * by `<AsTable>` / `<AsWindowTable>` above their body:
 *
 * - `state.selectAllOffer` (every loaded eligible row is picked) →
 *   "All {n} rows on this page are selected. Select all {total} matching";
 * - a query selection is held → "All {count} matching rows are selected.
 *   Clear selection".
 *
 * The wrapper is a polite live region that stays mounted while the table is
 * in multi-select, so both switches are announced; focus moves to the other
 * button when one replaces the other. `#selection-banner` replaces the
 * content (rendered only while the banner shows).
 */
const props = defineProps<{
  /** What "loaded" means to the renderer: a page (`<AsTable>`) or the cache (`<AsWindowTable>`). */
  scope: "page" | "loaded";
}>();

const { state } = useTableContext();
const { t } = useAsTexts();

const { kind, loadedCount, text } = createSelectionBanner(state, { scope: () => props.scope, t });

const rootRef = ref<HTMLElement | null>(null);
const btnRef = ref<HTMLButtonElement | null>(null);

/**
 * Keep keyboard focus when the banner's button is swapped — on the new
 * button, or, once the banner is gone, on the table's select-all checkbox.
 */
async function refocus(hadFocus: boolean) {
  if (!hadFocus) return;
  await nextTick();
  if (btnRef.value) {
    btnRef.value.focus();
    return;
  }
  rootRef.value
    ?.closest(".as-table-outer-wrap")
    ?.querySelector<HTMLElement>(".as-th-select [role=checkbox][tabindex]")
    ?.focus();
}

function hasFocus(): boolean {
  return !!btnRef.value && btnRef.value === document.activeElement;
}

/** Run a banner action, keeping focus on the banner's button (see `refocus`). */
function keepingFocus(fn: () => void): () => void {
  return () => {
    const focused = hasFocus();
    fn();
    void refocus(focused);
  };
}

const selectAllMatching = keepingFocus(() => state.selectAllMatching());
const clearSelection = keepingFocus(() => state.clearSelection());
</script>

<template>
  <div
    v-if="state.selectMode.value === 'multi'"
    ref="rootRef"
    role="status"
    aria-live="polite"
    :class="kind ? 'as-selection-banner' : 'as-sr-only'"
    :data-kind="kind ?? undefined"
  >
    <template v-if="kind">
      <slot
        :selection="state.selection.value"
        :can-select-all-matching="state.canSelectAllMatching.value"
        :select-all-matching="selectAllMatching"
        :clear-selection="clearSelection"
        :loaded-count="loadedCount"
      >
        <template v-if="kind === 'offer'">
          <span class="as-selection-banner-text">{{ text }}</span>
          <button
            ref="btnRef"
            type="button"
            class="as-selection-banner-btn"
            data-select-all-matching
            @click="selectAllMatching"
          >
            {{ t("UI_TABLE_SELECT_ALL_MATCHING", { count: state.totalCount.value }) }}
          </button>
        </template>
        <template v-else>
          <span class="as-selection-banner-text">{{ text }}</span>
          <button
            ref="btnRef"
            type="button"
            class="as-selection-banner-btn"
            data-clear-selection
            @click="clearSelection"
          >
            {{ t("UI_CLEAR_SELECTION") }}
          </button>
        </template>
      </slot>
    </template>
  </div>
</template>
