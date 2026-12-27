<script lang="ts">
// `$attrs` are forwarded to EVERY filter field (the behaviour before this
// component grew a root element), so Vue's auto-inherit must stay off or the
// wrapper would swallow them.
export default { inheritAttrs: false };
</script>

<script setup lang="ts">
import { computed, onMounted, onScopeDispose, useId, useTemplateRef, watch } from "vue";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import type { ColumnDef } from "@atscript/ui";
import { filterExprKey } from "@atscript/ui-table";
import { createFilterBar, createFilterFold, type FilterSummaryItem } from "@atscript/ui-core/table";
import { useFilterSummary } from "../composables/use-filter-summary";
import { useTableContext } from "../composables/use-table-state";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useTableComponent } from "../composables/use-table-component";
import AsFilterField from "./defaults/as-filter-field.vue";
import AsResidualFilter from "./defaults/as-residual-filter.vue";
import AsFilterFields from "./internal/as-filter-fields";

const props = withDefaults(
  defineProps<{
    filterFields?: string[];
    /**
     * Hard cap on how many filter fields render inline. Deterministic and
     * count-based — this component never measures the toolbar. Width-driven
     * responsiveness stays with the host, which already knows its own
     * breakpoints and can feed a shorter `filterFields` list (or a smaller
     * `maxVisible`).
     *
     * Omitted (the default) → every field renders inline.
     */
    maxVisible?: number;
    /**
     * What happens to the fields past `maxVisible`:
     * - `'popover'` (the default whenever `maxVisible` is set) — they move into
     *   a popover behind a "More filters" trigger, which badges the number of
     *   ACTIVE hidden filters so nothing silently narrows the table from
     *   off-screen.
     * - `'none'` — they are not rendered at all. Pick this only when the host
     *   surfaces them elsewhere (e.g. its own filter dialog); an active filter
     *   on a dropped field still applies to the query.
     *
     * Ignored when `maxVisible` is omitted.
     */
    overflow?: "popover" | "none";
    /**
     * Render the table's residual filter conditions (`state.residualFilters`)
     * as "custom filter" chips after the fields. Default `true`. They always
     * render inline — never moved into the overflow popover — because a hidden
     * condition that narrows the table is exactly what they exist to show.
     * Pass `false` to place them yourself (e.g. with `<AsResidualFilter>`).
     */
    residual?: boolean;
    /**
     * The bar can be folded to one line that says what filters the table: "2 filters · Country DE ·
     * Sold at this year". A button before the fields folds and opens it. It starts folded below
     * 640 px and open above; what the user chose is not kept. The bar then also shows a field that
     * filters the table and is not in `filterFields`.
     */
    fold?: boolean;
    /** With `fold`: the page decides whether it is folded, `v-model:folded`. */
    folded?: boolean;
  }>(),
  // Vue casts an absent boolean prop to `false`; the chips are on by default.
  { residual: true, folded: undefined },
);

/**
 * Open state of the overflow popover — `v-model:overflow-open` to drive or
 * observe it (e.g. close it before the host opens its own dialog). Unbound →
 * the popover keeps its own state.
 */
const overflowOpen = defineModel<boolean>("overflowOpen", { default: false });

const emit = defineEmits<{
  /** The button was pressed. */
  (e: "update:folded", folded: boolean): void;
  /**
   * The overflow popover is about to focus its first field. Cancellable —
   * `event.preventDefault()` keeps focus where it is.
   */
  (e: "overflow-open-auto-focus", event: Event): void;
  /**
   * The overflow popover closed and is about to return focus to its trigger.
   * Cancellable — `event.preventDefault()` to focus something else.
   */
  (e: "overflow-close-auto-focus", event: Event): void;
}>();

defineSlots<{
  /**
   * With `fold`: replaces what is in the button. `text`: "2 filters"; `items`: the filters in words;
   * `folded` is `undefined` until the page runs in the browser.
   */
  "fold-trigger"?: (props: {
    text: string;
    count: number;
    items: FilterSummaryItem[];
    folded: boolean | undefined;
  }) => unknown;
  /**
   * Replaces the overflow trigger. Render ONE focusable element (a `<button>`
   * or a component that forwards attrs): the popover merges its ARIA
   * attributes, ref and click handler onto it. `activeCount` = active filters
   * among the overflowed fields.
   */
  "overflow-trigger"?: (props: { activeCount: number; open: boolean }) => unknown;
  /**
   * Replaces the popover body. `columns` = the overflowed fields' columns,
   * `close()` closes the popover.
   */
  overflow?: (props: { columns: ColumnDef[]; close: () => void }) => unknown;
}>();

// Workaround for reka-ui 2.9.8 `PopoverContentNonModal`: with a
// `@close-auto-focus` listener bound it emits `closeAutoFocus` twice for one
// event (its own handler plus the one `useForwardPropsEmits` forwards).
// Forward each event once; drop this when reka emits it once.
let lastClose: Event | null = null;
function onCloseAutoFocus(event: Event): void {
  if (event === lastClose) return;
  lastClose = event;
  emit("overflow-close-auto-focus", event);
}

function closeOverflow(): void {
  overflowOpen.value = false;
}

const { state } = useTableContext();
const { t } = useAsTexts();
// Static skin-slot resolution — `controls.filterField ?? AsFilterField`.
const FilterField = useTableComponent("filterField", AsFilterField);
const ResidualFilter = useTableComponent("residualFilter", AsResidualFilter);

const {
  visible,
  overflow: overflowColumns,
  activeOverflowCount,
} = createFilterBar(state, {
  fields: () => props.filterFields,
  maxVisible: () => props.maxVisible,
  // With `overflow="none"` the page shows it elsewhere.
  withActive: () => props.fold && props.overflow !== "none",
});

const { items, count, text, label } = useFilterSummary();
const foldButton = useTemplateRef<HTMLElement>("foldButton");
const fieldsBox = useTemplateRef<HTMLElement>("fields");
const {
  fold: foldState,
  toggle,
  start,
} = createFilterFold({
  folded: () => props.folded,
  onChange: (folded) => emit("update:folded", folded),
  button: foldButton,
  fields: fieldsBox,
});
let stopFold: (() => void) | undefined;
onMounted(() => {
  stopFold = start();
});
onScopeDispose(() => stopFold?.());
const folded = computed(() =>
  foldState.value === "auto" ? undefined : foldState.value === "folded",
);
const fieldsId = useId();
watch(folded, (is) => {
  if (is && props.fold) closeOverflow();
});

const hasOverflowPopover = computed(
  () => (props.overflow ?? "popover") === "popover" && overflowColumns.value.length > 0,
);
// The popover unmounts with its last overflowed field; it must not come back
// already open when fields overflow again.
watch(hasOverflowPopover, (has) => {
  if (!has) closeOverflow();
});
</script>

<template>
  <!-- Multi-root fragment on purpose: the fields (and the overflow trigger)
       are direct children of whatever toolbar row the host wraps this in,
       so this component adds no box and no layout of its own. -->
  <button
    v-if="fold"
    ref="foldButton"
    type="button"
    class="as-filters-fold"
    :data-fold="foldState"
    :aria-expanded="folded === undefined ? undefined : !folded"
    :aria-controls="fieldsId"
    :aria-label="folded === false ? text : label"
    @click="toggle"
  >
    <slot name="fold-trigger" :text="text" :count="count" :items="items" :folded="folded">
      <span class="i-as-filter as-filters-fold-icon" aria-hidden="true" />
      <span class="as-filters-fold-text">
        {{ text }}
        <span v-if="items.length > 0" class="as-filters-fold-words">
          <template v-for="(item, i) in items" :key="i">
            · {{ item.label }} <b v-if="item.text">{{ item.text }}</b>
          </template>
        </span>
      </span>
      <span class="i-as-chevron-down as-filters-fold-chevron" aria-hidden="true" />
    </slot>
  </button>
  <AsFilterFields ref="fields" :id="fieldsId" :fold="fold ? foldState : undefined">
    <component
      :is="FilterField"
      v-for="col in visible"
      :key="col.path"
      :column="col"
      v-bind="$attrs"
    />

    <template v-if="props.residual">
      <component
        :is="ResidualFilter"
        v-for="(expr, i) in state.residualFilters.value"
        :key="filterExprKey(expr)"
        :expr="expr"
        :index="i"
      />
    </template>

    <PopoverRoot v-if="hasOverflowPopover" v-model:open="overflowOpen">
      <PopoverTrigger as-child>
        <slot name="overflow-trigger" :active-count="activeOverflowCount" :open="overflowOpen">
          <button
            type="button"
            class="as-filters-overflow-trigger"
            :aria-label="t('UI_TABLE_MORE_FILTERS')"
          >
            <span class="i-as-filter as-filters-overflow-trigger-icon" aria-hidden="true" />
            <span v-if="fold" class="as-filters-overflow-trigger-text">
              {{ t("UI_TABLE_MORE_FILTERS") }}
            </span>
            <span v-if="activeOverflowCount > 0" class="as-filters-overflow-badge">
              {{ activeOverflowCount }}
            </span>
            <span class="i-as-chevron-down as-filters-overflow-chevron" aria-hidden="true" />
          </button>
        </slot>
      </PopoverTrigger>
      <PopoverPortal>
        <PopoverContent
          class="as-filters-overflow"
          align="end"
          :side-offset="4"
          :collision-padding="8"
          @open-auto-focus="emit('overflow-open-auto-focus', $event)"
          @close-auto-focus="onCloseAutoFocus"
        >
          <slot name="overflow" :columns="overflowColumns" :close="closeOverflow">
            <component
              :is="FilterField"
              v-for="col in overflowColumns"
              :key="col.path"
              :column="col"
              v-bind="$attrs"
            />
          </slot>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  </AsFilterFields>
</template>
