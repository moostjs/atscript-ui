// The fields that `formatFieldValue` writes without a table.

@db.table 'fv_customers'
@db.http.path '/api/fv-customers'
export interface FvCustomer {
    @meta.id
    id: number

    @ui.dict.label
    name: string

    @ui.dict.attr
    city?: string

    @db.rel.from
    invoices?: FvInvoice[]
}

@db.table 'fv_invoices'
export interface FvInvoice {
    @meta.id
    id: number

    @ui.literalLabel 'draft', 'Draft'
    @ui.literalLabel 'open', 'To be paid'
    status: 'draft' | 'open' | 'void'

    isSent: boolean

    @ui.literalLabel 'true', 'Paid'
    @ui.literalLabel 'false', 'Not paid'
    isPaid: boolean

    currency: db.currencyCode

    @db.amount.currency.ref 'currency'
    @db.column.precision 12, 2
    amount: decimal

    @db.amount.minor.ref 'currency'
    fee?: number.int

    @db.amount.minor 'EUR'
    tip?: number.int | null

    @db.amount.minor 'EUR'
    parts?: number.int[]

    unit?: string

    @db.unit.ref 'unit'
    weight?: number

    @db.unit '%'
    @db.column.precision 5, 1
    vat?: number

    @db.column.precision 10, 3
    rate?: number

    dueOn: string.date

    paidOn?: string.day

    sentAt?: number.timestamp

    createdAt: string.isoDate

    @ui.table.type 'relative'
    seenAt?: number.timestamp | null

    tags: string[]

    @ui.literalLabel 'post', 'By post'
    channels: ('mail' | 'post')[]

    @db.rel.FK
    @ui.valueLabel 'customerName'
    @ui.valueHelp.fill 'customerName', 'name'
    customerId: FvCustomer.id

    customerName?: string

    priority?: 'low' | 'high' | null

    note?: string | null

    @ui.table.exclude
    internal?: string

    @ui.type 'password'
    @meta.sensitive
    secret?: string

    @ui.form.action 'resend', 'Send again'
    resend?: ui.action

    address: {
        @ui.literalLabel 'NL', 'Netherlands'
        country: 'NL' | 'DE'

        city: string

        currency: string

        @db.amount.currency.ref 'currency'
        rent?: decimal
    }

    @db.json
    lines: {
        currency: string

        @db.amount.minor.ref 'currency'
        amount: number.int

        @ui.literalLabel 'h', 'Hours'
        kind: 'h' | 'pc'

        discounts?: {
            code: string
        }[]
    }[]

    @db.json
    extras?: {
        label: string
    }[] | null

    @db.rel.to
    customer?: FvCustomer

    @db.column.version
    version: number.int
}

export interface FvCategory {
    name: string

    parent?: FvCategory

    children?: FvCategory[]
}
