<script setup lang="ts">
import { watch } from "vue";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger, Slot } from "reka-ui";
import { useLazyOverlay } from "../../composables/use-lazy-overlay";
import type { AsGroupingLists } from "../../composables/use-as-grouping";

/** What opens at the bar of a table with totals: `list`, or a part of it, which works at once. */
const props = defineProps<{
  label: string;
  list: AsGroupingLists["levels"] | AsGroupingLists["totals"];
  /** It has only what can be added. */
  isAdd?: boolean;
}>();
defineSlots<{
  button: () => unknown;
  default: (props: { close: () => void }) => unknown;
}>();

const { open, mounted, closedTrigger, onTriggerMounted } = useLazyOverlay("dialog");
const close = () => void (open.value = false);
watch(open, (isOpen) => {
  if (!isOpen) props.list.search.value = "";
});

/** Not the search: a phone would open its keyboard. */
function onOpenAutoFocus(event: Event) {
  event.preventDefault();
  // The event comes from reka's box around it.
  const box = event.currentTarget as HTMLElement;
  box.querySelector<HTMLElement>("[role=dialog]")?.focus({ preventScroll: true });
}
</script>

<template>
  <Slot v-if="!mounted" v-bind="closedTrigger">
    <slot name="button" />
  </Slot>
  <PopoverRoot v-else v-model:open="open">
    <PopoverTrigger as-child @vue:mounted="onTriggerMounted">
      <slot name="button" />
    </PopoverTrigger>
    <PopoverPortal>
      <!-- Reka names it by its button with `aria-labelledby`, which would win over the label. -->
      <PopoverContent
        as-child
        :side-offset="4"
        :collision-padding="8"
        align="start"
        @open-auto-focus="onOpenAutoFocus"
      >
        <div
          class="as-grouping-panel"
          :class="{ 'as-grouping-panel-add': isAdd }"
          :aria-label="label"
          :aria-labelledby="undefined"
          tabindex="-1"
        >
          <slot :close="close" />
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
