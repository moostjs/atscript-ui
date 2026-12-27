// Rows for a table with totals.

@db.table 'sales'
export interface Sale {
    @meta.id
    id: number

    @meta.label 'Country'
    @db.column.dimension
    country?: string

    @meta.label 'Channel'
    @db.column.dimension
    @ui.literalLabel 'web', 'Web shop'
    @ui.literalLabel 'store', 'Store'
    channel: 'web' | 'store'

    @meta.label 'Sold at'
    @db.column.dimension
    soldAt: number.timestamp

    // As a service without periods sends it: `2026-03`.
    @meta.label 'Month'
    @db.column.dimension
    soldMonth?: string

    @meta.label 'Currency'
    @db.column.dimension
    currency: db.currencyCode

    @meta.label 'Revenue'
    @db.column.measure
    @db.amount.currency.ref 'currency'
    @db.column.precision 12, 2
    revenue: decimal

    @meta.label 'Score'
    @db.column.measure
    @ui.table.total 'avg'
    score: number
}
