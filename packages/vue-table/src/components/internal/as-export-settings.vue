<script setup lang="ts">
import type { ExportSettings, ExportWay } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { ref, useId, useTemplateRef, watch } from "vue";
import type { UseAsExportButtonReturn } from "../../composables/use-as-export-button";
import { useAsExportDialog } from "../../composables/use-as-export-dialog";
import AsExportChoice from "./as-export-choice.vue";
import AsExportPreview from "./as-export-preview.vue";

/** What is in `<AsExportDialog>` below its title. There while it is open. */
const props = defineProps<{ exporter: UseAsExportButtonReturn }>();
const choice = defineModel<ExportSettings>("choice");

const { t } = useAsTexts();
const { open, running, text, part, error, message, cancel } = props.exporter;
const dialog = useAsExportDialog(props.exporter, { choice });
const {
  count,
  scope,
  warning,
  hint,
  isFromLastTime,
  format,
  formats,
  content,
  contents,
  names,
  ways,
  totals,
  hasTotals,
  filters,
  columns,
  columnsText,
  fileName,
  canExport,
  set,
  setColumn,
  reset,
  run,
} = dialog;

const id = useId();
const showsColumns = ref(false);
const main = useTemplateRef<HTMLButtonElement>("main");
// After a cancel or an error the settings are back.
watch(
  running,
  (isRunning) => {
    if (!isRunning && open.value) main.value?.focus();
  },
  { flush: "post" },
);

/** Enter on a choice exports; on a button it presses the button. */
function onEnter(event: KeyboardEvent) {
  if (!(event.target instanceof HTMLInputElement)) return;
  event.preventDefault();
  run();
}
const isChecked = (event: Event) => (event.target as HTMLInputElement).checked;
const wayIn = (event: Event) => (event.target as HTMLSelectElement).value as ExportWay;
</script>

<template>
  <div v-if="running" class="as-export-dialog-body">
    <p class="as-export-dialog-file-name">{{ fileName }}</p>
    <div
      class="as-export-dialog-bar"
      role="progressbar"
      :aria-label="t('UI_EXPORT')"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="part"
      :aria-valuetext="text || undefined"
    >
      <span class="as-export-dialog-bar-fill" :style="{ '--as-export-part': part }" />
    </div>
    <p class="as-export-dialog-note">{{ text || "…" }}</p>
    <p class="as-export-dialog-note">{{ t("UI_EXPORT_HIDE_HINT") }}</p>
  </div>
  <div v-else class="as-export-dialog-body" @keydown.enter="onEnter">
    <p class="as-export-dialog-what">
      <b class="as-export-dialog-count">{{ count }}</b>
      <span v-for="one in scope" :key="one" class="as-export-dialog-scope">{{ one }}</span>
    </p>
    <p v-if="warning || error" class="as-export-dialog-warning" role="alert">
      <span class="as-export-dialog-icon i-as-warning" aria-hidden="true" />
      <span>{{ warning || error }}</span>
    </p>
    <p v-else-if="hint" class="as-export-dialog-hint">
      <span class="as-export-dialog-icon i-as-clock" aria-hidden="true" />
      <span>{{ hint }}</span>
    </p>
    <p v-if="isFromLastTime">
      {{ t("UI_EXPORT_LAST_TIME") }}
      <button type="button" class="as-export-dialog-link" @click="reset">
        {{ t("UI_EXPORT_USUAL") }}
      </button>
    </p>

    <div class="as-export-dialog-settings">
      <AsExportChoice
        :label="t('UI_EXPORT_FILE')"
        :options="formats"
        :value="format"
        @pick="set({ format: $event })"
      />
      <AsExportChoice
        v-if="contents.length > 0"
        :label="t('UI_EXPORT_CONTENT')"
        :options="contents"
        :value="content"
        :disabled="format === 'csv'"
        @pick="set({ content: $event })"
      />
      <AsExportChoice
        v-if="ways.length > 0"
        :label="t('UI_EXPORT_NAMES')"
        :options="ways"
        :value="names"
        :note="names ? undefined : t('UI_EXPORT_DIFFERS')"
        @pick="set({ names: $event })"
      />
      <div class="as-export-dialog-row" role="group" :aria-labelledby="`${id}-also`">
        <span :id="`${id}-also`" class="as-export-dialog-label">{{ t("UI_EXPORT_ALSO") }}</span>
        <div class="as-export-dialog-ticks">
          <label v-if="hasTotals" class="as-export-dialog-tick">
            <input
              type="checkbox"
              :checked="totals && format === 'xlsx'"
              :disabled="format === 'csv'"
              @change="set({ totals: isChecked($event) })"
            />
            <span>{{ t("UI_EXPORT_TOTALS") }}</span>
          </label>
          <label class="as-export-dialog-tick">
            <input
              type="checkbox"
              :checked="filters && format === 'xlsx'"
              :disabled="format === 'csv'"
              @change="set({ filters: isChecked($event) })"
            />
            <span>{{ t("UI_EXPORT_FILTERS") }}</span>
          </label>
          <span v-if="format === 'csv'" class="as-export-dialog-note">{{
            t("UI_EXPORT_ONLY_EXCEL")
          }}</span>
        </div>
      </div>
      <div v-if="columns.length > 0" class="as-export-dialog-row">
        <span :id="`${id}-columns`" class="as-export-dialog-label">{{
          t("UI_TABLE_COLUMNS")
        }}</span>
        <button
          :id="`${id}-more`"
          type="button"
          class="as-export-dialog-more"
          :aria-expanded="showsColumns"
          :aria-controls="`${id}-list`"
          :aria-labelledby="`${id}-columns ${id}-more`"
          @click="showsColumns = !showsColumns"
        >
          {{ columnsText }}
          <span
            :class="showsColumns ? 'i-as-chevron-up' : 'i-as-chevron-down'"
            aria-hidden="true"
          />
        </button>
      </div>
      <ul
        v-if="showsColumns && columns.length > 0"
        :id="`${id}-list`"
        class="as-export-dialog-columns"
        :aria-labelledby="`${id}-columns`"
      >
        <li v-for="one in columns" :key="one.path" class="as-export-dialog-column">
          <label class="as-export-dialog-tick">
            <input
              type="checkbox"
              :checked="one.isOn"
              @change="setColumn(one.path, { isOn: isChecked($event) })"
            />
            <span>{{ one.label }}</span>
          </label>
          <span v-if="one.ways.length > 0" class="as-export-dialog-select-wrap">
            <select
              class="as-export-dialog-select"
              :value="one.way"
              :disabled="!one.isOn"
              :aria-label="t('UI_EXPORT_COLUMN_AS', { label: one.label })"
              @change="setColumn(one.path, { way: wayIn($event) })"
            >
              <option v-for="way in one.ways" :key="way.value" :value="way.value">
                {{ way.text }}
              </option>
            </select>
            <span class="as-export-dialog-select-caret i-as-chevron-down" aria-hidden="true" />
          </span>
        </li>
      </ul>
    </div>
    <AsExportPreview :dialog="dialog" />
  </div>

  <span class="as-sr-only" role="status">{{ message }}</span>
  <div class="as-export-dialog-footer">
    <button type="button" class="as-filter-btn" @click="running ? cancel() : (open = false)">
      {{ running ? t("UI_EXPORT_CANCEL") : t("UI_CANCEL") }}
    </button>
    <button
      ref="main"
      type="button"
      class="as-filter-btn-apply"
      :disabled="!running && !canExport"
      @click="running ? (open = false) : run()"
    >
      {{ running ? t("UI_EXPORT_HIDE") : t("UI_EXPORT") }}
    </button>
  </div>
</template>
