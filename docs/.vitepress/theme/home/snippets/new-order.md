```atscript:no-line-numbers excerpt parts
@meta.label 'Customer'
// #region
@db.rel.FK
customerId: Customer.id
// #endregion

@meta.label 'Lines'
@ui.form.label.singular 'line'
// #region
lines: OrderLine[]
// #endregion

@meta.label 'This is a gift'
gift: boolean

@meta.label 'Card text'
// #region
@ui.form.fn.hidden '(v, data) => !data.gift'
cardText?: string
// #endregion

@meta.label 'Pieces in total'
@meta.readonly
// #region
@ui.form.fn.value '(v, data) => data.lines.reduce((sum, line) => sum + line.pieces, 0)'
piecesTotal: number
// #endregion
```
