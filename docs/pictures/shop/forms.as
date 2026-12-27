// Types of forms for pictures that show more than one example of a page does.
export interface Choices {
    @meta.label 'Status'
    @ui.literalLabel 'open', 'Open'
    @ui.literalLabel 'paid', 'Paid in full'
    status: 'open' | 'paid'

    @meta.label 'Shipping'
    @ui.form.type 'radio'
    @ui.literalLabel 'road', 'By road', 'Two or three days.'
    @ui.literalLabel 'air', 'By air', 'The next day, for a small package.'
    shipping: 'road' | 'air'

    @meta.label 'Tags'
    @ui.form.type 'tags'
    tags: string[]

    @meta.label 'Extras'
    @ui.literalLabel 'insurance', 'Insurance'
    @ui.literalLabel 'express', 'Express'
    @ui.literalLabel 'gift', 'Gift wrap'
    extras: ('insurance' | 'express' | 'gift')[]
}

export interface Changed {
    @meta.label 'Due'
    @ui.form.grid.colSpan 'half'
    due: string.day

    @meta.label 'Contact'
    @ui.form.grid.colSpan 'half'
    contact: string

    @meta.label 'Ship to'
    shipTo: {
        @meta.label 'Street'
        @ui.form.grid.colSpan 'half'
        street: string

        @meta.label 'City'
        @ui.form.grid.colSpan 'half'
        city: string
    }

    @meta.label 'Send a copy to'
    @ui.form.label.singular 'email'
    copyTo: string.email[]
}

export interface Levels {
    @meta.label 'Delivery'
    delivery: {
        @meta.label 'Carrier'
        carrier: string

        @meta.label 'Pick up'
        pickUp: {
            @meta.label 'Place'
            place: string

            @meta.label 'Contact'
            contact: {
                @meta.label 'Name'
                name: string
            }
        }
    }
}

@meta.label 'Order'
@ui.form.submit.text 'Place the order'
export interface Refused {
    @meta.label 'Email'
    email: string.email

    @meta.label 'Ship to'
    shipTo: {
        @meta.label 'Street'
        @ui.form.grid.colSpan 'half'
        street: string

        @meta.label 'City'
        @ui.form.grid.colSpan 'half'
        city: string
    }

    @meta.label 'Greeting'
    @ui.form.hidden
    greeting: string
}

@meta.label 'Order'
@ui.form.submit.text 'Place the order'
export interface Actions {
    @meta.label 'Product'
    @ui.form.grid.colSpan 'half'
    product: string

    @meta.label 'Pieces'
    @ui.form.grid.colSpan 'half'
    pieces: number.int

    @meta.label 'Voucher'
    @ui.form.action 'check-voucher', 'Check the voucher'
    voucher?: string

    @ui.form.action 'save-draft', 'Save for later'
    @ui.form.grid.colSpan 'half'
    saveDraft: ui.action

    @ui.form.action 'discard', 'Discard'
    @ui.form.grid.colSpan 'half'
    discard: ui.action

    @ui.form.pushDown
    @ui.form.attr 'text', 'Need help?'
    @ui.form.attr 'align', 'center'
    @ui.form.action 'help', 'Write to us'
    help: ui.action
}

@meta.label 'Postpone the order'
@ui.form.submit.text 'Postpone'
export interface Postpone {
    @meta.label 'New date'
    @meta.required 'When is it due?'
    due: string.day

    @meta.label 'Reason'
    @ui.literalLabel 'stock', 'Not in stock'
    @ui.literalLabel 'customer', 'The customer asked for it'
    reason: 'stock' | 'customer'
}

@meta.label 'New order'
@ui.form.submit.text 'Save'
export interface Named {
    @meta.label 'Due'
    @meta.description 'The day it leaves the house'
    due: string.day

    @meta.label 'Ship to'
    shipTo: {
        @meta.label 'Street'
        street: string
    }

    @meta.label 'Contact'
    contact: string
}
