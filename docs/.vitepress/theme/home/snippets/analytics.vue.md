---
framework: vue
---

```vue:no-line-numbers excerpt
<script setup lang="ts">
import {
  AsAnalyticalTable,
  AsChart,
  AsKpis,
  AsTableRoot,
  type GroupingTotal,
  type KpiTile,
  type TableGroupingInput,
} from "@atscript/vue-table";
import { ref } from "vue";

const grouping: TableGroupingInput = {
  by: ["country", "channel"],
  totals: ["revenue", "pieces", "shippingCost"].map((field) => ({ fn: "sum", field })),
};
const thisYear = { soldAt: [{ type: "eq" as const, value: ["year"] }] };
const tiles: KpiTile[] = [
  { total: "revenue", better: "more" },
  { total: "pieces", better: "more" },
  { total: "shippingCost", better: "less" },
];
const total = ref<string | GroupingTotal>("revenue");
</script>

<template>
  <!-- #region -->
  <AsTableRoot
    url="/api/sales"
    :grouping="grouping"
    :filters="thisYear"
  >
    <AsKpis
      v-model:total="total"
      :tiles="tiles"
      compare="year"
    />
    <AsChart by="soldAt" :total="total" />
    <AsChart by="country" :total="total" />
    <AsAnalyticalTable />
  </AsTableRoot>
  <!-- #endregion -->
</template>
```
