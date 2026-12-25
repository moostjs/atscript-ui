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

/// Exact texts edited in the one input of `AsNumber`, without a prefix or a suffix.
@meta.label 'Exact'
@ui.form.type 'number'
export type ExactAmount = decimal

export interface ExactNumbersForm {
    @meta.label 'Price'
    @ui.form.type 'number'
    @ui.form.placeholder '0.00'
    @db.column.precision 30, 2
    price?: decimal

    @meta.label 'Sequence'
    @ui.form.type 'number'
    seq?: long

    @meta.label 'Price or nothing'
    @ui.form.type 'number'
    maybe: decimal | null

    @meta.label 'Prices'
    prices?: ExactAmount[]

    @meta.label 'Either'
    either?: ExactAmount | boolean

    @meta.label 'Kept'
    @ui.form.type 'number'
    @meta.readonly
    kept?: decimal

    @meta.label 'Named'
    @ui.form.type 'number'
    @ui.valueLabel 'name'
    @meta.readonly
    named?: decimal

    @ui.form.hidden
    name?: string

    @meta.label 'Off'
    @ui.form.type 'number'
    @ui.form.disabled
    off?: decimal

    @meta.label 'Plain number'
    plain?: number

    @meta.label 'Number or nothing'
    @ui.form.type 'number'
    count: number | null
}
