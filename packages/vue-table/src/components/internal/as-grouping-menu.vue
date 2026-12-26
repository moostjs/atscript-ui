<script setup lang="ts">
import {
  DropdownMenuContent,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
  Slot,
} from "reka-ui";
import { useLazyOverlay } from "../../composables/use-lazy-overlay";

/**
 * A menu of a table with totals. It opens at a click, not at the press: that may still become a
 * drag, a swipe or a long tap.
 */
defineProps<{ label: string }>();
defineSlots<{
  button: () => unknown;
  /** Its items. What `instead` gets is done once the menu is closed, and places the focus itself. */
  default: (props: { instead: (act: () => void) => void }) => unknown;
}>();

const { open, mounted, closedTrigger, onTriggerMounted, onOpenAutoFocus, onRootUnmounted } =
  useLazyOverlay("menu");

let next: (() => void) | undefined;
const instead = (act: () => void) => void (next = act);
function onCloseAutoFocus(event: Event) {
  if (!next) return;
  event.preventDefault();
  setTimeout(next);
  next = undefined;
}
</script>

<template>
  <Slot v-if="!mounted" v-bind="closedTrigger">
    <slot name="button" />
  </Slot>
  <DropdownMenuRoot v-else v-model:open="open" :modal="false" @vue:unmounted="onRootUnmounted">
    <DropdownMenuTrigger as-child @vue:mounted="onTriggerMounted">
      <slot name="button" />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <!-- Reka names it by its button with `aria-labelledby`, which would win over the label. -->
      <DropdownMenuContent
        class="as-grouping-menu"
        :aria-label="label"
        :aria-labelledby="undefined"
        :side-offset="4"
        :collision-padding="8"
        align="start"
        @open-auto-focus="onOpenAutoFocus"
        @close-auto-focus="onCloseAutoFocus"
      >
        <slot :instead="instead" />
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
