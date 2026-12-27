<script setup lang="ts">
import type { FieldFilters } from "@atscript/ui-table";
import {
  AsAnalyticalTable,
  AsChart,
  AsFilters,
  AsKpis,
  AsTableRoot,
  type ChartByChoice,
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
  country,
  choices = false,
  fold = false,
} = defineProps<{
  tiles?: boolean;
  charts?: { by: string; type?: ChartType; trend?: boolean }[];
  chartHeight?: string;
  table?: boolean;
  currency?: string;
  country?: string;
  /** One chart, whose title has the menu. */
  choices?: boolean;
  /** The filter bar can be one line. */
  fold?: boolean;
}>();

const TILES: KpiTile[] = [
  { total: "revenue", better: "more" },
  { total: "shippingCost", better: "less" },
];
const BY: ChartByChoice[] = [
  { field: "soldAt", period: "month" },
  "country",
  { by: "channel", type: "donut" },
];
const TOTALS = ["revenue", "parcels"];
const total = ref<string | GroupingTotal | undefined>(charts.length ? "revenue" : undefined);
const filters: FieldFilters = {};
if (country) filters.country = [{ type: "eq", value: [country] }];
filters.soldAt = [{ type: "eq", value: ["year"] }];
if (currency) filters.currency = [{ type: "eq", value: [currency] }];
</script>

<template>
  <ShopPage title="Sales">
    <AsTableRoot
      url="/api/sales"
      :grouping="{ by: ['country', 'soldAt'], totals: [{ fn: 'sum', field: 'revenue' }] }"
      :filters="filters"
      :filter-fields="fold ? ['country', 'soldAt'] : ['soldAt', 'country']"
      :query-rows="false"
    >
      <div class="shop-filters" :class="{ 'shop-filters-row': fold }">
        <AsFilters :fold="fold" />
      </div>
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
      <AsChart
        v-if="choices"
        :by-choices="BY"
        :total-choices="TOTALS"
        :style="{ '--as-chart-height': chartHeight }"
      />
      <AsAnalyticalTable v-if="table" :bar="false" label="Sales by country and month" />
    </AsTableRoot>
  </ShopPage>
</template>
