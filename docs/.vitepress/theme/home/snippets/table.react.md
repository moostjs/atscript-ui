---
framework: react
---

```tsx:no-line-numbers excerpt
import {
  AsFilters,
  AsPresetPicker,
  AsTableActions,
  AsTableRoot,
  AsWindowTable,
} from "@atscript/react-table";

const preset = { url: "/api/presets", tableKey: "orders" };

export function Orders() {
  return (
    // #region
    <AsTableRoot url="/api/orders" preset={preset} selectAllMatching>
      <AsPresetPicker />
      <AsFilters filterFields={["status", "due"]} />
      <AsTableActions />
      <AsWindowTable select="multi" rowActionsColumn="last" />
    </AsTableRoot>
    // #endregion
  );
}
```
