```atscript:no-line-numbers excerpt parts choose
import { Customer } from './customer'

// #region
@meta.label 'Order'
@db.table 'orders'
export interface Order {

  @meta.id
  @meta.label 'No.'
  @ui.form.hidden
  id: number

  @meta.label 'Customer'
  @db.rel.FK
  customerId: Customer.id

  @meta.label 'Total'
  @db.amount.currency 'EUR'
  @ui.table.width '8em'
  total: decimal

  @meta.label 'Status'
  status: 'open' | 'paid' | 'shipped'

  @meta.label 'Due'
  due: string.date
}
// #endregion
```
