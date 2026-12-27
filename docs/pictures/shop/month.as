/** What was sold in a month, from a server that has the month as a text only. */
@db.table 'months'
@db.http.path '/api/months'
export interface Month {
    @meta.id
    id: number

    @meta.label 'Month'
    @db.column.dimension
    orderMonth: string

    @meta.label 'Revenue'
    @db.column.measure
    @db.amount.currency 'EUR'
    @db.column.precision 10, 2
    revenue: decimal
}
