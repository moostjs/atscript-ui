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

@db.table 'amt_currencies'
export interface AmtCurrency {
    @meta.id
    code: string
}

// What a patch of a changed amount says about its currency.
@db.table 'amt_sales'
export interface AmtSale {
    @meta.id
    id: number

    currency?: db.currencyCode

    @db.amount.minor.ref 'currency'
    total?: number.int

    @db.amount.minor.ref 'currency'
    paid?: long

    @db.amount.minor.ref 'currency'
    shares?: number.int[]

    @db.amount.minor 'EUR'
    fee?: number.int

    @db.rel.FK
    account?: AmtCurrency.code

    @db.amount.minor.ref 'account'
    booked?: number.int

    @ui.form.hidden
    hiddenCurrency?: string

    @db.amount.minor.ref 'hiddenCurrency'
    hidden?: number.int

    @meta.readonly
    shownCurrency?: string

    @db.amount.minor.ref 'shownCurrency'
    shown?: number.int

    @db.writable.create
    firstCurrency?: string

    @db.amount.minor.ref 'firstCurrency'
    first?: number.int

    // the spec adds a `@ui.form.fn.*`, which this package does not compile
    pickedCurrency?: string

    @db.amount.minor.ref 'pickedCurrency'
    picked?: number.int

    @db.amount.currency.ref 'currency'
    price?: decimal | null

    unit?: string

    @db.unit.ref 'unit'
    weight?: number

    @db.unit.ref 'unit'
    volume?: decimal

    @db.unit 'kg'
    tare?: number

    @meta.label 'Sent whole'
    whole?: {
        currency: string

        @db.amount.minor.ref 'currency'
        cost: number.int

        note?: string
    }

    @meta.label 'Merged'
    @db.patch.strategy 'merge'
    merged?: {
        currency: string

        @db.amount.minor.ref 'currency'
        cost: number.int

        note?: string
    }

    @db.patch.strategy 'merge'
    lines?: {
        @expect.array.key
        id: number

        currency: string

        @db.amount.minor.ref 'currency'
        amount?: number.int

        @db.amount.currency.ref 'currency'
        price?: decimal

        unit?: string

        @db.unit.ref 'unit'
        weight?: number

        note?: string
    }[]

    @ui.form.order 9
    @db.rel.from
    refunds?: AmtRefund[]
}

@db.table 'amt_refunds'
export interface AmtRefund {
    @meta.id
    id: number

    @db.rel.FK
    saleId?: AmtSale.id

    currency: string

    @db.amount.minor.ref 'currency'
    amount: number.int
}

// What a view or another table takes over by reference.
export interface AmtCopies {
    fee: AmtPayment.fee
    fees: AmtPayment.fee[]
    maybe: AmtPayment.fee | null
}
