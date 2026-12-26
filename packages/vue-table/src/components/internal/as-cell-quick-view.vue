<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { keepStatus, statusWords, type UiStatusInfo } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useAsQuickViewName } from "../../composables/use-as-quick-view";
import { useCellText } from "../../composables/use-cell-text";
import { useTableContext } from "../../composables/use-table-state";
import AsCellStatus from "./as-cell-status.vue";

// In place of a stock cell, for a column with a quick view (`resolveCellComponent`). Loaded with the
// first one: other tables have none of it.
const props = defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();

const { state } = useTableContext();
const { cellText } = useCellText();
const { t } = useAsTexts();
const { isOffered, linkProps, buttonProps, isQuiet } = useAsQuickViewName(
  () => props.row,
  () => props.column,
);

const text = computed(() => cellText(props.row, props.column));
const status = computed<UiStatusInfo | undefined>((before) =>
  keepStatus(before, state.cellStatus(props.row, props.column)),
);
const statusProps = computed(
  () =>
    status.value && {
      class: "as-cell-status",
      "data-as-status": status.value.status,
      title: status.value.text,
    },
);
const icon = computed(() => status.value && statusWords(status.value, t));
</script>

<template>
  <AsCellStatus v-if="!isOffered" :row="row" :column="column" />
  <!-- `data-as-name`, `data-as-name-box`: for the bubble with the whole of a name that is cut off. -->
  <td
    v-else
    class="as-cell-ref"
    :class="{ 'as-cell-number as-cell-decimal': column.type === 'number' }"
    :data-as-name-box="isQuiet ? '' : undefined"
  >
    <span v-if="linkProps" class="as-cell-ref-line">
      <a class="as-cell-ref-link" v-bind="linkProps"
        ><span v-bind="statusProps"
          ><span v-if="icon" class="as-status-icon" role="img" :aria-label="icon" />{{ text }}</span
        ></a
      >
      <button
        class="as-cell-ref-info"
        :aria-label="t('UI_TABLE_QUICK_VIEW_OF', { name: text })"
        :title="t('UI_TABLE_QUICK_VIEW_OF', { name: text })"
        v-bind="buttonProps"
      >
        <span class="i-as-info" aria-hidden="true" />
      </button>
    </span>
    <button v-else class="as-cell-ref-btn" v-bind="buttonProps">
      <span class="as-cell-ref-text" :data-as-name="isQuiet ? '' : undefined" v-bind="statusProps"
        ><span v-if="icon" class="as-status-icon" role="img" :aria-label="icon" />{{ text }}</span
      >
    </button>
  </td>
</template>
