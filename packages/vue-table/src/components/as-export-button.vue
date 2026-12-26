<script setup lang="ts">
import {
  createExportButton,
  type ExportButtonOptions,
  type ExportResult,
} from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useTemplateRef } from "vue";
import { useMountedUnit } from "../composables/use-mounted-unit";
import { useTableContext } from "../composables/use-table-state";

/**
 * Exports all rows of the table around it and saves the file: a button with its progress, and
 * "Cancel" beside it while it runs. It asks nothing; for a dialog of your own use `useTableExport`.
 * The props are the options of `exportRows`, read at each start.
 */
const props = defineProps<{
  /** `"csv"` (default) or `"xlsx"`, whose writer is loaded with the first export. */
  format?: ExportButtonOptions["format"];
  /** With `"xlsx"`: `"rows"` (default), `"groups"`, or `"both"`. */
  content?: ExportButtonOptions["content"];
  /** With `"xlsx"`: the totals over all rows below them. */
  totals?: boolean;
  /** With `"xlsx"`: a sheet with the user's filters. */
  filters?: boolean;
  /** Without its suffix. Default `"export"`. */
  filename?: string;
  /** Default: the visible ones. */
  columns?: ExportButtonOptions["columns"];
  formatters?: ExportButtonOptions["formatters"];
  formatCell?: ExportButtonOptions["formatCell"];
  csv?: ExportButtonOptions["csv"];
  maxRows?: number;
  maxGroups?: number;
  pageSize?: number;
  concurrency?: number;
}>();

const emit = defineEmits<{
  /** The file was handed to the browser. */
  exported: [result: ExportResult];
  /** Why there is no file. The button says so by itself; a cancel is none. */
  error: [error: Error];
}>();

defineSlots<{
  /** What the button shows. `text`: how far it is, `"3,000 of 12,345 rows"`. */
  default?: (props: { running: boolean; text: string; part: number | undefined }) => unknown;
}>();

const { state } = useTableContext();
const { t } = useAsTexts();
const unit = createExportButton(state, {
  button: useTemplateRef<HTMLElement>("button"),
  options: () => props,
  onExported: (result) => emit("exported", result),
  onError: (error) => emit("error", error),
});
useMountedUnit(unit);
const { run, cancel, running, text, part, error, message } = unit;
</script>

<template>
  <span class="as-export-button">
    <button
      ref="button"
      type="button"
      class="as-export-button-btn"
      :aria-label="running ? t('UI_EXPORT_RUNNING') : undefined"
      :aria-disabled="running || undefined"
      :aria-busy="running || undefined"
      @click="run"
    >
      <span
        v-if="running"
        class="as-export-button-fill"
        :style="{ '--as-export-part': part }"
        aria-hidden="true"
      />
      <span class="as-export-button-label">
        <slot :running="running" :text="text" :part="part">{{
          running ? text || "…" : t("UI_EXPORT")
        }}</slot>
      </span>
    </button>
    <button
      v-if="running"
      type="button"
      class="as-export-button-cancel"
      :aria-label="t('UI_EXPORT_CANCEL')"
      @click="cancel"
    >
      {{ t("UI_CANCEL") }}
    </button>
    <span v-if="error" class="as-export-button-error" role="alert">{{ error }}</span>
    <span class="as-sr-only" role="status">{{ message }}</span>
  </span>
</template>
