import { Customer } from './customer'

// One field for each kind. The description names the type that makes the input.
export interface SingleValues {
    @meta.label 'Contact'
    @meta.description 'string'
    @ui.form.grid.colSpan 'half'
    contact: string

    @meta.label 'Parcels'
    @meta.description 'number.int'
    @ui.form.grid.colSpan 'half'
    parcels: number.int

    @meta.label 'Total'
    @meta.description 'decimal'
    @db.amount.currency 'EUR'
    @ui.form.grid.colSpan 'half'
    total: decimal

    @meta.label 'Status'
    @meta.description "'open' | 'paid'"
    @ui.literalLabel 'open', 'Open'
    @ui.literalLabel 'paid', 'Paid'
    @ui.form.grid.colSpan 'half'
    status: 'open' | 'paid'

    @meta.label 'Due'
    @meta.description 'string.day'
    @ui.form.grid.colSpan 'half'
    due: string.day

    @meta.label 'Pick up'
    @meta.description 'number.timestamp'
    @ui.form.grid.colSpan 'half'
    pickUp: number.timestamp

    @meta.label 'Customer'
    @meta.description 'Customer.id with @db.rel.FK'
    @db.rel.FK
    @ui.form.grid.colSpan 'half'
    customerId: Customer.id

    @meta.label 'Gift wrap'
    @meta.description 'boolean'
    @ui.form.grid.colSpan 'half'
    giftWrap: boolean
}

@meta.label 'Card'
interface Card {
    @ui.form.hidden
    kind: 'card'

    @meta.label 'Name on the card'
    holder: string
}

@meta.label 'Invoice'
interface Invoice {
    @ui.form.hidden
    kind: 'invoice'

    @meta.label 'VAT number'
    vat: string
}

@meta.label 'Length'
@ui.form.grid.colSpan 'third'
type Length = number

@meta.label 'Width'
@ui.form.grid.colSpan 'third'
type Width = number

@meta.label 'Height'
@ui.form.grid.colSpan 'third'
type Height = number

export interface SeveralValues {
    @meta.label 'Shipping'
    @meta.description "('road' | 'rail' | 'air')[]"
    @ui.literalLabel 'road', 'Road'
    @ui.literalLabel 'rail', 'Rail'
    @ui.literalLabel 'air', 'Air'
    shipping: ('road' | 'rail' | 'air')[]

    @meta.label 'Send a copy to'
    @meta.description 'string.email[]'
    @ui.form.label.singular 'email'
    copyTo: string.email[]

    @meta.label 'Address'
    @meta.description '{ street: string, city: string }'
    address: {
        @meta.label 'Street'
        @ui.form.grid.colSpan 'half'
        street: string

        @meta.label 'City'
        @ui.form.grid.colSpan 'half'
        city: string
    }

    @meta.label 'Payment'
    @meta.description 'Card | Invoice'
    payment: Card | Invoice

    @meta.label 'Parcel in cm'
    @meta.description '[Length, Width, Height]'
    parcel: [Length, Width, Height]
}
