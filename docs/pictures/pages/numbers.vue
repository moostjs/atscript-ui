<script setup lang="ts">
import type { FieldFilters } from "@atscript/ui-table";
import {
  AsAnalyticalTable,
  AsChart,
  AsFilters,
  AsKpis,
  AsTableRoot,
  type ChartType,
  type GroupingTotal,
  type KpiTile,
} from "@atscript/vue-table";
import { ref } from "vue";
import ShopPage from "../ShopPage.vue";

/** What stands on the page: the tiles, the charts and the table are each there if asked for. */
const {
  tiles = false,
  charts = [],
  chartHeight,
  table = false,
  currency,
} = defineProps<{
  tiles?: boolean;
  charts?: { by: string; type?: ChartType; trend?: boolean }[];
  chartHeight?: string;
  table?: boolean;
  currency?: string;
}>();

const TILES: KpiTile[] = [
  { total: "revenue", better: "more" },
  { total: "shippingCost", better: "less" },
];
const total = ref<string | GroupingTotal | undefined>(charts.length ? "revenue" : undefined);
const filters: FieldFilters = { soldAt: [{ type: "eq", value: ["year"] }] };
if (currency) filters.currency = [{ type: "eq", value: [currency] }];
</script>

<template>
  <ShopPage title="Sales">
    <AsTableRoot
      url="/api/sales"
      :grouping="{ by: ['country', 'soldAt'], totals: [{ fn: 'sum', field: 'revenue' }] }"
      :filters="filters"
      :filter-fields="['soldAt', 'country']"
      :query-rows="false"
    >
      <div class="shop-filters"><AsFilters /></div>
      <AsKpis v-if="tiles" v-model:total="total" compare="year" :tiles="TILES" />
      <div v-if="charts.length" class="shop-charts" :style="{ '--as-chart-height': chartHeight }">
        <AsChart
          v-for="{ by, type, trend } in charts"
          :key="`${by} ${type}`"
          :by="by"
          :total="total"
          :type="type"
          :trend="trend"
        />
      </div>
      <AsAnalyticalTable v-if="table" :bar="false" label="Sales by country and month" />
    </AsTableRoot>
  </ShopPage>
</template>
