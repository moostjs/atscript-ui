---
framework: vue
---

```vue:no-line-numbers excerpt
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
// #region
import { Order } from "./order.as";
// #endregion

const types = createDefaultTypes();
// #region
const { def, formData } = createAsFormDef(Order);
// #endregion

function save(order: Order) {
  console.log(order);
}
</script>

<template>
  <!-- #region -->
  <AsForm
    :def="def"
    :form-data="formData"
    :types="types"
    @submit="save"
  />
  <!-- #endregion -->
</template>
```
