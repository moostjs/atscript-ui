@meta.label 'By card'
type ByCard = {
    @meta.label 'Holder'
    @meta.required 'Who holds the card?'
    holder: string
}

@meta.label 'By transfer'
type ByTransfer = {
    @meta.label 'Bank'
    @meta.required 'Which bank?'
    bank: string
}

@expect.minLength 1, 'Which number?'
type Serial = string

/// One field of each kind, drawn by `<AsField>` and by the components of `own-markup/`.
export interface WholeOrder {
    @meta.label 'Product'
    @meta.required 'Which product?'
    @ui.form.placeholder 'Name or number'
    @meta.description 'As in the catalogue'
    @ui.form.attr 'inputmode', 'search'
    product: string

    @meta.label 'Note'
    note?: string

    @meta.label 'Pieces'
    @expect.min 1, 'At least one'
    @ui.form.fn.hint '(v) => v > 9 ? "That is a lot" : undefined'
    pieces: number.int

    @meta.label 'Price'
    @db.amount.currency 'EUR'
    price: decimal

    @meta.label 'Due'
    @ui.form.type 'date'
    due?: string.date

    @meta.label 'Gift'
    gift: boolean

    @ui.form.fn.label '(v, data) => "Card for " + (data.product || "the gift")'
    @ui.form.fn.hidden '(v, data) => !data.gift'
    @meta.required 'What should it say?'
    card: string

    @meta.label 'Speed'
    @ui.form.type 'select'
    @ui.form.options 'Slow', 'slow'
    @ui.form.options 'Fast', 'fast'
    speed: string

    @meta.label 'Title'
    @meta.readonly
    @ui.form.fn.value '(v, data) => data.pieces + " x " + data.product'
    title?: string

    @meta.label 'Ship to'
    shipTo: {
        @meta.label 'Street'
        street: string

        @meta.label 'City'
        @meta.required 'Which city?'
        city: string
    }

    @meta.label 'Bill to'
    billTo?: {
        @meta.label 'Company'
        @meta.required 'Which company?'
        company: string

        @meta.label 'Line'
        @meta.readonly
        @ui.form.fn.value '(v, data) => "for " + data.product'
        line?: string
    }

    @meta.label 'Serial numbers'
    @ui.form.label.singular 'serial number'
    @expect.maxLength 3, 'At most three'
    serials: Serial[]

    @meta.label 'Contacts'
    @ui.form.label.singular 'contact'
    contacts: {
        @meta.label 'Name'
        @meta.required 'Who?'
        name: string

        @meta.label 'Phones'
        @ui.form.label.singular 'phone'
        phones: string[]
    }[]

    @meta.label 'Size'
    size: [number, number]

    @meta.label 'Payment'
    payment: ByCard | ByTransfer

    @meta.label 'Fixed'
    @meta.readonly
    fixed: {
        @meta.label 'Code'
        code: string

        @meta.label 'Parts'
        parts: string[]
    }
}

export interface PlaceForm {
    @meta.label 'Trip'
    trip: {
        @meta.label 'Country'
        country?: string

        @meta.label 'City'
        @ui.form.type 'ref'
        city: string

        @meta.label 'City name'
        cityName?: string
    }
}

export interface SettingsForm {
    @meta.label 'First'
    @meta.required 'First is missing'
    first: string

    @meta.label 'Second'
    @meta.required 'Second is missing'
    @ui.form.hint 'The second one'
    second: string

    @meta.label 'Extra'
    extra?: {
        @meta.label 'Text'
        text?: string

        @meta.label 'Copy'
        @meta.readonly
        @ui.form.fn.value '(v, data) => "copy of " + data.first'
        copy?: string
    }

    @meta.label 'Other'
    other: {
        @meta.label 'Text'
        text?: string
    }

    @ui.form.action 'help', 'Ask us'
    help: ui.action
}

export interface EmptiedChoice {
    @meta.label 'Choice'
    choice?: string | number

    @meta.label 'Note'
    note?: string
}

export interface ControlsForm {
    @meta.label 'Currency'
    currency?: string

    @meta.label 'Total'
    @db.amount.minor.ref 'currency'
    @expect.min 100
    total?: number.int

    @meta.label 'Weight'
    weight: number

    @meta.label 'City'
    @ui.form.type 'select'
    city?: string

    cityName?: string
}
