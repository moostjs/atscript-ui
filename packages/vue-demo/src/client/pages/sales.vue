<script setup lang="ts">
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  AsAnalyticalTable,
  AsChart,
  AsFilters,
  AsNumbers,
  AsPresetPicker,
  AsTableRoot,
  useTableUrlQuery,
  type ConfigTab,
  type GroupingTotal,
  type SystemPresetInput,
  type TableGroupingInput,
} from "@atscript/vue-table";
import { useMe } from "../api/use-me";
import ChartKinds from "../components/ChartKinds.vue";
import { createDemoTableComponents, createDemoTableTypes } from "../types/demo-table-types";

// A table with totals: numbers on top, then charts, then groups, all over the filters of one table.
// A click in a chart sets such a filter. Only a group shows single rows, in a table of their own:
// `:query-rows="false"`.
const types = createDemoTableTypes();
const components = createDemoTableComponents();
const grouping: TableGroupingInput = {
  by: ["country", "channel", "soldAt"],
  totals: [
    { fn: "sum", field: "revenue" },
    { fn: "avg", field: "price" },
    { fn: "sum", field: "quantity" },
    { fn: "count", field: "*" },
  ],
};
const systemPresets: SystemPresetInput[] = [
  {
    id: "standard",
    label: "Standard",
    content: { filters: ["soldAt", "country", "channel", "currency"] },
  },
];
const preset = { url: "/api/db/_presets", tableKey: "sales", systemPresets };
const tabs: { tab: ConfigTab; title: string; icon: string }[] = [
  { tab: "groups", title: "Groups", icon: "i-as-grouping" },
  { tab: "columns", title: "Columns", icon: "i-as-columns" },
  { tab: "filters", title: "Filters", icon: "i-as-filter" },
  { tab: "sorters", title: "Sorters", icon: "i-as-sorters" },
];

// All kinds of charts, to try them out.
const monthKind = ref<"columns" | "line">("columns");
const hasTrend = ref(false);
const countryKind = ref<"bars" | "donut" | "pie">("bars");
// An average has no parts: its donut is drawn as bars.
const countryTotals: { text: string; total: GroupingTotal }[] = [
  { text: "Revenue", total: { fn: "sum", field: "revenue" } },
  { text: "Average price", total: { fn: "avg", field: "price" } },
  { text: "Rows", total: { fn: "count", field: "*" } },
];
const countryTotal = ref(countryTotals[0]!.total);

// Back undoes a step: another level, another order.
const urlQuery = useTableUrlQuery(useRoute(), useRouter(), { mode: "push" });
const { loaded } = useMe();
</script>

<template>
  <div
    class="flex flex-col flex-1 min-h-0 min-w-0 overflow-y-auto layer-0"
    data-testid="sales-page"
  >
    <div v-if="!loaded" class="flex-1 grid place-items-center text-current/60" aria-busy="true">
      Loading…
    </div>
    <AsTableRoot
      v-else
      v-model:url-query="urlQuery"
      url="/api/db/tables/sales"
      :grouping="grouping"
      :query-rows="false"
      :types="types"
      :components="components"
      :preset="preset"
    >
      <template #default="{ state }">
        <header class="as-page-header flex-wrap">
          <div class="as-page-header-titles">
            <div class="as-page-header-eyebrow">atscript-ui demo · Totals</div>
            <h1 class="as-page-header-title">Sales</h1>
          </div>
          <div class="as-page-header-actions">
            <AsPresetPicker />
            <button type="button" class="as-page-toolbar-btn" @click="state.query()">
              <span class="i-as-refresh" aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <div class="as-page-toolbar-island">
              <button
                v-for="{ tab, title, icon } of tabs"
                :key="tab"
                type="button"
                class="as-page-toolbar-island-btn"
                :title="title"
                @click="state.showConfigDialog(tab)"
              >
                <span :class="icon" aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>
        <div class="flex flex-col flex-1 gap-$m px-$l pb-$l min-w-0">
          <div class="flex flex-wrap items-start gap-$s" data-testid="sales-filters">
            <AsFilters />
          </div>
          <AsNumbers data-testid="sales-numbers" />
          <div class="as-page-charts shrink-0" data-testid="sales-charts">
            <div class="flex flex-col gap-$s min-w-0">
              <div class="flex flex-wrap items-center gap-x-$m gap-y-$xs min-h-fingertip-l">
                <ChartKinds
                  v-model="monthKind"
                  label="Chart by month"
                  :kinds="[
                    ['columns', 'Columns'],
                    ['line', 'Line'],
                  ]"
                />
                <label class="inline-flex items-center gap-$xs cursor-pointer">
                  <input v-model="hasTrend" type="checkbox" />
                  Trend
                </label>
              </div>
              <AsChart
                :by="{ field: 'soldAt', period: 'month' }"
                total="revenue"
                :type="monthKind"
                :trend="hasTrend"
                class="grow"
                data-testid="sales-chart-month"
              />
            </div>
            <div class="flex flex-col gap-$s min-w-0">
              <div class="flex flex-wrap items-center gap-x-$m gap-y-$xs min-h-fingertip-l">
                <ChartKinds
                  v-model="countryKind"
                  label="Chart by country"
                  :kinds="[
                    ['bars', 'Bars'],
                    ['donut', 'Donut'],
                    ['pie', 'Pie'],
                  ]"
                />
                <select
                  v-model="countryTotal"
                  aria-label="Total by country"
                  class="scope-primary layer-0 i8-bare h-fingertip-m px-$xs text-callout cursor-pointer"
                >
                  <option v-for="{ text, total } of countryTotals" :key="text" :value="total">
                    {{ text }}
                  </option>
                </select>
              </div>
              <AsChart
                by="country"
                :total="countryTotal"
                :type="countryKind"
                :limit="5"
                class="grow"
                data-testid="sales-chart-country"
              />
            </div>
          </div>
          <div class="flex flex-col grow shrink-0 h-[30em] min-w-0" data-testid="sales-groups">
            <AsAnalyticalTable label="Sales by group" />
          </div>
        </div>
      </template>
    </AsTableRoot>
  </div>
</template>
