@meta.label 'Card'
@expect.unknownProps 'strip'
interface StripCard {
    @expect.minLength 4
    card: string
}

@meta.label 'Bank'
@expect.unknownProps 'strip'
interface StripBank {
    iban: string
}

@expect.unknownProps 'strip'
interface StripItem {
    @expect.minLength 2
    sku: string
}

/// Objects whose unknown fields the server takes out, at every place of a form.
@expect.unknownProps 'strip'
export interface StripForm {
    @meta.required 'A title is required'
    title: string

    @meta.label 'Details'
    @expect.unknownProps 'strip'
    details: {
        method: string

        @meta.label 'Place'
        @expect.unknownProps 'strip'
        place: {
            @expect.minLength 2
            city: string
        }
    }

    @meta.label 'Items'
    items: StripItem[]

    @meta.label 'Payment'
    pay: StripCard | StripBank
}
