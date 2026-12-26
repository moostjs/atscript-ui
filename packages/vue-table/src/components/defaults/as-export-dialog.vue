<script setup lang="ts">
import { type ExportSettings } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from "reka-ui";
import type { UseAsExportButtonReturn } from "../../composables/use-as-export-button";
import AsExportSettings from "../internal/as-export-settings.vue";

/**
 * The settings before an export of `<AsExportButton>`, with a preview of the file; while it runs, how
 * far it is. Closing it then hides it, and the export goes on.
 */
const props = defineProps<{
  /** What `useAsExportButton()` gives. */
  exporter: UseAsExportButtonReturn;
}>();
const choice = defineModel<ExportSettings>("choice");

const { open, running } = props.exporter;
const { t } = useAsTexts();

function onOpenAutoFocus(event: Event) {
  event.preventDefault();
  const content = event.currentTarget as HTMLElement;
  const main = content.querySelector<HTMLElement>(".as-filter-btn-apply:not(:disabled)");
  (main ?? content).focus({ preventScroll: true });
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="as-export-dialog-overlay" />
      <DialogContent
        class="as-export-dialog-content"
        :class="{ 'as-export-dialog-running': running }"
        @open-auto-focus="onOpenAutoFocus"
      >
        <div class="as-export-dialog-header">
          <DialogTitle class="as-export-dialog-title">{{ t("UI_EXPORT") }}</DialogTitle>
          <DialogDescription class="as-sr-only">{{ t("UI_EXPORT_DESCRIPTION") }}</DialogDescription>
          <DialogClose
            class="as-export-dialog-close"
            :aria-label="running ? t('UI_EXPORT_HIDE') : t('UI_CLOSE')"
          >
            <span class="i-as-close" aria-hidden="true" />
          </DialogClose>
        </div>
        <AsExportSettings v-model:choice="choice" :exporter="exporter" />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
