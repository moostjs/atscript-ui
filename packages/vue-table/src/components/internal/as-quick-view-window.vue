<script setup lang="ts">
import { computed, ref, useId } from "vue";
import type { QuickViewContent } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useAsQuickView, useAsQuickViewWindow } from "../../composables/use-as-quick-view";
import AsFacts from "../as-facts.vue";

// The window of one record, on the page for as long as it is open.
const props = defineProps<{ view: QuickViewContent }>();
defineSlots<{
  content?: (view: QuickViewContent) => unknown;
  footer?: (view: QuickViewContent) => unknown;
}>();

const quickView = useAsQuickView();
const { t } = useAsTexts();
const titleId = useId();
const el = ref<HTMLDialogElement | null>(null);
useAsQuickViewWindow(el);

const isGone = computed(() => props.view.phase === "none" || props.view.phase === "failed");
const hasFooter = computed(() => props.view.phase === "ready");

function retry() {
  // The button goes; the window keeps the focus.
  el.value?.focus({ preventScroll: true });
  quickView.retry();
}
</script>

<template>
  <dialog
    ref="el"
    class="as-quick-view"
    popover="manual"
    tabindex="-1"
    :aria-labelledby="titleId"
    @click.stop
    @dblclick.stop
  >
    <div class="as-quick-view-head">
      <h2 :id="titleId" class="as-quick-view-title">{{ view.title }}</h2>
      <p v-if="view.description !== undefined" class="as-quick-view-description">
        <span v-if="view.description === null && view.phase === 'loading'" class="as-facts-bar" />
        <template v-else>{{ view.description ?? "\u00a0" }}</template>
      </p>
      <button
        type="button"
        class="as-close-btn as-quick-view-close"
        :aria-label="t('UI_CLOSE')"
        @click="quickView.close()"
      >
        <span class="i-as-close" aria-hidden="true" />
      </button>
    </div>
    <div v-if="!isGone && (view.facts.length > 0 || $slots.content)" class="as-quick-view-body">
      <slot name="content" v-bind="view">
        <AsFacts :facts="view.facts" :loading="view.phase === 'loading'" />
      </slot>
    </div>
    <div role="status">
      <span v-if="view.phase === 'loading'" class="as-sr-only">{{
        t("UI_TABLE_QUICK_VIEW_LOADING")
      }}</span>
      <div v-else-if="isGone" class="as-quick-view-body as-quick-view-note">
        <template v-if="view.phase === 'none'">{{ t("UI_TABLE_QUICK_VIEW_NONE") }}</template>
        <template v-else>
          <span class="i-as-warning as-analytical-table-note-icon" aria-hidden="true" />
          <span class="as-analytical-table-note-text">{{ t("UI_TABLE_QUICK_VIEW_FAILED") }}</span>
          <button type="button" class="as-analytical-table-note-btn" @click="retry">
            {{ t("UI_GROUP_TRY_AGAIN") }}
          </button>
        </template>
      </div>
    </div>
    <div v-if="view.link || (hasFooter && $slots.footer)" class="as-quick-view-foot">
      <a
        v-if="view.link"
        class="as-quick-view-link"
        :href="view.link.href"
        @click="quickView.onLinkClick($event)"
        >{{ view.link.text }}</a
      >
      <slot v-if="hasFooter" name="footer" v-bind="view" />
    </div>
  </dialog>
</template>
