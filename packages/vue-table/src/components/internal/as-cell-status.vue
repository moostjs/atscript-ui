<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { cellDate, getCellValue } from "@atscript/ui-table";
import { keepStatus, statusWords, type UiStatusInfo } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useCellText } from "../../composables/use-cell-text";
import { useTableContext } from "../../composables/use-table-state";
import AsCellUnion from "../defaults/as-cell-union.vue";

// In place of a stock cell, for a column with a `cellStatus` function (`resolveCellComponent`).
// Other columns keep their cells, and pay nothing for it.
const props = defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();

const { state } = useTableContext();
const { cellText } = useCellText();
const { t } = useAsTexts();

const value = computed(() => getCellValue(props.row, props.column.path));
// A list keeps its chips, an object its button.
const isPlain = computed(() => value.value === null || typeof value.value !== "object");
const status = computed<UiStatusInfo | undefined>((before) =>
  keepStatus(before, state.cellStatus(props.row, props.column)),
);
const text = computed(() => cellText(props.row, props.column));
const isBadge = computed(() => !!props.column.options && text.value !== "");
const date = computed(() =>
  /^(date|datetime|relative)$/.test(props.column.type)
    ? (cellDate(value.value)?.toISOString() ?? "")
    : undefined,
);
</script>

<template>
  <AsCellUnion v-if="!isPlain" :row="row" :column="column" />
  <td v-else :class="{ 'as-cell-number as-cell-decimal': column.type === 'number' }" :title="date">
    <span
      v-if="status"
      :class="isBadge ? 'as-status-badge' : 'as-cell-status'"
      :data-as-status="status.status"
      :title="status.text"
      ><span v-if="isBadge && !status.text" class="as-status-icon" aria-hidden="true" /><span
        v-else
        class="as-status-icon"
        role="img"
        :aria-label="statusWords(status, t)"
      />{{ text }}</span
    >
    <template v-else>{{ text }}</template>
  </td>
</template>
