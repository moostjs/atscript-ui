<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";
import { computed } from "vue";

const { state } = useTableContext();
const page = computed(() => state.pagination.value.page);
const last = computed(() =>
  Math.max(1, Math.ceil(state.totalCount.value / state.pagination.value.itemsPerPage)),
);
const go = (to: number) => (state.pagination.value = { ...state.pagination.value, page: to });
</script>

<template>
  <nav class="shop-pages" aria-label="Pages">
    <button type="button" class="shop-btn" :disabled="page <= 1" @click="go(page - 1)">Back</button>
    <span>Page {{ page }} of {{ last }}, {{ state.totalCount.value }} orders</span>
    <button type="button" class="shop-btn" :disabled="page >= last" @click="go(page + 1)">
      Next
    </button>
  </nav>
</template>
