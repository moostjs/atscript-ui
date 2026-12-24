---
framework: vue
---

```vue:no-line-numbers excerpt
<script setup lang="ts">
import {
  AsFilters,
  AsPresetPicker,
  AsTableActions,
  AsTableRoot,
  AsWindowTable,
} from "@atscript/vue-table";

const preset = { url: "/api/presets", tableKey: "orders" };
</script>

<template>
  <!-- #region -->
  <AsTableRoot url="/api/orders" :preset="preset" select-all-matching>
    <AsPresetPicker />
    <AsFilters :filter-fields="['status', 'due']" />
    <AsTableActions />
    <AsWindowTable select="multi" row-actions-column="last" />
  </AsTableRoot>
  <!-- #endregion -->
</template>
```
