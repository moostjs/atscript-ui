The types that `order.md` and `new-order.md` refer to. The page does not show them: they are here for
`pnpm docs:examples`.

```atscript
@meta.label 'Customer'
@db.table 'customers'
@db.http.path '/api/customers'
export interface Customer {
  @meta.id
  id: number

  @meta.label 'Name'
  @ui.dict.label
  name: string

  @meta.label 'City'
  @ui.dict.descr
  city: string
}

@meta.label 'Order line'
export interface OrderLine {
  @meta.label 'Product'
  @ui.form.grid.colSpan '7'
  product: string

  @meta.label 'Pieces'
  @ui.form.grid.colSpan '5'
  pieces: number.int
}
```
