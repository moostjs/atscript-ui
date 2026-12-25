/// An order with the rows of another table in its form.
@db.table 'related_orders'
export interface RelatedOrder {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    id: number

    @meta.label 'Note'
    note?: string

    @meta.label 'Lines'
    @ui.form.label.singular 'line'
    @db.rel.from
    lines?: RelatedLine[]

    @db.column.version
    version: number
}

@db.table 'related_lines'
export interface RelatedLine {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    id: number

    @db.rel.FK
    @ui.form.hidden
    orderId?: RelatedOrder.id

    @meta.required
    @meta.label 'Product'
    product: string
}

/// An order with one row of another table in its form.
@db.table 'billed_orders'
export interface BilledOrder {
    @meta.id
    @ui.form.hidden
    id: number

    @meta.label 'Note'
    note?: string

    @db.rel.FK
    @ui.form.hidden
    customerId?: RelatedCustomer.id

    @meta.label 'Customer'
    @ui.form.order 2
    @db.rel.to
    customer?: RelatedCustomer
}

@db.table 'related_customers'
export interface RelatedCustomer {
    @meta.id
    @ui.form.hidden
    id: number

    @meta.label 'Name'
    name: string
}
