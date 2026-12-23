export interface NumberForm {
    @meta.label 'Rate'
    rate: number

    @meta.label 'Stored with two decimals'
    @db.column.precision 9, 2
    stored: number

    @meta.label 'Rate or nothing'
    maybe: number | null

    @meta.label 'Between'
    @expect.min 0.5
    @expect.max 9.5
    between: number

    @meta.label 'Count'
    count: number.int

    @meta.label 'Marked'
    @expect.int
    marked: number

    @meta.label 'Count or nothing'
    maybeCount: number.int | null

    @meta.label 'Rates'
    rates: number[]
}
