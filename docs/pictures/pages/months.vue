<script setup lang="ts">
import { AsChart, AsTableRoot, type TableGroupingInput } from "@atscript/vue-table";
import ShopPage from "../ShopPage.vue";

/** The same months as a text, without and with the word that says so. */
const grouping: TableGroupingInput = {
  by: ["orderMonth"],
  totals: [{ fn: "sum", field: "revenue" }],
};
</script>

<template>
  <ShopPage title="Sales">
    <AsTableRoot url="/api/months" :grouping="grouping" :query-rows="false">
      <div class="shop-charts">
        <AsChart by="orderMonth" />
        <AsChart :by="{ field: 'orderMonth', period: 'month' }" :limit="12" />
      </div>
    </AsTableRoot>
  </ShopPage>
</template>
