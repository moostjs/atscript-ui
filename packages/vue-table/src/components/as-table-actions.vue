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
import { computed, ref, watch } from "vue";
import { DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from "reka-ui";
import { useTableContext } from "../composables/use-table-state";
import { useAsTexts } from "@atscript/vue-form/locale";
import {
  applyGate,
  applyRowsGate,
  ariaLabelFor,
  queryTargetGate,
  triggerBindings,
} from "@atscript/ui-table";
import {
  createNavigateGestures,
  selectionTarget,
  targetIdentifiers,
} from "../composables/state/trigger-action";
import { intentClass } from "../composables/state/intent-class";
import { resolveRowActions } from "../composables/state/resolve-row-actions";
import AsActionMenuContent from "./internal/as-action-menu-content.vue";
import type { ActionSelectionTarget, TVueTableActionInfo } from "../types";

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

interface Resolved {
  defaultAction: TVueTableActionInfo | undefined;
  otherActions: TVueTableActionInfo[];
  /**
   * Cross-bucket actions appended after a `<DropdownMenuSeparator>` when
   * exactly one row is selected in `level="auto"`. Carries `actions.rows`
   * so bulk operations on the single selection stay reachable while the
   * primary CTA / others come from the row bucket. Empty otherwise.
   */
  trailingRowActions: TVueTableActionInfo[];
  level: "table" | "rows" | "row";
  ids: Record<string, unknown>[];
  /** A query selection's target (`ids` is empty then). */
  target?: ActionSelectionTarget;
  /** Rows a query selection covers. */
  count?: number;
  /**
   * The row the `'row'` level resolved to — forwarded to `invoke` so a
   * client-only action's `onInvoke(row, pk)` and `href(row)` see it.
   */
  row?: Record<string, unknown>;
}

// Promote a sole non-default entry into `defaultAction` so it renders as a
// labelled button rather than hiding alone behind a `…` dropdown.
function collapseSingle(r: Resolved): Resolved {
  if (r.defaultAction !== undefined) return r;
  const total = r.otherActions.length + r.trailingRowActions.length;
  if (total !== 1) return r;
  const [only] = r.otherActions.length === 1 ? r.otherActions : r.trailingRowActions;
  return { ...r, defaultAction: only, otherActions: [], trailingRowActions: [] };
}

function resolveLevel(
  explicit: typeof props.level,
  selectedCount: number,
  querySelection: boolean,
): "table" | "rows" | "row" {
  if (explicit !== "auto") return explicit;
  if (selectedCount === 0) return "table";
  if (querySelection) return "rows";
  if (selectedCount === 1) return "row";
  return "rows";
}

const resolved = computed(() => {
  const r = resolveBuckets();
  const defaultHref = r.defaultAction
    ? state.actions.href(r.defaultAction, { ids: r.ids, row: r.row })
    : undefined;
  return {
    ...r,
    defaultHref,
    defaultTrigger: r.defaultAction ? triggerBindings(r.defaultAction, defaultHref) : undefined,
  };
});

function resolveBuckets(): Resolved {
  const selectedCount = state.selectedCount.value;
  const explicit = props.level;
  const query = state.querySelection.value;
  const effectiveLevel = resolveLevel(explicit, selectedCount, query !== null);

  if (query && effectiveLevel === "rows") {
    // Every row matching the query: no loaded-row union gate (a sample
    // cannot speak for the rest — the server gates every row at run time).
    const gated = applyGate(
      { default: state.actions.default.rows, others: state.actions.others.rows, rows: [] },
      queryTargetGate(selectedCount, t),
    );
    return collapseSingle({
      defaultAction: gated.default,
      otherActions: gated.others,
      trailingRowActions: [],
      level: "rows",
      ids: [],
      target: selectionTarget(state).target,
      count: selectedCount,
    });
  }

  if (effectiveLevel === "table") {
    return collapseSingle({
      defaultAction: state.actions.default.table,
      otherActions: state.actions.others.table,
      trailingRowActions: [],
      level: "table",
      ids: [],
    });
  }
  if (effectiveLevel === "row") {
    // The one selected row (a scalar `rowValueFn` value resolved back to its
    // loaded row, so the gate applies), else the active row — via
    // `state.getActiveRow()`, read in the right index space for the nav mode.
    const fromSelection = explicit === "auto" && selectedCount === 1;
    const active = fromSelection ? undefined : state.getActiveRow();
    const { row, ids = [] } = fromSelection
      ? selectionTarget(state)
      : { row: active, ids: targetIdentifiers(state, { row: active }) };
    // The same per-row pipeline as the row-actions cell (the row's `$actions`
    // gate + the per-screen policy) — without it, the toolbar would surface
    // row actions the server has just disabled for that row, or ones the
    // screen excluded or relabelled. Auto + 1 also surfaces bulk actions in
    // the trailing menu so e.g. "Suspend selected" stays reachable while the
    // row default renders as the CTA.
    const resolved = resolveRowActions(state, row, {
      withRows: fromSelection,
    });
    return collapseSingle({
      defaultAction: resolved.default,
      // Keep the source reference when there is nothing to append — consumers
      // compare array identity.
      otherActions:
        resolved.extra.length > 0 ? [...resolved.others, ...resolved.extra] : resolved.others,
      trailingRowActions: resolved.rows,
      level: "row",
      ids,
      row,
    });
  }
  // Bulk gate = UNION of the LOADED selected rows' `$actions` (enabled when
  // ≥1 of them allows it); the server still checks every row at invoke. A
  // selected value whose row is not loaded has no verdict here: it can never
  // enable an action on its own, and a selection with no loaded row at all
  // is not gated (see `rowsActionGate`).
  const filtered = applyRowsGate(
    {
      default: state.actions.default.rows,
      others: state.actions.others.rows,
      rows: [],
    },
    state.selectedRowObjects.value,
  );
  return collapseSingle({
    defaultAction: filtered.default,
    otherActions: filtered.others,
    trailingRowActions: [],
    level: "rows",
    ids: selectionTarget(state).ids ?? [],
  });
}

const hasAny = computed(
  () =>
    resolved.value.defaultAction !== undefined ||
    resolved.value.otherActions.length > 0 ||
    resolved.value.trailingRowActions.length > 0,
);

// What the toolbar's actions target: the resolved ids (or query target) and row.
const { trigger, hrefFor, onTriggerClick, onTriggerAuxClick, openNewTab } = createNavigateGestures(
  state,
  () => ({
    ids: resolved.value.ids,
    row: resolved.value.row,
    target: resolved.value.target,
  }),
);

// ── Progress feedback ──────────────────────────────────────────────────────
//
// `state.actions.invoking` holds the names of the in-flight invocations. For
// screen readers a running control has `aria-busy` and says so in its
// ACCESSIBLE name (the visible label is untouched), and one polite live
// region narrates start and settle. The region lives outside the default
// slot so it keeps announcing after the `…` menu — and any custom slot
// content — is gone.
const running = computed(() => state.actions.invoking.value);

function isRunning(action: TVueTableActionInfo | undefined): boolean {
  return action !== undefined && running.value.has(action.name);
}

/** Accessible name for a trigger, suffixed while its action is in flight. */
function triggerLabel(action: TVueTableActionInfo): string {
  const label = ariaLabelFor(action);
  return isRunning(action) ? t("UI_ACTION_RUNNING", { action: label }) : label;
}

const menuBusy = computed(
  () =>
    resolved.value.otherActions.some((a) => isRunning(a)) ||
    resolved.value.trailingRowActions.some((a) => isRunning(a)),
);

const liveMessage = ref("");

// Labels are captured when an action STARTS: by the time it settles the
// toolbar may have resolved a different level (a bulk action clears the
// selection), so re-deriving the label at the end can come up empty.
const startedLabels = new Map<string, string>();

function labelOfName(name: string): string {
  const cached = startedLabels.get(name);
  if (cached !== undefined) return cached;
  for (const bucket of [state.actions.table, state.actions.row, state.actions.rows]) {
    for (const a of bucket) if (a.name === name) return ariaLabelFor(a);
  }
  return name;
}

watch(running, (next, prev) => {
  const before = prev ?? new Set<string>();
  for (const name of next) {
    if (before.has(name)) continue;
    const label = labelOfName(name);
    startedLabels.set(name, label);
    liveMessage.value = t("UI_ACTION_RUNNING", { action: label });
  }
  for (const name of before) {
    if (next.has(name)) continue;
    const label = labelOfName(name);
    startedLabels.delete(name);
    const ok = state.actions.lastResult.value.get(name)?.ok;
    liveMessage.value = t(ok ? "UI_ACTION_FINISHED" : "UI_ACTION_FAILED", { action: label });
  }
});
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
        @click="onTriggerClick(resolved.defaultAction, resolved.defaultHref, $event)"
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
    <span class="as-sr-only" role="status" aria-live="polite">{{ liveMessage }}</span>
  </span>
</template>
