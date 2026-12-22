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
import { computed, watch } from "vue";
import { DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from "reka-ui";
import { useTableContext } from "../../composables/use-table-state";
import { useAsTexts } from "@atscript/vue-form/locale";
import { extractIdentifier, identifierFieldsOf, triggerBindings } from "@atscript/ui-table";
import { createNavigateGestures } from "../../composables/state/trigger-action";
import { intentClass } from "../../composables/state/intent-class";
import { resolveRowActions } from "../../composables/state/resolve-row-actions";
import { useLazyOverlay } from "../../composables/use-lazy-overlay";
import AsActionMenuContent from "../internal/as-action-menu-content.vue";
import type { TVueTableActionInfo } from "../../types";

const props = defineProps<{
  row?: Record<string, unknown>;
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

// What the actions target: the row, identified by the `pk` prop when given
// (else `trigger` / `href` build its identifier from `identifierFields`).
const { trigger, hrefFor, onTriggerClick, onTriggerAuxClick, openNewTab } = createNavigateGestures(
  state,
  () => ({
    row: props.row,
    ids: props.pk === undefined ? undefined : [props.pk],
  }),
);

// The `…` menu mounts on its first open; until then its button renders alone.
const { open, mounted, closedTrigger, onTriggerMounted, onOpenAutoFocus, onRootUnmounted } =
  useLazyOverlay("menu");

// A row-pool slot reused by a scroll, or a refetched page, can put another row
// under this cell: an open menu closes rather than act on that row. A refetch
// of the same row (a new object, the same identifier) keeps it open.
watch(
  () => {
    if (props.pk !== undefined) return JSON.stringify(props.pk);
    const id = props.row && extractIdentifier(props.row, identifierFieldsOf(state.tableDef.value));
    return id ? JSON.stringify(Object.values(id)) : props.row;
  },
  () => {
    open.value = false;
  },
);

const view = computed(() => {
  const explicit = props.actions;
  // The shared per-row pipeline: the row's server gate + the root's
  // `:row-actions` policy (an explicit `:actions` list bypasses both).
  const resolved = explicit
    ? { default: undefined, others: explicit, rows: [], extra: [] }
    : resolveRowActions(state, props.row);
  const total =
    (resolved.default ? 1 : 0) +
    resolved.others.length +
    resolved.rows.length +
    resolved.extra.length;
  const single =
    total === 1
      ? (resolved.default ?? resolved.others[0] ?? resolved.rows[0] ?? resolved.extra[0])
      : undefined;
  const singleHref = single ? hrefFor(single) : undefined;

  return {
    total,
    default: resolved.default,
    single,
    trigger: single ? triggerBindings(single, singleHref) : undefined,
    singleLabelOnly: !!single && !single.icon,
    singleIntentClass: single ? intentClass("as-row-actions", single) : undefined,
    singleIsDefault: !!single && single === resolved.default,
    singleHref,
    menuGroups: [
      resolved.default ? [resolved.default] : [],
      resolved.others,
      resolved.rows,
      resolved.extra,
    ],
  };
});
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
        view.singleLabelOnly ? 'as-row-actions-btn-labelled' : undefined,
        view.singleIntentClass,
      ]"
      :data-default="view.singleIsDefault || undefined"
      @click.stop="onTriggerClick(view.single, view.singleHref, $event)"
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
