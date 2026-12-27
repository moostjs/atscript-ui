<script setup lang="ts">
import type { FieldFilters } from "@atscript/ui-table";
import {
  AsExportButton,
  AsFilters,
  AsTable,
  AsTableRoot,
  createDefaultCellTypes,
} from "@atscript/vue-table";
import ShopPage from "../ShopPage.vue";

const {
  fields = ["status", "total"],
  filters = {
    status: [
      { type: "eq", value: ["open"] },
      { type: "eq", value: ["paid"] },
    ],
    total: [{ type: "gte", value: ["100"] }],
  },
} = defineProps<{ fields?: string[]; filters?: FieldFilters }>();

const types = createDefaultCellTypes();
</script>

<template>
  <AsTableRoot
    url="/api/orders"
    :types="types"
    :limit="8"
    :filter-fields="fields"
    :filters="filters"
  >
    <ShopPage title="Orders">
      <template #tools>
        <AsExportButton format="xlsx" filename="orders" totals filters />
      </template>
      <div class="shop-filters"><AsFilters /></div>
      <AsTable />
    </ShopPage>
  </AsTableRoot>
</template>
