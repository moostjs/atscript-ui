@db.table 'sales'
@db.http.path '/sales'
export interface Sale {
    @meta.id
    id: number

    @db.column.dimension
    country: string

    @db.column.dimension
    @ui.table.period 'quarter'
    soldAt: number.timestamp

    @db.column.measure
    revenue: decimal

    @db.column.measure
    @ui.table.total 'avg'
    price?: number

    customer: {
        @db.column.dimension
        @ui.table.total 'countDistinct'
        email: string

        @db.column.measure
        @ui.table.total 'max'
        age: number
    }
}
