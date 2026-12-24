---
framework: react
---

```tsx:no-line-numbers excerpt
// inside <AsTableRoot url="/api/orders">
import { useTableState } from "@atscript/react-table";

export function OrderTickets() {
  // #region
  const orders = useTableState((state) => state.results);

  return orders.map((order) => (
    <article key={String(order.id)}>
      <b>{String(order.id)}</b>
      <h3>€ {String(order.total)}</h3>
      <p>due {String(order.due)}</p>
    </article>
  ));
  // #endregion
}
```
