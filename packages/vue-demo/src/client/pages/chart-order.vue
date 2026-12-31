<script setup lang="ts">
import { AsChart, AsFilters, AsTableRoot, useTableUrlQuery } from "@atscript/vue-table";
import { useRoute, useRouter } from "vue-router";
import { useMe } from "../api/use-me";
import { createDemoTableComponents, createDemoTableTypes } from "../types/demo-table-types";

// The order of what stands in a chart: months that are a text, days that are a date, and stars.
const types = createDemoTableTypes();
const components = createDemoTableComponents();
const COUNT = { fn: "count", field: "*" } as const;
const { loaded } = useMe();
const urlQuery = useTableUrlQuery(useRoute(), useRouter(), { mode: "push" });
</script>

<template>
  <div
    class="flex flex-col flex-1 min-h-0 min-w-0 overflow-y-auto layer-0"
    data-testid="chart-order-page"
  >
    <AsTableRoot
      v-if="loaded"
      v-model:url-query="urlQuery"
      url="/api/db/tables/reviews"
      :grouping="{}"
      :filter-fields="['orderMonth', 'stars', 'currency']"
      :query-rows="false"
      :types="types"
      :components="components"
    >
      <header class="as-page-header flex-wrap">
        <div class="as-page-header-titles">
          <div class="as-page-header-eyebrow">atscript-ui demo · Charts</div>
          <h1 class="as-page-header-title">Order of a chart</h1>
        </div>
      </header>
      <div class="flex flex-col flex-1 gap-$m px-$l pb-$l min-w-0">
        <div class="flex flex-wrap items-start gap-$s"><AsFilters /></div>
        <div class="as-page-charts shrink-0">
          <AsChart
            name="month"
            :by="{ field: 'orderMonth', period: 'month' }"
            :total-choices="['amount', { total: COUNT, label: 'Reviews' }]"
            :limit="12"
            data-testid="chart-month"
          />
          <AsChart
            by="stars"
            :total="COUNT"
            sort="group"
            label="Reviews by stars"
            data-testid="chart-stars"
          />
          <AsChart
            :by="{ field: 'reviewedOn', period: 'day' }"
            :total="COUNT"
            :limit="31"
            label="Reviews by day"
            data-testid="chart-day"
          />
        </div>
      </div>
    </AsTableRoot>
  </div>
</template>
