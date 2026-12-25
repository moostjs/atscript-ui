// Amounts stored in the smallest unit of their currency (`@db.amount.minor`).

@db.table 'amt_payments'
export interface AmtPayment {
    @meta.id
    id: number

    @meta.label 'Fee'
    @db.amount.minor 'EUR'
    @expect.min 100
    fee: number.int

    @db.amount.minor 'JPY'
    @expect.max 5000, 'At most 5000 yen'
    yen?: number.int

    @db.amount.minor 'BTC', 8
    coins?: long

    @db.amount.minor 'MILES', 0
    miles?: number.int

    @db.amount.minor 'EUR'
    small?: number.int.int32

    @db.amount.minor 'EUR'
    tip: number.int | null

    @db.amount.minor 'EUR'
    parts?: number.int[]

    @db.amount.minor 'EUR'
    plan?: 500 | 1000

    @db.amount.currency 'EUR'
    price?: decimal
}

@db.table 'amt_invoices'
export interface AmtInvoice {
    @meta.id
    id: number

    currency?: db.currencyCode

    @db.amount.minor.ref 'currency'
    @expect.min 100
    total: number.int

    @db.amount.minor.ref 'currency'
    paid?: long

    @db.amount.minor.ref 'currency', 8
    exact?: long

    @db.amount.minor.ref 'currency'
    shares?: number.int[]

    @meta.readonly
    @db.amount.minor.ref 'currency'
    booked?: number.int

    @meta.label 'Shipping'
    shipping?: {
        currency: string

        @db.amount.minor.ref 'currency'
        cost: number.int
    }

    @db.json
    lines: {
        currency: string

        @db.amount.minor.ref 'currency'
        amount: number.int
    }[]

    @db.column.version
    version: number.int
}

// What a view or another table takes over by reference.
export interface AmtCopies {
    fee: AmtPayment.fee
    fees: AmtPayment.fee[]
    maybe: AmtPayment.fee | null
}
