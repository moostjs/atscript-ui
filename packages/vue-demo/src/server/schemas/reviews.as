/// Reviews of orders. The month is a text and the day a date, as many services send them, so a
/// chart over them needs no periods from the server.
@db.table 'reviews'
export interface ReviewsTable {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'Order month'
    @meta.description 'Empty when the order is not known'
    @db.column.dimension
    @ui.valueHelp.distinct
    orderMonth?: string

    @meta.label 'Reviewed on'
    @db.column.dimension
    reviewedOn: string.day

    @meta.label 'Stars'
    @db.column.dimension
    stars: number.int

    @meta.label 'Currency'
    @db.column.dimension
    @ui.valueHelp.distinct
    currency: db.currencyCode

    @meta.label 'Order value'
    @db.amount.currency.ref 'currency'
    @db.column.precision 10, 2
    @db.column.measure
    amount: decimal
}
