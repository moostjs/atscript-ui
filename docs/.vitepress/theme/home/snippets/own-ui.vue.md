---
framework: vue
---

```vue:no-line-numbers excerpt
<!-- inside <AsTableRoot url="/api/orders"> -->
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

// #region
const { state } = useTableContext();
// #endregion
</script>

<template>
  <!-- #region -->
  <article
    v-for="order in state.results.value"
    :key="String(order.id)"
  >
    <b>{{ order.id }}</b>
    <h3>€ {{ order.total }}</h3>
    <p>due {{ order.due }}</p>
  </article>
  <!-- #endregion -->
</template>
```
