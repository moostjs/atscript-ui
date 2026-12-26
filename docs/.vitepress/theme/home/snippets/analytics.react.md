---
framework: react
---

```tsx:no-line-numbers excerpt
import {
  AsAnalyticalTable,
  AsChart,
  AsKpis,
  AsTableRoot,
  type FieldFilters,
  type GroupingTotal,
  type KpiTile,
  type TableGroupingInput,
} from "@atscript/react-table";
import { useState } from "react";

const grouping: TableGroupingInput = {
  by: ["country", "channel"],
  totals: ["revenue", "pieces", "shippingCost"].map((field) => ({ fn: "sum", field })),
};
const thisYear: FieldFilters = { soldAt: [{ type: "eq", value: ["year"] }] };
const tiles: KpiTile[] = [
  { total: "revenue", better: "more" },
  { total: "pieces", better: "more" },
  { total: "shippingCost", better: "less" },
];

export function Sales() {
  const [total, setTotal] = useState<string | GroupingTotal>("revenue");
  return (
    // #region
    <AsTableRoot
      url="/api/sales"
      defaultGrouping={grouping}
      defaultFilters={thisYear}
    >
      <AsKpis
        total={total}
        onTotalChange={setTotal}
        tiles={tiles}
        compare="year"
      />
      <AsChart by="soldAt" total={total} />
      <AsChart by="country" total={total} />
      <AsAnalyticalTable />
    </AsTableRoot>
    // #endregion
  );
}
```
