<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { getCellValue } from "@atscript/ui-table";
import AsCellJsonPopover from "../internal/as-cell-json-popover.vue";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useCellText } from "../../composables/use-cell-text";

type View =
  | { kind: "array-chips"; texts: string[] }
  | { kind: "array-json"; items: unknown[] }
  | { kind: "array-empty" }
  | { kind: "object"; value: object }
  | { kind: "primitive" };

const props = defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();

const { cellText, cellItems } = useCellText();
// Primitive items show as chips, each in its words (`cellItems`); others as JSON.
const view = computed<View>(() => {
  const v = getCellValue(props.row, props.column.path);
  if (Array.isArray(v)) {
    if (v.length === 0) return { kind: "array-empty" };
    const texts = cellItems(props.row, props.column);
    return texts ? { kind: "array-chips", texts } : { kind: "array-json", items: v };
  }
  if (v && typeof v === "object") return { kind: "object", value: v as object };
  return { kind: "primitive" };
});
const { t } = useAsTexts();
</script>

<template>
  <td>
    <span v-if="view.kind === 'array-chips'" class="as-cell-chips">
      <span v-for="(text, i) in view.texts" :key="i" class="as-cell-chip">{{ text }}</span>
    </span>
    <AsCellJsonPopover v-else-if="view.kind === 'array-json'" :value="view.items">
      <template #trigger>
        <button
          type="button"
          class="as-cell-json-trigger"
          :aria-label="
            t(view.items.length === 1 ? 'UI_TABLE_VIEW_ITEMS_ONE' : 'UI_TABLE_VIEW_ITEMS', {
              count: view.items.length,
            })
          "
        >
          <span class="as-cell-json-trigger-glyph">{}</span>
          <span class="as-cell-json-trigger-count">[{{ view.items.length }}]</span>
        </button>
      </template>
    </AsCellJsonPopover>
    <AsCellJsonPopover v-else-if="view.kind === 'object'" :value="view.value">
      <template #trigger>
        <button type="button" class="as-cell-json-trigger" :aria-label="t('UI_TABLE_VIEW_OBJECT')">
          <span class="as-cell-json-trigger-glyph">{}</span>
        </button>
      </template>
    </AsCellJsonPopover>
    <template v-else-if="view.kind === 'primitive'">
      {{ cellText(props.row, props.column) }}
    </template>
  </td>
</template>
