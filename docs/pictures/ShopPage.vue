<script setup lang="ts">
/** The page around the components of every picture: a title, and what stands beside it. */
defineProps<{ title: string }>();
</script>

<template>
  <main class="shop-page">
    <header class="shop-head">
      <h1>{{ title }}</h1>
      <slot name="tools" />
    </header>
    <slot />
  </main>
</template>
