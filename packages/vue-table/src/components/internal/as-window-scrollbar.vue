<script setup lang="ts">
import { ref } from "vue";
import { createWindowScrollbar } from "@atscript/ui-core/table";
import { useMountedUnit } from "../../composables/use-mounted-unit";

const props = withDefaults(
  defineProps<{
    topIndex: number;
    viewportRowCount: number;
    totalCount: number;
    thumbMinHeight?: number;
  }>(),
  { thumbMinHeight: 24 },
);

const emit = defineEmits<{
  (e: "top-index-change", value: number): void;
}>();

const trackEl = ref<HTMLElement | null>(null);
const bar = createWindowScrollbar({
  topIndex: () => props.topIndex,
  viewportRowCount: () => props.viewportRowCount,
  totalCount: () => props.totalCount,
  thumbMinHeight: () => props.thumbMinHeight,
  track: trackEl,
  onTopIndexChange: (index) => emit("top-index-change", index),
});
useMountedUnit(bar);
const { visible, maxIndex, thumbHeight, thumbY, dragging } = bar;
</script>

<template>
  <div v-if="visible" class="as-window-scrollbar">
    <div
      ref="trackEl"
      class="as-window-scrollbar-track"
      role="scrollbar"
      aria-orientation="vertical"
      aria-valuemin="0"
      :aria-valuemax="maxIndex"
      :aria-valuenow="topIndex"
      @click="bar.onTrackClick"
    >
      <div
        class="as-window-scrollbar-thumb"
        :data-active="dragging || undefined"
        :style="{ height: `${thumbHeight}px`, top: `${thumbY}px` }"
        @pointerdown="bar.onThumbPointerDown"
        @pointermove="bar.onThumbPointerMove"
        @pointerup="bar.onThumbPointerEnd"
        @pointercancel="bar.onThumbPointerEnd"
      />
    </div>
  </div>
</template>
