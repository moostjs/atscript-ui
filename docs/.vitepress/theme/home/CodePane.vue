<script setup lang="ts">
import FrameworkLogo from "../FrameworkLogo.vue";
import FrameworkSwitch from "../FrameworkSwitch.vue";

/** An example under the name of its file; or the two for Vue and React, of which the switch shows one. */
defineProps<{ file?: string; vue?: string; react?: string }>();
</script>

<template>
  <div class="pane">
    <figure v-if="file">
      <figcaption>{{ file }}</figcaption>
      <slot />
    </figure>
    <template v-else>
      <figure class="variant variant-vue">
        <figcaption><FrameworkLogo of="vue" />{{ vue }}</figcaption>
        <slot name="vue" />
      </figure>
      <figure class="variant variant-react">
        <figcaption><FrameworkLogo of="react" />{{ react }}</figcaption>
        <slot name="react" />
      </figure>
      <FrameworkSwitch place="code" />
    </template>
  </div>
</template>

<style scoped>
.pane {
  position: relative;
  min-width: 0;
}
figure {
  min-width: 0;
  margin: 0;
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  background: var(--vp-c-bg);
  overflow: hidden;
}
figcaption {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding: 0 16px;
  border-bottom: 1px solid var(--vp-c-divider);
  color: var(--vp-c-text-1);
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
}
.framework-switch {
  position: absolute;
  top: 6px;
  right: 8px;
}
</style>
