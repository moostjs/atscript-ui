<script setup lang="ts">
import { computed, ref } from "vue";
import type { ColumnDef } from "@atscript/ui";
import {
  columnDefaultCondition,
  isFilled,
  isSimpleEq,
  type FilterCondition,
  type FilterConditionType,
} from "@atscript/ui-table";
import {
  DialogRoot,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
  TabsRoot,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "reka-ui";
import { useConditionFormat } from "../../composables/use-condition-format";
import { textAround } from "../../utils/text-around";
import { useAsTexts, useUiLocaleKey } from "@atscript/vue-form/locale";
import { hasValuePicker, useBoundSelectColumn } from "../../composables/use-value-pickers";
import { useTableContext } from "../../composables/use-table-state";
import { useTableComponent } from "../../composables/use-table-component";
import { useDialogTabKeyboard } from "../../composables/use-dialog-tab-keyboard";
import { useSeedOnOpen } from "../../composables/use-seed-on-open";
import AsFilterConditions from "../internal/as-filter-conditions.vue";
import AsFilterValueHelp from "../internal/as-filter-value-help.vue";

const { state, clientFactory } = useTableContext();
// Draft chips: what is typed is worded with the texts already known — no lookup per keystroke.
const { formatCondition } = useConditionFormat(state, true);
const texts = useAsTexts();
const { t } = texts;
// Keys the value-help picker: rebuilt per UI locale (`provideAsLocale` or
// `setUiLocale`), it asks in the new one (its selection lives in the model).
const locale = useUiLocaleKey(texts);
// Static skin-slot resolution — `controls.filterValueHelp` replaces the
// internal default without it ever being a public export.
const FilterValueHelp = useTableComponent("filterValueHelp", AsFilterValueHelp);

const isOpen = computed({
  get: () => state.filterDialogColumn.value !== null,
  set: (val: boolean) => {
    if (!val) state.closeFilterDialog();
  },
});

const column = computed<ColumnDef | null>(() => state.filterDialogColumn.value);
// A `select`-typed dictionary column picks from its values' checklist once they load.
const pickerColumn = useBoundSelectColumn(column, { texts, clientFactory });

// Value help picks values, so it needs a value-filterable column — an
// existence-only one (JSON storage) offers just the empty / not-empty pair.
const hasValueHelp = computed(
  () => !!column.value && column.value.filterable && hasValuePicker(state, column.value),
);

const defCondition = computed<FilterConditionType>(() =>
  column.value ? columnDefaultCondition(column.value) : "eq",
);

const valueHelpConditions = ref<FilterCondition[]>([]);
const freeConditions = ref<FilterCondition[]>([]);
const activeTab = ref<"value-help" | "conditions">("value-help");

// Seed the draft from the applied filters of the column being edited
// (re-seeds when the dialog switches to a different column).
useSeedOnOpen(column, () => {
  const col = column.value!;
  const existing = state.filters.value[col.path] ?? [];
  if (hasValueHelp.value) {
    valueHelpConditions.value = existing.filter(isSimpleEq);
    freeConditions.value = existing.filter((c) => !isSimpleEq(c));
  } else {
    valueHelpConditions.value = [];
    freeConditions.value = existing.length > 0 ? [...existing] : [];
  }
  if (freeConditions.value.length === 0) {
    freeConditions.value = [{ type: defCondition.value, value: [] }];
  }
  activeTab.value = hasValueHelp.value ? "value-help" : "conditions";
});

interface ChipItem {
  key: string;
  label: string;
  bucket: "value-help" | "free";
  index: number;
}

const CHIP_PREVIEW_LIMIT = 10;

const chips = computed<ChipItem[]>(() => {
  const result: ChipItem[] = [];
  valueHelpConditions.value.forEach((c, i) => {
    if (isFilled(c)) {
      result.push({
        key: `vh:${i}:${String(c.value[0] ?? "")}`,
        label: formatCondition(column.value, c),
        bucket: "value-help",
        index: i,
      });
    }
  });
  freeConditions.value.forEach((c, i) => {
    if (isFilled(c)) {
      result.push({
        key: `fc:${i}:${c.type}:${String(c.value[0] ?? "")}`,
        label: formatCondition(column.value, c),
        bucket: "free",
        index: i,
      });
    }
  });
  return result;
});

const visibleChips = computed(() => chips.value.slice(0, CHIP_PREVIEW_LIMIT));
const appliedText = computed(() =>
  textAround(t, chips.value.length === 1 ? "UI_FILTER_APPLIED_ONE" : "UI_FILTER_APPLIED", "count", {
    count: chips.value.length,
  }),
);
const hiddenChipCount = computed(() => Math.max(0, chips.value.length - CHIP_PREVIEW_LIMIT));
const filledFreeCount = computed(() => {
  let n = 0;
  for (const c of freeConditions.value) if (isFilled(c)) n++;
  return n;
});

function removeChip(chip: ChipItem) {
  if (chip.bucket === "value-help") {
    valueHelpConditions.value = valueHelpConditions.value.filter((_, i) => i !== chip.index);
  } else {
    const next = freeConditions.value.filter((_, i) => i !== chip.index);
    freeConditions.value = next.length > 0 ? next : [{ type: defCondition.value, value: [] }];
  }
}

function clearAll() {
  valueHelpConditions.value = [];
  freeConditions.value = [{ type: defCondition.value, value: [] }];
}

function onApply() {
  if (!column.value) return;
  const merged = [...valueHelpConditions.value, ...freeConditions.value.filter(isFilled)];
  if (merged.length > 0) {
    state.setFieldFilter(column.value.path, merged);
  } else {
    state.removeFieldFilter(column.value.path);
  }
  state.closeFilterDialog();
}

function onCancel() {
  state.closeFilterDialog();
}

// Focus the active tab's preferred element: value-help search input when
// search is supported, otherwise the inner table's focusable
// `<tbody tabindex="0">`. Conditions tab falls through to the first
// focusable input. The composable wraps this in `nextTick` + `rAF` so
// Reka's `<Presence>` has a frame to mount the new TabsContent.
function focusActiveTabContent() {
  const root = document.querySelector<HTMLElement>(
    ".as-filter-dialog-content [role='tabpanel'][data-state='active']",
  );
  const scope = root ?? document.querySelector<HTMLElement>(".as-filter-dialog-content");
  if (!scope) return;
  const search = scope.querySelector<HTMLElement>(".as-filter-value-help-search");
  if (search) {
    search.focus();
    return;
  }
  const tbody = scope.querySelector<HTMLElement>("tbody[tabindex='0']");
  if (tbody) {
    tbody.focus();
    return;
  }
  const focusable = scope.querySelector<HTMLElement>(
    "input, select, textarea, [tabindex]:not([tabindex='-1'])",
  );
  focusable?.focus();
}

const { onDialogKeydown, focusActiveTabAfterMount } = useDialogTabKeyboard({
  activeTab,
  tabOrder: ["value-help", "conditions"] as const,
  isAvailable: (t) => (t === "value-help" ? hasValueHelp.value : true),
  focusActiveTab: focusActiveTabContent,
});

function onOpenAutoFocus(event: Event) {
  event.preventDefault();
  focusActiveTabAfterMount();
}
</script>

<template>
  <DialogRoot v-model:open="isOpen">
    <DialogPortal>
      <DialogOverlay class="as-filter-dialog-overlay" />
      <DialogContent
        class="as-filter-dialog-content"
        :class="{ 'as-filter-dialog-has-value-help': hasValueHelp }"
        @open-auto-focus="onOpenAutoFocus"
        @keydown="onDialogKeydown"
      >
        <div class="as-filter-dialog-header">
          <DialogTitle class="as-filter-dialog-title">
            <span class="as-filter-dialog-title-label">{{ t("UI_FILTER_TITLE") }}</span>
            <span class="as-filter-dialog-title-value">{{ column?.label }}</span>
          </DialogTitle>
          <!-- Reka requires a description on every DialogContent — without it
               it logs a warning and leaves `aria-describedby="undefined"` on
               the surface. The column name is already in the title, so the
               copy is screen-reader-only. -->
          <DialogDescription class="as-sr-only">
            {{ t("UI_FILTER_DESCRIPTION") }}
          </DialogDescription>
          <DialogClose class="as-filter-dialog-close" :aria-label="t('UI_CLOSE')">
            <span class="i-as-close" aria-hidden="true" />
          </DialogClose>
        </div>

        <TabsRoot v-if="column && hasValueHelp" v-model="activeTab" class="as-filter-dialog-tabs">
          <TabsList class="as-config-tabs-list">
            <TabsTrigger value="value-help" class="as-config-tab-trigger">
              {{ t("UI_FILTER_VALUES") }}
              <span
                v-if="valueHelpConditions.length > 0"
                class="as-config-tab-count"
                :class="{ 'as-config-tab-count-active': activeTab === 'value-help' }"
              >
                {{ valueHelpConditions.length }}
              </span>
            </TabsTrigger>
            <TabsTrigger value="conditions" class="as-config-tab-trigger">
              {{ t("UI_FILTER_CONDITIONS") }}
              <span
                v-if="filledFreeCount > 0"
                class="as-config-tab-count"
                :class="{ 'as-config-tab-count-active': activeTab === 'conditions' }"
              >
                {{ filledFreeCount }}
              </span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="value-help" class="as-filter-dialog-tab-content">
            <component
              :is="FilterValueHelp"
              :key="`${locale ?? ''}${pickerColumn === column ? '' : '|options'}`"
              :column="pickerColumn ?? column"
              v-model="valueHelpConditions"
            />
          </TabsContent>

          <TabsContent
            value="conditions"
            class="as-filter-dialog-tab-content as-filter-dialog-tab-conditions"
          >
            <AsFilterConditions :column="column" v-model="freeConditions" />
          </TabsContent>
        </TabsRoot>

        <div v-else-if="column" class="as-filter-dialog-body">
          <AsFilterConditions :column="column" v-model="freeConditions" />
        </div>

        <div v-if="chips.length > 0" class="as-filter-dialog-chips-bar">
          <div class="as-filter-dialog-chips-header">
            <span>
              {{ appliedText[0]
              }}<span v-if="appliedText[1]" class="as-filter-dialog-chips-count">{{
                appliedText[1]
              }}</span
              >{{ appliedText[2] }}
            </span>
            <button type="button" class="as-filter-dialog-clear-all" @click="clearAll">
              {{ t("UI_CLEAR_ALL") }}
            </button>
          </div>
          <div class="as-filter-dialog-chips">
            <span v-for="chip in visibleChips" :key="chip.key" class="as-filter-dialog-chip">
              {{ chip.label }}
              <button
                type="button"
                class="as-filter-dialog-chip-remove"
                :aria-label="t('UI_REMOVE')"
                @click="removeChip(chip)"
              >
                <span class="i-as-close" aria-hidden="true" />
              </button>
            </span>
            <span v-if="hiddenChipCount > 0" class="as-filter-dialog-chips-more">
              {{ t("UI_MORE", { count: hiddenChipCount }) }}
            </span>
          </div>
        </div>

        <div class="as-filter-dialog-footer">
          <div class="as-filter-dialog-footer-right">
            <button type="button" class="as-filter-btn" @click="onCancel">
              {{ t("UI_CANCEL") }}
            </button>
            <button type="button" class="as-filter-btn-apply" @click="onApply">
              {{ t("UI_APPLY") }}
            </button>
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
