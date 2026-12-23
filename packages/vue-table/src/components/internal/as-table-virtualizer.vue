<script setup lang="ts">
import { computed, type Ref } from "vue";
import { useVirtualizer } from "@tanstack/vue-virtual";
import { useParentElement } from "@vueuse/core";
import { Primitive } from "reka-ui";
import { planVirtualRows } from "@atscript/ui-table";

const props = withDefaults(
  defineProps<{
    options: Record<string, unknown>[];
    estimateSize?: number;
    overscan?: number;
    bypass?: boolean;
    /**
     * Pixel offset reserved at the top of the scroll container for sticky
     * chrome (e.g. `<thead>`). When set, `scrollToIndex` lands rows below
     * that band instead of behind it. The watcher passes `theadHeight`
     * here.
     */
    scrollPaddingStart?: number;
    /** The active row; `-1` or left out: none. */
    activeIndex?: number;
    /** Its element's id: `aria-activedescendant`, while the row is rendered. */
    activeId?: string;
  }>(),
  {
    estimateSize: 40,
    overscan: 5,
    scrollPaddingStart: 0,
  },
);

const parentEl = useParentElement() as Ref<HTMLElement>;

const virtualizer = useVirtualizer({
  get count() {
    return props.options.length;
  },
  estimateSize() {
    return props.estimateSize;
  },
  getScrollElement() {
    return parentEl.value?.closest("[data-virtual-scroll]") as HTMLElement | null;
  },
  overscan: props.overscan,
  get scrollPaddingStart() {
    return props.scrollPaddingStart;
  },
});

const plan = computed(() =>
  planVirtualRows(virtualizer.value.getVirtualItems(), {
    count: props.options.length,
    overscan: props.overscan,
    rowHeight: props.estimateSize,
    totalSize: virtualizer.value.getTotalSize(),
  }),
);

const activeDescendant = computed(() => {
  const { activeIndex = -1, activeId, bypass, options } = props;
  const rendered = bypass
    ? activeIndex >= 0 && activeIndex < options.length
    : plan.value.indexes.includes(activeIndex);
  return rendered ? activeId : undefined;
});

defineExpose({
  /**
   * Scroll the parent container so row `index` is visible. No-op when
   * `bypass` is true (every row already in DOM — use `scrollIntoView` on the
   * `<tr>` directly). The active-row → scroll watcher in `AsTableBase` calls
   * this for off-screen virtualized rows where `getElementById` returns
   * `null`.
   */
  scrollToIndex(index: number, opts?: { align?: "auto" | "start" | "center" | "end" }) {
    if (props.bypass) return;
    virtualizer.value.scrollToIndex(index, { align: opts?.align ?? "auto" });
  },
});
</script>

<template>
  <Primitive v-if="bypass" :aria-activedescendant="activeDescendant">
    <slot
      v-for="(item, index) of options"
      :key="index"
      v-bind="{ item, index, spaceBefore: undefined }"
    >
    </slot>
  </Primitive>
  <Primitive v-else :aria-activedescendant="activeDescendant">
    <tr v-if="plan.paddingTop > 0" aria-hidden="true">
      <td :style="{ height: `${plan.paddingTop}px`, padding: '0', border: 'none' }" />
    </tr>
    <slot
      v-for="index of plan.indexes"
      :key="index"
      v-bind="{ item: options[index]!, index, spaceBefore: undefined }"
    />
    <tr v-if="plan.paddingBottom > 0" aria-hidden="true">
      <td :style="{ height: `${plan.paddingBottom}px`, padding: '0', border: 'none' }" />
    </tr>
  </Primitive>
</template>
