// Amounts stored in the smallest unit of their currency.

export interface AmountRow {
    @meta.id
    id: number

    @meta.label 'Currency'
    currency: string

    @meta.label 'Total'
    @db.amount.minor.ref 'currency'
    total: number.int

    @meta.label 'Paid'
    @db.amount.minor.ref 'currency'
    paid?: long

    @meta.label 'Fee'
    @db.amount.minor 'EUR'
    fee: number.int
}
