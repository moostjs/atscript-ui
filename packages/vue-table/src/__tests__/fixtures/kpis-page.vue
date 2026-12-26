<script setup lang="ts">
import { ref } from "vue";
import AsKpis from "../../components/as-kpis.vue";
import type { GroupingTotal, KpiTile } from "../../index";

// The errors expected here are checked by the typecheck of the package.
const tiles: KpiTile[] = [{ total: "score" }];
const total = ref<string | GroupingTotal>("score");
</script>

<template>
  <AsKpis v-model:total="total" compare="year" date="soldAt" :tiles="tiles">
    <template #tile="{ kpi }">{{ kpi.label.toUpperCase() }}</template>
  </AsKpis>
  <AsKpis compare="before" :tiles="tiles" />
  <AsKpis :compare="false" :tiles="tiles" />
  <!-- @vue-expect-error the page has to say what is compared: there is no default -->
  <AsKpis :tiles="tiles" />
  <!-- @vue-expect-error there is no such comparison -->
  <AsKpis compare="month" :tiles="tiles" />
</template>
