// Rows for a table with totals.

@db.table 'sales'
export interface SaleRow {
    @meta.id
    id: number

    @db.column.dimension
    country?: string

    @db.column.dimension
    channel: 'web' | 'shop'

    @db.column.dimension
    isPaid: boolean

    @db.column.dimension
    customerId: number

    @db.column.dimension
    soldAt?: number.timestamp

    // The same as texts: a day, and an instant.
    @db.column.dimension
    soldOn?: string.day

    soldIso?: string.isoDate

    // The month as a text and the year as a number, as services without periods send them.
    @db.column.dimension
    soldMonth?: string

    @db.column.dimension
    soldYear?: number.int

    @db.column.dimension
    @db.column.precision 10, 2
    rate: decimal

    address: {
        @db.column.dimension
        city?: string
    }

    // Upper and lower case are the same, as in every text of MySQL and SQL Server.
    @db.column.dimension
    @db.column.collate 'nocase'
    branch: string

    @db.column.dimension
    currency: db.currencyCode

    @db.column.measure
    @db.amount.currency.ref 'currency'
    @db.column.precision 12, 2
    revenue: decimal

    @db.column.measure
    @db.amount.minor.ref 'currency'
    fee?: number.int

    @db.column.dimension
    unit: string

    @db.column.measure
    @db.unit.ref 'unit'
    weight: number

    @db.column.measure
    score: number

    // The name that `sum(score)` would have.
    sum_score?: number
}
