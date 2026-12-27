<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { keepStatus, statusWords, type UiStatusInfo } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useAsFullNames } from "../../composables/use-as-full-names";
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

useAsFullNames();

const text = computed(() => cellText(props.row, props.column));
const status = computed<UiStatusInfo | undefined>((before) =>
  keepStatus(before, state.cellStatus(props.row, props.column)),
);
/** A `title` with the text of a status has the name too, and no bubble comes up beside it. */
const mark = computed(() => (isQuiet.value && !status.value?.text ? "" : undefined));
const statusProps = computed(() => {
  if (!status.value) return undefined;
  const { status: kind, text: words } = status.value;
  return {
    class: "as-cell-status",
    "data-as-status": kind,
    title: isQuiet.value && words ? `${text.value}: ${words}` : words,
  };
});
const icon = computed(() => status.value && statusWords(status.value, t));
</script>

<template>
  <AsCellStatus v-if="!isOffered" :row="row" :column="column" />
  <!-- `data-as-name`, `data-as-name-box`: the bubble with the whole of a name that is cut off. -->
  <td
    v-else
    class="as-cell-ref"
    :class="{ 'as-cell-number as-cell-decimal': column.type === 'number' }"
    :data-as-name-box="mark"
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
      <span class="as-cell-ref-text" :data-as-name="mark" v-bind="statusProps"
        ><span v-if="icon" class="as-status-icon" role="img" :aria-label="icon" />{{ text }}</span
      >
    </button>
  </td>
</template>
