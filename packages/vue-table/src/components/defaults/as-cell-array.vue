<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { getCellValue } from "@atscript/ui-table";
import AsCellJsonPopover from "../internal/as-cell-json-popover.vue";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useCellText } from "../../composables/use-cell-text";

const props = defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();

// Primitive items show as chips, each in its words (`cellItems`); others as JSON.
const { cellItems } = useCellText();
const chips = computed(() => cellItems(props.row, props.column));
const items = computed(() => {
  const v = getCellValue(props.row, props.column.path);
  return Array.isArray(v) && v.length > 0 ? (v as unknown[]) : undefined;
});
const { t } = useAsTexts();
</script>

<template>
  <td>
    <span v-if="chips" class="as-cell-chips">
      <span v-for="(text, i) in chips" :key="i" class="as-cell-chip">{{ text }}</span>
    </span>
    <AsCellJsonPopover v-else-if="items" :value="items">
      <template #trigger>
        <button
          type="button"
          class="as-cell-json-trigger"
          :aria-label="
            t(items.length === 1 ? 'UI_TABLE_VIEW_ITEMS_ONE' : 'UI_TABLE_VIEW_ITEMS', {
              count: items.length,
            })
          "
        >
          <span class="as-cell-json-trigger-glyph">{}</span>
          <span class="as-cell-json-trigger-count">[{{ items.length }}]</span>
        </button>
      </template>
    </AsCellJsonPopover>
  </td>
</template>
