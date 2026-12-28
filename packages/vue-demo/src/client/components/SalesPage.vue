<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  AsAnalyticalTable,
  AsChart,
  AsExportButton,
  AsFilters,
  AsKpis,
  AsPresetPicker,
  AsTableRoot,
  browserPresets,
  useTableUrlQuery,
  type AsPresetConfig,
  type ChartByChoice,
  type ConfigTab,
  type GroupRowsSetting,
  type GroupingTotal,
  type KpiTile,
  type SystemPresetInput,
  type TableGroupingInput,
} from "@atscript/vue-table";
import { useMe } from "../api/use-me";
import { getDemoTable } from "../domain/tables";
import { areViewsMoved } from "../domain/views-place";
import ChartKinds from "./ChartKinds.vue";
import ViewsPlace from "./ViewsPlace.vue";
import { createDemoTableComponents, createDemoTableTypes } from "../types/demo-table-types";

// A table with totals: key figures on top, then charts, then groups, all over the filters of one table.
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
    content: {
      filters: ["soldAt", "country", "channel", "currency"],
      // Key figures need a period to compare. The user can take it away.
      filterOps: { soldAt: [{ type: "eq", value: ["year"] }] },
    },
  },
];
const tabs: { tab: ConfigTab; title: string; icon: string }[] = [
  { tab: "groups", title: "Groups", icon: "i-as-grouping" },
  { tab: "filters", title: "Filters", icon: "i-as-filter" },
];

// A click on a tile shows its number in the charts.
const tiles: KpiTile[] = [
  { total: "revenue", better: "more" },
  { total: { fn: "count", field: "*" }, label: "Sales", better: "more" },
  { total: "price" }, // neither more nor less is better
  { total: "shippingCost", better: "less" },
];
const total = ref<string | GroupingTotal>("revenue");

// All kinds of charts, to try them out.
const monthKind = ref<"columns" | "line">("columns");
const hasTrend = ref(false);
const countryKind = ref<"bars" | "donut" | "pie">("bars");

// The user can ask the first chart another question, at its title.
const byChoices = computed<ChartByChoice[]>(() => {
  const inTime = { type: monthKind.value, trend: hasTrend.value };
  return [
    { by: { field: "soldAt", period: "month" }, ...inTime },
    { by: { field: "soldAt", period: "quarter" }, ...inTime },
    "country",
    "channel",
  ];
});

// Where a click on a group of the last level leads.
const rowsIn = ref<"inside" | "dialog" | "page">("inside");
const groupRows = computed<GroupRowsSetting>(() => ({ open: rowsIn.value, href: "/sales-list" }));

// Back undoes a step: another level, another order.
const router = useRouter();
const route = useRoute();
const { page } = defineProps<{ page: string }>();
const { label = "Sales", presetsInBrowser = false } = getDemoTable(page) ?? {};
const isFolding = page !== "sales";
const maxVisible = Number(route.params.visible) || undefined;
const { loaded, me } = useMe();
// All three have the same views, for the same `tableKey`, wherever they are.
const isMoved = ref(areViewsMoved());
const preset = computed<AsPresetConfig>(() => ({
  tableKey: "sales",
  systemPresets,
  ...(presetsInBrowser && !isMoved.value
    ? { store: browserPresets({ user: () => me.value?.username }) }
    : { url: "/api/db/_presets" }),
}));
const urlQuery = useTableUrlQuery(route, router, { mode: "push" });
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
      @main-action="(row) => router.push(`/sales/${row.id}/edit`)"
    >
      <template #default="{ state }">
        <header class="as-page-header flex-wrap">
          <div class="as-page-header-titles">
            <div class="as-page-header-eyebrow">atscript-ui demo · Totals</div>
            <h1 class="as-page-header-title">{{ label }}</h1>
          </div>
          <div class="as-page-header-actions flex-wrap max-w-full">
            <AsPresetPicker />
            <!-- The dialog first, then two files at once. -->
            <AsExportButton
              format="xlsx"
              filename="sales"
              content="both"
              totals
              filters
              data-testid="sales-export"
            />
            <AsExportButton direct filename="sales" :csv="{ bom: true }" data-testid="sales-csv">
              <template #default="{ running, text }">{{ running ? text : "CSV" }}</template>
            </AsExportButton>
            <AsExportButton
              direct
              format="xlsx"
              filename="sales"
              content="both"
              totals
              filters
              data-testid="sales-excel"
            >
              <template #default="{ running, text }">{{ running ? text : "Excel" }}</template>
            </AsExportButton>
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
        <ViewsPlace v-if="presetsInBrowser && me" v-model:moved="isMoved" :user="me.username" />
        <div class="flex flex-col flex-1 gap-$m px-$l pb-$l min-w-0">
          <div class="flex flex-wrap items-start gap-$s" data-testid="sales-filters">
            <AsFilters :fold="isFolding" :max-visible="isFolding ? maxVisible : undefined" />
          </div>
          <AsKpis v-model:total="total" compare="year" :tiles="tiles" data-testid="sales-kpis" />
          <div class="as-page-charts shrink-0" data-testid="sales-charts">
            <AsChart
              name="main"
              :by-choices="byChoices"
              :total="total"
              data-testid="sales-chart-month"
            >
              <template #tools>
                <ChartKinds
                  v-model="monthKind"
                  label="Chart by month"
                  :kinds="[
                    ['columns', 'Columns'],
                    ['line', 'Line'],
                  ]"
                />
                <span class="as-segment">
                  <button
                    type="button"
                    class="as-segment-btn"
                    :aria-pressed="hasTrend"
                    @click="hasTrend = !hasTrend"
                  >
                    Trend
                  </button>
                </span>
              </template>
            </AsChart>
            <AsChart
              by="country"
              :total="total"
              :type="countryKind"
              :limit="5"
              data-testid="sales-chart-country"
            >
              <template #tools>
                <ChartKinds
                  v-model="countryKind"
                  label="Chart by country"
                  :kinds="[
                    ['bars', 'Bars'],
                    ['donut', 'Donut'],
                    ['pie', 'Pie'],
                  ]"
                />
              </template>
            </AsChart>
          </div>
          <div class="flex items-center justify-end gap-$s shrink-0 text-callout">
            <span aria-hidden="true">Rows of a group</span>
            <ChartKinds
              v-model="rowsIn"
              label="Rows of a group"
              :kinds="[
                ['inside', 'Inside'],
                ['dialog', 'Dialog'],
                ['page', 'Page'],
              ]"
            />
          </div>
          <div class="flex flex-col grow shrink-0 h-[30em] min-w-0" data-testid="sales-groups">
            <AsAnalyticalTable label="Sales by group" :group-rows="groupRows" />
          </div>
        </div>
      </template>
    </AsTableRoot>
  </div>
</template>
