<script setup lang="ts">
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger, Slot } from "reka-ui";
import { useLazyOverlay } from "../../composables/use-lazy-overlay";
import AsCellJsonBody from "./as-cell-json-body.vue";

defineProps<{ value: unknown }>();
// The popover mounts on its first open; until then the trigger renders alone.
const { open, mounted, closedTrigger, onTriggerMounted } = useLazyOverlay("dialog");
</script>

<template>
  <Slot v-if="!mounted" v-bind="closedTrigger">
    <slot name="trigger" />
  </Slot>
  <PopoverRoot v-else v-model:open="open">
    <PopoverTrigger as-child @vue:mounted="onTriggerMounted">
      <slot name="trigger" />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent
        class="as-cell-json-popup"
        align="start"
        :side-offset="4"
        :collision-padding="8"
      >
        <AsCellJsonBody :value="value" />
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
