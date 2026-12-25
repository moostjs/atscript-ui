<script setup lang="ts">
import { ref, shallowRef } from "vue";
import { DropdownMenuPortal, DropdownMenuRoot } from "reka-ui";
import { focusFirstItem } from "../../composables/use-lazy-overlay";
import type { TVueTableActionInfo } from "../../types";
import AsActionMenuContent from "./as-action-menu-content.vue";

/**
 * Why the action of a button is not available: a menu at that button with the action alone, as it
 * stands in a menu of several. The button stays the same element when its action becomes available
 * or not, so it keeps the focus.
 */
defineProps<{
  action: TVueTableActionInfo;
  /** As in `<AsActionMenuContent>`. */
  prefix: string;
}>();

const button = shallowRef<HTMLElement>();
const open = ref(false);
let byKey = false;

/** For the click of the button. */
function toggle(event: MouseEvent) {
  button.value = event.currentTarget as HTMLElement;
  // Enter and Space click a button too, without a pointer.
  byKey = event.detail === 0;
  open.value = !open.value;
}
defineExpose({ open, toggle });

const noHref = () => undefined;
</script>

<template>
  <DropdownMenuRoot v-if="button" v-model:open="open" :modal="false">
    <DropdownMenuPortal>
      <AsActionMenuContent
        :groups="[[action]]"
        :prefix="prefix"
        :href-for="noHref"
        :button="button"
        @open-auto-focus="byKey && focusFirstItem($event)"
      />
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
