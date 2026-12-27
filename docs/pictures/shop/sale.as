@meta.label 'Sale'
@db.table 'sales'
@db.http.path '/api/sales'
export interface Sale {
    @meta.id
    @meta.label 'No.'
    @ui.table.width '6em'
    id: number

    @meta.label 'Country'
    @ui.table.width '8em'
    @db.column.dimension
    country?: string

    @meta.label 'Channel'
    @ui.literalLabel 'store', 'Store'
    @ui.literalLabel 'web', 'Web shop'
    @db.column.dimension
    channel: 'store' | 'web'

    @meta.label 'Sold at'
    @ui.table.width '14.5em'
    @db.column.dimension
    soldAt: number.timestamp

    @meta.label 'Currency'
    @db.column.dimension
    currency: db.currencyCode

    @meta.label 'Revenue'
    @ui.table.width '8em'
    @db.column.measure
    @db.amount.currency.ref 'currency'
    @db.column.precision 10, 2
    revenue: decimal

    @meta.label 'Shipping cost'
    @db.column.measure
    @db.amount.currency.ref 'currency'
    @db.column.precision 10, 2
    shippingCost: decimal

    @meta.label 'Parcels'
    @ui.table.width '7em'
    @db.column.measure
    parcels: number.int
}
