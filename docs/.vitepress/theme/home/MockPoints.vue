<script setup lang="ts" generic="Key extends string | number">
import { ref } from "vue";

/**
 * The points of a drawn chart, as in the components: one stop of the Tab key, the arrow keys go from
 * one to the next, and a second click takes the choice back.
 */
const props = defineProps<{
  title: string;
  points: { key: Key; name: string; text: string }[];
}>();
const chosen = defineModel<Key>("chosen");
/** The point under the pointer or with the focus. */
const shown = defineModel<Key>("shown");
const focused = ref(0);

const STEPS: Record<string, number> = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 };
function move(event: KeyboardEvent): void {
  const last = props.points.length - 1;
  let next = focused.value + (STEPS[event.key] ?? 0);
  if (event.key === "Home") next = 0;
  else if (event.key === "End") next = last;
  else if (!STEPS[event.key]) return;
  event.preventDefault();
  const list = event.currentTarget as HTMLElement;
  (list.children[Math.min(last, Math.max(0, next))] as HTMLElement).focus();
}
</script>

<template>
  <div role="listbox" :aria-label="title" :data-chosen="chosen" @keydown="move">
    <button
      v-for="(point, i) in points"
      :key="point.key"
      type="button"
      role="option"
      :aria-selected="point.key === chosen"
      :aria-label="`${point.name}: ${point.text}`"
      :tabindex="i === Math.min(focused, points.length - 1) ? 0 : -1"
      @click="chosen = point.key === chosen ? undefined : point.key"
      @pointerenter="shown = point.key"
      @pointerleave="shown = undefined"
      @focus="
        focused = i;
        shown = point.key;
      "
      @blur="shown = undefined"
    >
      <slot :point="point" />
    </button>
  </div>
</template>
