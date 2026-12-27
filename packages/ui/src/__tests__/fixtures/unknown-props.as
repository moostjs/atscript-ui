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

@meta.label 'Item'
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
            city: string
        }
    }

    @meta.label 'Items'
    items: StripItem[]

    @meta.label 'Payment'
    pay: StripCard | StripBank
}

/// The other two words, which a form that ignores unknown fields does not follow.
@expect.unknownProps 'error'
export interface ErrorForm {
    title: string

    @expect.unknownProps 'ignore'
    details: {
        method: string
    }
}

/// Default values with a field that the object does not have.
export interface StripDefaults {
    @meta.default '{ "method": "post", "extra": 1 }'
    @expect.unknownProps 'strip'
    details: {
        method: string
    }

    @meta.default '{ "iban": "DE1", "extra": 1 }'
    pay: StripCard | StripBank
}

type Mail = {
    address: string
}

type Consent = {
    agreed: boolean
}

/// A union whose objects say nothing about unknown fields.
export interface PlainUnion {
    contact: Mail | Consent
}
