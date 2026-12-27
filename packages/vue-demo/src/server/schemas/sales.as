import { CustomersTable } from './customers'
import { UsersTable } from './users'

/// Sales of two years, for a table with totals: groups by country, channel or month, amounts in
/// several currencies and quantities in pieces and kilograms.
@db.table 'sales'
@db.http.offline 'all'
export interface SalesTable {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'Sold at'
    @db.column.dimension
    @db.index.plain 'sales_sold_at_idx'
    @ui.table.period 'month'
    @ui.form.grid.colSpan 'half'
    soldAt: number.timestamp

    @meta.label 'Country'
    @meta.description 'Empty when the customer gave no address'
    @db.column.dimension
    @db.index.fulltext 'sales_search'
    @ui.valueHelp.distinct
    @ui.form.grid.colSpan 'half'
    country?: string

    @meta.label 'Channel'
    @db.column.dimension
    @ui.literalLabel 'web', 'Web shop'
    @ui.literalLabel 'store', 'Store'
    @ui.literalLabel 'partner', 'Partner'
    @ui.form.grid.colSpan 'half'
    channel: 'web' | 'store' | 'partner'

    @meta.label 'Product line'
    @db.column.dimension
    @db.index.fulltext 'sales_search'
    @ui.valueHelp.distinct
    @ui.form.grid.colSpan 'half'
    productLine: string

    @meta.label 'Sales person'
    @meta.description 'Empty for the web shop'
    @db.column.dimension
    @db.rel.FK
    @ui.form.grid.colSpan 'half'
    sellerId?: UsersTable.id

    @meta.label 'Customer'
    @db.column.dimension
    @db.rel.FK
    @ui.table.total 'countDistinct'
    @ui.form.grid.colSpan 'half'
    customerId: CustomersTable.id

    @meta.label 'Currency'
    @db.column.dimension
    @ui.valueHelp.distinct
    @ui.form.grid.colSpan 'half'
    currency: db.currencyCode

    @meta.label 'Revenue'
    @db.amount.currency.ref 'currency'
    @db.column.precision 12, 2
    @db.column.measure
    @ui.form.grid.colSpan 'half'
    revenue: decimal

    @meta.label 'Price'
    @meta.description 'For one piece or one kilogram'
    @db.amount.currency.ref 'currency'
    @db.column.precision 10, 2
    @db.column.measure
    @ui.table.total 'avg'
    @ui.form.grid.colSpan 'half'
    price: decimal

    @meta.label 'Unit'
    @db.column.dimension
    @ui.literalLabel 'pcs', 'Pieces'
    @ui.literalLabel 'kg', 'Kilograms'
    @ui.form.grid.colSpan 'half'
    unit: 'pcs' | 'kg'

    @meta.label 'Quantity'
    @db.unit.ref 'unit'
    @db.column.precision 10, 1
    @db.column.measure
    @ui.form.grid.colSpan 'half'
    quantity: decimal

    @meta.label 'Parcels'
    @db.column.measure
    @ui.form.grid.colSpan 'half'
    parcels: number.int

    @meta.label 'Shipping cost'
    @db.amount.currency.ref 'currency'
    @db.column.precision 10, 2
    @db.column.measure
    @ui.form.grid.colSpan 'half'
    shippingCost: decimal
}
