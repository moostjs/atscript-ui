<script setup lang="ts">
import type { FieldFilters } from "@atscript/ui-table";
import {
  AsAnalyticalTable,
  AsFilters,
  AsTableRoot,
  createDefaultCellTypes,
  type TableGroupingInput,
} from "@atscript/vue-table";
import ShopPage from "../ShopPage.vue";

const {
  by = ["country", "channel", "soldAt"],
  totals = [
    { fn: "sum", field: "revenue" },
    { fn: "sum", field: "parcels" },
    { fn: "count", field: "*" },
  ],
  currency,
  columns,
} = defineProps<TableGroupingInput & { currency?: string; columns?: string[] }>();

const types = createDefaultCellTypes();
const filters: FieldFilters = { soldAt: [{ type: "gte", value: ["2026-06"] }] };
if (currency) filters.currency = [{ type: "eq", value: [currency] }];
</script>

<template>
  <ShopPage title="Sales">
    <AsTableRoot
      url="/api/sales"
      :types="types"
      :grouping="{ by, totals }"
      :filters="filters"
      :filter-fields="['soldAt', 'country']"
      :column-names="columns"
      :query-rows="false"
    >
      <div class="shop-filters"><AsFilters /></div>
      <AsAnalyticalTable label="Sales by group" />
    </AsTableRoot>
  </ShopPage>
</template>
