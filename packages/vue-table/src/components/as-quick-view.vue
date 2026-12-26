<script setup lang="ts">
import type { QuickViewContent } from "@atscript/ui-core/table";
import { useAsQuickView } from "../composables/use-as-quick-view";
import AsQuickViewWindow from "./internal/as-quick-view-window.vue";

/**
 * The window with the key facts of a record that a cell names. `<AsTable>` and `<AsWindowTable>`
 * bring it with their `quick-view`; a table of your own places it once, anywhere inside
 * `<AsTableRoot>`.
 */
defineSlots<{
  /** In place of the facts. */
  content?: (view: QuickViewContent) => unknown;
  /** Below them, once the record is there, beside the link to its page. */
  footer?: (view: QuickViewContent) => unknown;
}>();

const { content } = useAsQuickView();
</script>

<template>
  <AsQuickViewWindow v-if="content" :key="content.id" :view="content">
    <template v-if="$slots.content" #content="scope"
      ><slot name="content" v-bind="scope"
    /></template>
    <template v-if="$slots.footer" #footer="scope"><slot name="footer" v-bind="scope" /></template>
  </AsQuickViewWindow>
</template>
