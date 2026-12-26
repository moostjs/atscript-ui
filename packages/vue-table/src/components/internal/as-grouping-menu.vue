<script setup lang="ts">
import { watch } from "vue";
import {
  DropdownMenuContent,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
  Slot,
} from "reka-ui";
import { useLazyOverlay } from "../../composables/use-lazy-overlay";

/** A menu of the bar above a table with totals: `#button` is its button, the default slot its items. */
const emit = defineEmits<{ toggled: [open: boolean] }>();

const { open, mounted, closedTrigger, onTriggerMounted, onOpenAutoFocus, onRootUnmounted } =
  useLazyOverlay("menu");
watch(open, (value) => emit("toggled", value));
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
      <DropdownMenuContent
        class="as-grouping-menu"
        :side-offset="4"
        align="start"
        @open-auto-focus="onOpenAutoFocus"
      >
        <slot />
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
