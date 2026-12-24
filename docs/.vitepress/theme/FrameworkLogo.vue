<script setup lang="ts">
import type { Framework } from "../frameworks";

/** Next to its name, so it says nothing to a screen reader. */
defineProps<{ of: Framework }>();
</script>

<template>
  <svg v-if="of === 'vue'" class="logo-vue" viewBox="0 0 261.76 226.69" aria-hidden="true">
    <path
      fill="#41b883"
      d="M161.096.001l-30.225 52.351L100.647.001H-.005l130.877 226.688L261.749.001z"
    />
    <path
      fill="#34495e"
      d="M161.096.001l-30.225 52.351L100.647.001H52.346l78.526 136.01L209.398.001z"
    />
  </svg>
  <svg v-else class="logo-react" viewBox="-11.5 -10.232 23 20.463" aria-hidden="true">
    <circle r="2.05" fill="currentColor" />
    <g fill="none" stroke="currentColor">
      <ellipse rx="11" ry="4.2" />
      <ellipse rx="11" ry="4.2" transform="rotate(60)" />
      <ellipse rx="11" ry="4.2" transform="rotate(120)" />
    </g>
  </svg>
</template>

<style scoped>
svg {
  display: inline-block;
  flex: none;
  width: auto;
  height: 1em;
}
/* The colours of react.dev: the light blue is too pale on white. */
.logo-react {
  color: #087ea4;
}
:global(.dark .logo-react) {
  color: #58c4dc;
}
</style>
