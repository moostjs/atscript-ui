<script setup lang="ts">
import {
  loadAgain,
  type ExportButtonOptions,
  type ExportResult,
  type ExportSettings,
} from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { computed, ref, useTemplateRef, watch } from "vue";
import { useAsExportButton, useLateError } from "../composables/use-as-export-button";
import { useTableContext } from "../composables/use-table-state";
import { lazyPart } from "./internal/lazy-part";

const AsExportDialog = lazyPart(
  loadAgain(
    () => import("./defaults/as-export-dialog.vue"),
    (part) => part.default !== undefined,
  ),
);

/**
 * Exports all rows of the table around it: a button that opens a dialog with the settings, and shows
 * how far the export is. The props are the options of `exportRows`: the defaults of the dialog, or
 * with `direct` what is exported at once, with "Cancel" beside the button.
 */
const props = withDefaults(
  defineProps<{
    /** No dialog: exports at once. */
    direct?: boolean;
    /** The options that are data as one object, such as a user's choice. A prop of its own wins. */
    settings?: ExportButtonOptions["settings"];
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
    /** What stands in the file: `"cell"` (default), `"label"` or `"raw"`, for all or by column. */
    values?: ExportButtonOptions["values"];
    formatters?: ExportButtonOptions["formatters"];
    formatCell?: ExportButtonOptions["formatCell"];
    csv?: ExportButtonOptions["csv"];
    maxRows?: number;
    maxGroups?: number;
    pageSize?: number;
    concurrency?: number;
  }>(),
  // Vue would make `false` of what is not given, and `settings` would never count.
  { totals: undefined, filters: undefined },
);

/** What the user has chosen in the dialog, as plain data. Without it the browser tab keeps it. */
const choice = defineModel<ExportSettings>("choice");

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

const { controls } = useTableContext();
const { t } = useAsTexts();
const tellLate = useLateError();
const exporter = useAsExportButton({
  options: () => props,
  button: useTemplateRef<HTMLElement>("button"),
  onExported: (result) => emit("exported", result),
  onError: (error) => tellLate(error, () => emit("error", error)),
});
const { run, cancel, open, show, running, text, part, error, message, off, fail } = exporter;

const hasDialog = computed(() => !props.direct && controls.exportDialog !== null);
/** From the first opening on: its end can then be seen. */
const wasOpen = ref(false);
watch(open, (isOpen) => {
  if (isOpen) wasOpen.value = true;
});
/** The next press asks for its code again. */
function onNotLoaded(error: Error) {
  open.value = false;
  wasOpen.value = false;
  fail(error);
}
</script>

<template>
  <span class="as-export-button">
    <button
      ref="button"
      type="button"
      class="as-export-button-btn"
      :aria-haspopup="hasDialog ? 'dialog' : undefined"
      :aria-label="running ? t('UI_EXPORT_RUNNING') : undefined"
      :aria-disabled="(running ? !hasDialog : !!off) || undefined"
      :data-off="off && !running ? '' : undefined"
      :title="(!running && off) || undefined"
      :aria-busy="running || undefined"
      @click="hasDialog ? show() : run()"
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
      v-if="running && !hasDialog"
      type="button"
      class="as-export-button-cancel"
      :aria-label="t('UI_EXPORT_CANCEL')"
      @click="cancel"
    >
      {{ t("UI_CANCEL") }}
    </button>
    <span v-if="error && !open" class="as-export-button-error" role="alert">{{ error }}</span>
    <span class="as-sr-only" role="status">{{ open ? "" : message }}</span>
    <template v-if="hasDialog && wasOpen">
      <component
        :is="controls.exportDialog"
        v-if="controls.exportDialog"
        v-model:choice="choice"
        :exporter="exporter"
      />
      <AsExportDialog v-else v-model:choice="choice" :exporter="exporter" @failed="onNotLoaded" />
    </template>
  </span>
</template>
