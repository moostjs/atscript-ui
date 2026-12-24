<script setup lang="ts">
import { useId } from "vue";
import type { Framework } from "../frameworks";
import { useFramework } from "./framework";
import FrameworkLogo from "./FrameworkLogo.vue";

/** `page`: above the text of a page that has something to switch. `code`: in the bar of an example. */
const { place } = defineProps<{ place: "home" | "sidebar" | "page" | "code" }>();
const name = useId();

const OPTIONS: [Framework, string][] = [
  ["vue", "Vue"],
  ["react", "React"],
];
const { current, matters, has, choose } = useFramework();
</script>

<template>
  <fieldset v-if="place !== 'page' || matters" :class="['framework-switch', `in-${place}`]">
    <legend class="visually-hidden">Show the docs for</legend>
    <label
      v-for="[framework, title] in OPTIONS"
      :key="framework"
      :data-for="framework"
      :title="has(framework) ? undefined : `This page is not for ${title}`"
    >
      <input
        type="radio"
        class="visually-hidden"
        :name="name"
        :value="framework"
        :checked="current === framework"
        :disabled="!has(framework)"
        @change="choose(framework)"
      />
      <FrameworkLogo :of="framework" />
      {{ title }}
    </label>
  </fieldset>
</template>

<style scoped>
.framework-switch {
  display: flex;
  gap: 2px;
  margin: 0;
  padding: 3px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
}
/* Nothing to press without JavaScript: both variants are on the page. On the home page the names stay. */
html:not([data-framework]) .framework-switch:not(.in-home),
html:not([data-framework]) .in-home input {
  display: none;
}
label {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 4px 14px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  color: var(--vp-c-text-2);
  cursor: pointer;
}
label:hover {
  color: var(--vp-c-text-1);
}
label:has(:disabled) {
  opacity: 0.5;
  cursor: not-allowed;
}
/* By the attribute the head sets, so that it is right from the first paint. */
html[data-framework="vue"] [data-for="vue"],
html[data-framework="react"] [data-for="react"] {
  background: var(--vp-c-bg);
  color: var(--vp-c-brand-1);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}
label:has(:focus-visible) {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 1px;
}
.in-sidebar {
  position: relative;
  margin: 16px 0;
}
.in-page {
  width: max-content;
  margin-bottom: 24px;
}
.in-home {
  width: max-content;
}
.in-home label {
  gap: 10px;
  padding: 9px 24px;
  font-family: var(--font-display);
  font-stretch: 110%;
  font-size: 19px;
  font-weight: 700;
  line-height: 26px;
}
.in-home svg {
  height: 26px;
}
.in-code {
  flex: none;
  padding: 2px;
  border-radius: 7px;
}
.in-code label {
  padding: 2px 9px;
  border-radius: 5px;
  font-size: 12px;
}
@media (min-width: 960px) {
  /* The sidebar has it there. */
  .in-page {
    display: none;
  }
}
</style>
