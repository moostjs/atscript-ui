// Amounts stored in the smallest unit of their currency.

export interface AmountForm {
    @meta.label 'Currency'
    currency?: string

    @meta.label 'Total'
    @ui.form.hint 'With tax'
    @expect.min 10
    @db.amount.minor.ref 'currency'
    total?: number.int

    @meta.label 'Paid'
    @db.amount.minor.ref 'currency'
    paid?: long

    @meta.label 'Fee'
    @ui.form.attr 'inputmode', 'text'
    @db.amount.minor 'EUR'
    fee?: number.int

    @meta.label 'Balance'
    @meta.readonly
    @db.amount.minor 'EUR'
    balance?: number.int

    @meta.label 'Tip'
    @db.amount.minor 'EUR'
    tip: number.int | null

    @meta.label 'Price'
    @db.amount.currency.ref 'currency'
    price?: decimal

    @meta.label 'Lines'
    lines: {
        @meta.label 'Line currency'
        currency: string

        @meta.label 'Line amount'
        @db.amount.minor.ref 'currency'
        amount: number.int
    }[]
}
