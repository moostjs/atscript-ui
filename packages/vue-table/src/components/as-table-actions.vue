<script setup lang="ts">
// Class extractor safelist — runtime-composed classes (template-literal
// interpolation in <AsActionMenuItem> and <AsActionMenuContent> + dynamic
// `${prefix}-intent-${intent}` variants the build-time tokenizer can't see):
//   as-table-actions-menu
//   as-table-actions-menu-item
//   as-table-actions-menu-item-icon
//   as-table-actions-menu-item-label
//   as-table-actions-menu-item-reason
//   as-table-actions-menu-separator
//   as-table-actions-intent-positive
//   as-table-actions-intent-negative
//   as-table-actions-intent-warning
//   as-table-actions-intent-primary
//   as-table-actions-intent-secondary
import { onScopeDispose, useTemplateRef } from "vue";
import { DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from "reka-ui";
import { useTableContext } from "../composables/use-table-state";
import { useAsTexts } from "@atscript/vue-form/locale";
import { createActionsToolbar } from "@atscript/ui-core/table";
import { intentClass } from "../composables/state/intent-class";
import AsActionMenuContent from "./internal/as-action-menu-content.vue";
import AsActionReason from "./internal/as-action-reason.vue";

const props = withDefaults(
  defineProps<{
    /**
     * Selection-aware level resolution. `'auto'` (default) chooses by
     * `state.selectedCount`: 0 → table; exactly 1 → row (default + others
     * come from the row group, with `actions.rows` appended after a
     * separator inside the `…` menu so bulk operations on the single
     * selection are still reachable); ≥2 → rows. Force a specific level
     * with `'table'` / `'rows'` / `'row'`.
     *
     * A query selection ("every row matching the query")
     * resolves to `'rows'` in `'auto'`: an action is enabled iff it takes a
     * query target of that many rows, others are shown disabled with the
     * reason; running one counts the matching rows and confirms first.
     */
    level?: "auto" | "table" | "rows" | "row";
  }>(),
  { level: "auto" },
);

const { state } = useTableContext();
const { t } = useAsTexts();

const toolbar = createActionsToolbar(state, { level: () => props.level, t });
onScopeDispose(toolbar.start());
const { resolved, hasAny, isRunning, triggerLabel, menuBusy, liveMessage } = toolbar;
const { trigger, hrefFor, onTriggerClick, onTriggerAuxClick, openNewTab } = toolbar;
// There while the default action is not available.
const reason = useTemplateRef("reason");
</script>

<template>
  <span v-if="hasAny" class="as-table-actions">
    <slot
      :default-action="resolved.defaultAction"
      :other-actions="resolved.otherActions"
      :trailing-row-actions="resolved.trailingRowActions"
      :level="resolved.level"
      :ids="resolved.ids"
      :target="resolved.target"
      :count="resolved.count ?? resolved.ids.length"
      :invoke="trigger"
    >
      <component
        :is="resolved.defaultTrigger.tag"
        v-if="resolved.defaultAction && resolved.defaultTrigger"
        v-bind="resolved.defaultTrigger.attrs"
        class="as-table-actions-btn"
        :class="intentClass('as-table-actions', resolved.defaultAction)"
        data-default
        :aria-label="triggerLabel(resolved.defaultAction)"
        :aria-busy="isRunning(resolved.defaultAction) ? 'true' : undefined"
        :aria-haspopup="reason ? 'menu' : undefined"
        :aria-expanded="reason?.open"
        @click="
          reason
            ? reason.toggle($event)
            : onTriggerClick(resolved.defaultAction, resolved.defaultHref, $event)
        "
        @auxclick="onTriggerAuxClick(resolved.defaultAction, resolved.defaultHref, $event)"
      >
        <slot name="button" :action="resolved.defaultAction">
          <span
            v-if="resolved.defaultAction.icon"
            :class="['as-table-actions-btn-icon', resolved.defaultAction.icon]"
            aria-hidden="true"
          />
          <span class="as-table-actions-btn-label">{{
            resolved.defaultAction.label || resolved.defaultAction.name
          }}</span>
        </slot>
      </component>
      <AsActionReason
        v-if="resolved.defaultAction?.disabledReason"
        ref="reason"
        :action="resolved.defaultAction"
        prefix="as-table-actions"
      />

      <DropdownMenuRoot
        v-if="resolved.otherActions.length > 0 || resolved.trailingRowActions.length > 0"
        :modal="false"
      >
        <DropdownMenuTrigger as-child>
          <button
            type="button"
            class="as-table-actions-more"
            :aria-label="t(menuBusy ? 'UI_TABLE_MORE_ACTIONS_RUNNING' : 'UI_TABLE_MORE_ACTIONS')"
            :title="t('UI_TABLE_MORE_ACTIONS')"
            :aria-busy="menuBusy ? 'true' : undefined"
          >
            <span class="i-as-menu" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuPortal>
          <AsActionMenuContent
            :groups="[resolved.otherActions, resolved.trailingRowActions]"
            prefix="as-table-actions"
            :href-for="hrefFor"
            @select="trigger"
            @newtab="openNewTab"
          >
            <template v-if="$slots['menu-item']" #menu-item="slotProps">
              <slot name="menu-item" :action="slotProps.action" />
            </template>
          </AsActionMenuContent>
        </DropdownMenuPortal>
      </DropdownMenuRoot>
    </slot>
    <!-- Outside the slot: it still speaks after the menu, or a custom slot's content, is gone. -->
    <span class="as-sr-only" role="status" aria-live="polite">{{ liveMessage }}</span>
  </span>
</template>
