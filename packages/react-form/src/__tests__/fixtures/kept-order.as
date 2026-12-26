/// An order that somebody goes on with later: with a list, a value the database has as `null`, an
/// amount in cents, a secret, and a version (docs/forms/keep-unfinished.md).
@meta.label 'Order'
@db.table 'kept_orders'
@ui.form.submit.text 'Save'
export interface KeptOrder {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    id: number

    @meta.label 'Note'
    note?: string

    @meta.label 'Tracking code'
    trackingCode?: string

    @meta.label 'Due'
    due?: string.day

    @meta.label 'Fee'
    @db.amount.minor 'EUR'
    fee?: number.int

    @meta.label 'Ship to'
    shipTo: {
        @meta.label 'City'
        city: string

        @meta.label 'Street'
        street?: string
    }

    @meta.label 'Gift'
    gift?: {
        @meta.label 'Card'
        card: string
    }

    @meta.label 'Lines'
    @ui.form.label.singular 'line'
    lines: {
        @meta.label 'Product'
        product: string

        @meta.label 'Pieces'
        pieces: number.int
    }[]

    @meta.label 'API key'
    @db.writeOnly
    apiKey?: string

    @db.column.version
    version: number
}
