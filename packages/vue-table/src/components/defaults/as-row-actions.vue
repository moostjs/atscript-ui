<script setup lang="ts">
// Class extractor safelist — runtime-composed classes (template-literal
// interpolation in <AsActionMenuItem> and <AsActionMenuContent> + dynamic
// `${prefix}-intent-${intent}` variants the build-time tokenizer can't see):
//   as-row-actions-menu
//   as-row-actions-menu-item
//   as-row-actions-menu-item-icon
//   as-row-actions-menu-item-label
//   as-row-actions-menu-item-reason
//   as-row-actions-menu-separator
//   as-row-actions-intent-positive
//   as-row-actions-intent-negative
//   as-row-actions-intent-warning
//   as-row-actions-intent-primary
//   as-row-actions-intent-secondary
//   as-row-actions-btn-labelled
import { onScopeDispose, useTemplateRef } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from "reka-ui";
import { useTableContext } from "../../composables/use-table-state";
import { useAsTexts } from "@atscript/vue-form/locale";
import { createRowActions } from "@atscript/ui-core/table";
import { intentClass } from "../../composables/state/intent-class";
import { useLazyOverlay } from "../../composables/use-lazy-overlay";
import AsActionMenuContent from "../internal/as-action-menu-content.vue";
import AsActionReason from "../internal/as-action-reason.vue";
import type { TVueTableActionInfo } from "../../types";

const props = defineProps<{
  row?: Record<string, unknown>;
  /** The column of the actions, as every cell gets it. */
  column?: ColumnDef;
  pk?: Record<string, unknown>;
  /**
   * Render exactly these actions, bypassing the server's action set AND the
   * root's `:row-actions` policy. For a standalone `<AsRowActions>` that must
   * show a hand-picked list; omit it inside the table so the shared policy
   * applies.
   */
  actions?: TVueTableActionInfo[];
}>();

const { state } = useTableContext();
const { t } = useAsTexts();

// The `…` menu mounts on its first open; until then its button renders alone.
const { open, mounted, closedTrigger, onTriggerMounted, onOpenAutoFocus, onRootUnmounted } =
  useLazyOverlay("menu");

// There while the only action is not available.
const reason = useTemplateRef("reason");

const rowActions = createRowActions(state, {
  row: () => props.row,
  pk: () => props.pk,
  actions: () => props.actions,
  onRowChange: () => {
    open.value = false;
    if (reason.value) reason.value.open = false;
  },
});
onScopeDispose(rowActions.start());
const { view, trigger, hrefFor, onTriggerClick, onTriggerAuxClick, openNewTab } = rowActions;
</script>

<template>
  <!-- table-layout: fixed needs a placeholder cell so column widths line up. -->
  <td v-if="view.total === 0" class="as-row-actions" />
  <td v-else-if="view.single && view.trigger" class="as-row-actions">
    <component
      :is="view.trigger.tag"
      v-bind="view.trigger.attrs"
      class="as-row-actions-btn"
      :class="[
        view.single.icon ? undefined : 'as-row-actions-btn-labelled',
        intentClass('as-row-actions', view.single),
      ]"
      :data-default="view.single === view.default || undefined"
      :aria-haspopup="reason ? 'menu' : undefined"
      :aria-expanded="reason?.open"
      @click.stop="
        reason ? reason.toggle($event) : onTriggerClick(view.single, view.singleHref, $event)
      "
      @auxclick.stop="onTriggerAuxClick(view.single, view.singleHref, $event)"
    >
      <span
        v-if="view.single.icon"
        :class="['as-row-actions-btn-icon', view.single.icon]"
        aria-hidden="true"
      />
      <span v-else class="as-row-actions-btn-label">{{
        view.single.label || view.single.name
      }}</span>
    </component>
    <AsActionReason
      v-if="view.single.disabledReason"
      ref="reason"
      :action="view.single"
      prefix="as-row-actions"
    />
  </td>
  <td v-else class="as-row-actions">
    <button
      v-if="!mounted"
      v-bind="closedTrigger"
      class="as-row-actions-btn as-row-actions-more"
      :aria-label="t('UI_TABLE_ROW_ACTIONS')"
      :title="t('UI_TABLE_ROW_ACTIONS')"
      @click.stop
    >
      <span class="as-row-actions-btn-icon i-as-menu" aria-hidden="true" />
    </button>
    <DropdownMenuRoot v-else v-model:open="open" :modal="false" @vue:unmounted="onRootUnmounted">
      <DropdownMenuTrigger as-child @vue:mounted="onTriggerMounted">
        <button
          type="button"
          class="as-row-actions-btn as-row-actions-more"
          :aria-label="t('UI_TABLE_ROW_ACTIONS')"
          :title="t('UI_TABLE_ROW_ACTIONS')"
          @click.stop
        >
          <span class="as-row-actions-btn-icon i-as-menu" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <AsActionMenuContent
          :groups="view.menuGroups"
          :default-marker="view.default"
          prefix="as-row-actions"
          :href-for="hrefFor"
          @select="trigger"
          @newtab="openNewTab"
          @open-auto-focus="onOpenAutoFocus"
        />
      </DropdownMenuPortal>
    </DropdownMenuRoot>
  </td>
</template>
