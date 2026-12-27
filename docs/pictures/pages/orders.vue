<script setup lang="ts">
import type { FieldFilters } from "@atscript/ui-table";
import {
  AsExportButton,
  AsFilters,
  AsPresetPicker,
  AsTable,
  AsTableActions,
  AsTableRoot,
  browserPresets,
  type CellStatusMap,
  createDefaultCellTypes,
  type QuickViewMap,
  STANDARD_PRESET_ID,
  type SystemPresetInput,
  type UiStatus,
} from "@atscript/vue-table";
import ShopPage from "../ShopPage.vue";
import TablePages from "../TablePages.vue";

const {
  url = "/api/orders",
  fields = ["status", "total"],
  filters = {
    status: [
      { type: "eq", value: ["open"] },
      { type: "eq", value: ["paid"] },
    ],
    total: [{ type: "gte", value: ["100"] }],
  },
  columns,
  sorters,
  selected,
  limit = 8,
  tools = "export",
  pages,
  actions,
  matching,
  quick,
  status,
  views,
  viewsIn = "server",
} = defineProps<{
  url?: string;
  fields?: string[];
  filters?: FieldFilters;
  columns?: string[];
  sorters?: { field: string; direction: "asc" | "desc" }[];
  /** The numbers of the selected orders. Without them there are no boxes. */
  selected?: number[];
  limit?: number;
  /** What stands beside the title. */
  tools?: "export" | "settings" | "none";
  /** With "Back" and "Next" below. */
  pages?: boolean;
  /** The buttons of the server: above the table and in each row. */
  actions?: boolean;
  /** A press on a customer shows the key facts. */
  quick?: boolean;
  /** The user may select all matching rows. */
  matching?: boolean;
  /** Says which cells and rows are good or bad. */
  status?: boolean;
  /** The menu of the saved views. */
  views?: boolean;
  viewsIn?: "server" | "browser";
}>();

const types = createDefaultCellTypes();
const quickView: QuickViewMap = {
  customerId: { fields: ["contact", "since", "openAmount"], href: "/customers/$1" },
};

type Row = Record<string, unknown>;
const STATUSES: Record<string, UiStatus> = { paid: "good", shipped: "info" };
const isOverdue = (row: Row) => row.status === "open" && String(row.due) < "2026-08-19";
const cellStatus: CellStatusMap<Row> = {
  status: (row) => STATUSES[String(row.status)],
  due: (row) => (isOverdue(row) ? { status: "error", text: "Overdue" } : undefined),
};
const rowStatus = (row: Row) => (isOverdue(row) ? ("error" as const) : undefined);

const systemPresets: SystemPresetInput[] = [
  { id: STANDARD_PRESET_ID, label: "All orders", content: {} },
  {
    id: "open",
    label: "Open",
    content: { filterOps: { status: [{ type: "eq", value: ["open"] }] } },
  },
];
const preset = {
  ...(viewsIn === "browser" ? { store: browserPresets() } : { url: "/api/presets" }),
  tableKey: "orders",
  systemPresets,
};

const select = selected ? "multi" : "none";
</script>

<template>
  <AsTableRoot
    v-slot="{ showConfigDialog }"
    :url="url"
    :types="types"
    :limit="limit"
    :filter-fields="fields"
    :filters="filters"
    :column-names="columns"
    :sorters="sorters"
    :selected-rows="selected"
    :row-value-fn="(row: Row) => row.id"
    :select-all-matching="matching"
    :preset="views ? preset : undefined"
  >
    <ShopPage title="Orders">
      <template #tools>
        <AsPresetPicker v-if="views" />
        <AsExportButton
          v-else-if="tools === 'export'"
          format="xlsx"
          filename="orders"
          totals
          filters
        />
        <button
          v-else-if="tools === 'settings'"
          type="button"
          class="shop-btn"
          @click="showConfigDialog()"
        >
          Settings
        </button>
      </template>
      <div v-if="fields.length" class="shop-filters"><AsFilters /></div>
      <div v-if="actions" class="shop-actions"><AsTableActions /></div>
      <AsTable
        :select="select"
        :quick-view="quick ? quickView : undefined"
        :row-actions-column="actions && 'last'"
        :cell-status="status ? cellStatus : undefined"
        :row-status="status ? rowStatus : undefined"
      />
      <TablePages v-if="pages" />
    </ShopPage>
  </AsTableRoot>
</template>
