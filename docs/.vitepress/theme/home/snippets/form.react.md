---
framework: react
---

```tsx:no-line-numbers excerpt
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
// #region
import { Order } from "./order.as";
// #endregion

const types = createDefaultTypes();

export function OrderForm() {
  // #region
  const { def, formData } = useAsFormDef(Order);
  // #endregion

  function save(order: Order) {
    console.log(order);
  }

  return (
    // #region
    <AsForm
      def={def}
      formData={formData}
      types={types}
      onSubmit={save}
    />
    // #endregion
  );
}
```
