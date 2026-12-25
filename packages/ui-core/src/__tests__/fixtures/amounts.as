// Amounts stored in the smallest unit of their currency.

@db.table 'amounts'
@db.http.path '/amounts'
export interface AmountRow {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'Currency'
    @db.column.dimension
    currency?: db.currencyCode

    @meta.label 'Total'
    @ui.form.hint 'With tax'
    @db.column.measure
    @db.amount.minor.ref 'currency'
    @expect.min 10
    total: number.int

    @meta.label 'Paid'
    @db.amount.minor.ref 'currency'
    paid?: long

    @meta.label 'Fee'
    @ui.valueHelp.distinct
    @db.column.dimension
    @db.amount.minor 'EUR'
    fee?: number.int

    @db.column.version
    version: number.int
}

// No version column: the last one who saves wins.
@db.table 'amounts_unversioned'
export interface AmountUnversioned {
    @meta.id
    id: number

    currency: db.currencyCode

    @db.amount.minor.ref 'currency'
    total: number.int

    @db.amount.currency.ref 'currency'
    price?: decimal

    unit?: string

    @db.unit.ref 'unit'
    weight?: number
}

@db.table 'amounts_same'
export interface AmountSameRow {
    @meta.id
    id: number

    currency: 'EUR' | 'USD'

    @db.amount.minor.ref 'currency'
    total: number.int
}

export interface AmountOrder {
    @meta.label 'Currency'
    currency?: string

    @ui.form.fn.readonly '(v, data) => data.closed === true'
    @db.amount.minor.ref 'currency'
    total?: number.int

    @db.amount.minor.ref 'currency'
    shares?: number.int[]

    @meta.readonly
    @ui.form.fn.value '(v, data) => (data.total || 0) * 2'
    @db.amount.minor.ref 'currency'
    twice?: number.int

    closed?: boolean

    @meta.label 'Shipping'
    shipping?: {
        currency: string

        @db.amount.minor.ref 'currency'
        cost: number.int
    }

    lines: {
        currency: string

        @ui.form.validate '(v) => v % 5 === 0 || "In steps of 5 cents, not " + v'
        @db.amount.minor.ref 'currency'
        amount: number.int
    }[]

    @db.amount.minor 'EUR'
    tip: number.int | null
}
