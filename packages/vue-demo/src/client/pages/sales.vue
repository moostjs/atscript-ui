<script setup lang="ts">
import { useRoute } from "vue-router";
import SalesPage from "../components/SalesPage.vue";

// Three pages: `/sales`, `/sales-browser` (saved views in the browser) and `/sales-fold` (the filter
// bar as one line; `/sales-fold/2`: two fields in it, the others behind a button). With a key, as the
// router shows them all by this component.
const route = useRoute();
</script>

<template>
  <SalesPage :key="String(route.name)" :page="String(route.name)" />
</template>
