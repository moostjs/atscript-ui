<script setup lang="ts">
import type { ExportPreviewCell } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from "reka-ui";
import type { UseAsExportDialogReturn } from "../../composables/use-as-export-dialog";

/** The first lines of the file, as Excel or a text editor shows them. */
const props = defineProps<{ dialog: UseAsExportDialogReturn }>();
const { t } = useAsTexts();
const { fileName, sheets, sheet, csv } = props.dialog;
const cellClass = ({ isNumber }: ExportPreviewCell) =>
  isNumber ? "as-export-dialog-cell as-export-dialog-cell-number" : "as-export-dialog-cell";
</script>

<template>
  <div class="as-export-dialog-file">
    <div class="as-export-dialog-file-head">
      <span class="as-export-dialog-file-name">{{ fileName }}</span>
      <span class="as-export-dialog-note">{{ t("UI_EXPORT_PREVIEW") }}</span>
    </div>
    <div
      v-if="csv"
      class="as-export-dialog-scroll"
      tabindex="0"
      role="region"
      :aria-label="t('UI_EXPORT_PREVIEW')"
    >
      <pre class="as-export-dialog-csv">{{ csv.text }}</pre>
      <p v-if="csv.more" class="as-export-dialog-csv-more">{{ csv.more }}</p>
    </div>
    <TabsRoot v-else v-model="sheet">
      <TabsContent
        v-for="one in sheets"
        :key="one.key"
        :value="one.key"
        class="as-export-dialog-scroll"
      >
        <table class="as-export-dialog-grid">
          <thead>
            <tr>
              <td class="as-export-dialog-edge" />
              <th
                v-for="letter in one.letters"
                :key="letter"
                scope="col"
                class="as-export-dialog-edge"
              >
                {{ letter }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(line, i) in one.lines" :key="i" :data-head="i === 0 || undefined">
              <th scope="row" class="as-export-dialog-edge">{{ i + 1 }}</th>
              <td v-for="(cell, k) in line" :key="k" :class="cellClass(cell)">{{ cell.text }}</td>
            </tr>
            <tr v-if="one.more">
              <td class="as-export-dialog-edge" />
              <td class="as-export-dialog-cell-more" :colspan="one.letters.length">
                {{ one.more }}
              </td>
            </tr>
            <tr v-for="(line, i) in one.totals" :key="`total ${i}`" data-head>
              <td class="as-export-dialog-edge" />
              <td v-for="(cell, k) in line" :key="k" :class="cellClass(cell)">{{ cell.text }}</td>
            </tr>
          </tbody>
        </table>
      </TabsContent>
      <TabsList class="as-export-dialog-tabs" :aria-label="t('UI_EXPORT_SHEETS')">
        <TabsTrigger
          v-for="one in sheets"
          :key="one.key"
          :value="one.key"
          class="as-export-dialog-tab"
        >
          {{ one.label }}
        </TabsTrigger>
      </TabsList>
    </TabsRoot>
  </div>
</template>
