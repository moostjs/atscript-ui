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

    @db.column.measure
    shippedAt?: number.timestamp

    @db.column.measure
    @db.encrypted
    margin?: number

    @ui.table.exclude
    @db.column.dimension
    batch?: string

    note?: string

    customer: {
        @db.column.dimension
        @ui.table.total 'countDistinct'
        email: string

        @db.column.measure
        @ui.table.total 'max'
        age: number
    }
}

/// a table without marks
@db.table 'visits'
@db.http.path '/visits'
export interface Visit {
    @meta.id
    id: number
    page: string
    seconds: number
    at: number.timestamp
}
