@meta.label 'Profile'
export interface ProfileForm {
    @meta.label 'Name'
    @meta.required 'Name is required'
    @meta.description 'As in your passport'
    name: string

    @meta.label 'About you'
    @ui.form.type 'textarea'
    @ui.form.placeholder 'A few words'
    about?: string

    @meta.label 'Seats'
    seats: number

    @meta.label 'Weight'
    @ui.form.suffix 'kg'
    weight?: number

    @meta.label 'Price'
    @ui.form.prefix '$'
    price?: decimal

    @meta.label 'Born'
    @ui.form.type 'date'
    born?: string

    @meta.label 'Newsletter'
    newsletter: boolean

    @meta.label 'Plan'
    @ui.form.type 'select'
    @ui.form.options 'Free', 'free'
    @ui.form.options 'Paid', 'paid'
    plan: string

    @meta.label 'Size'
    @ui.form.type 'radio'
    size: 'S' | 'M' | 'L'

    @meta.label 'Nickname'
    @ui.form.optionalMode 'technical'
    nickname?: string

    @meta.label 'Fixed'
    @meta.readonly
    fixed: string

    @meta.label 'Address'
    address: {
        @meta.label 'City'
        @meta.required 'City is required'
        city: string
    }

    @meta.label 'Billing'
    billing?: {
        @meta.label 'Company'
        company: string
    }

    @ui.form.pushDown
    @ui.form.attr 'text', 'Need help?'
    @ui.form.action 'help', 'Ask us'
    help: ui.action
}

export interface SeatForm {
    @meta.label 'Seats'
    @ui.form.suffix 'pcs'
    seats: number

    @meta.label 'Price'
    price: decimal
}

export interface TwoFieldsForm {
    @meta.label 'First'
    @meta.required 'First is required'
    first: string

    @meta.label 'Second'
    second: string
}

export interface TeamForm {
    @meta.label 'Members'
    @ui.form.label.singular 'member'
    members: {
        @meta.label 'Name'
        @meta.required 'Name is required'
        name: string

        @meta.label 'Shift'
        @ui.form.type 'radio'
        shift: 'day' | 'night'

        @meta.label 'Phones'
        @ui.form.label.singular 'phone'
        phones: string[]
    }[]
}

export interface ListsForm {
    @meta.label 'Words'
    @ui.form.label.singular 'word'
    @expect.maxLength 3
    words: string[]

    @meta.label 'Notes'
    @ui.form.label.singular 'note'
    notes?: string[]

    @meta.label 'Entries'
    @ui.form.label.singular 'entry'
    entries: (string | number)[]

    @meta.label 'Place'
    place?: [number, number]

    @meta.label 'Reference'
    reference?: string | number
}

/// Buttons that name what they add and remove.
export interface ArrayButtonsForm {
    @meta.label 'Words'
    @ui.form.label.singular 'word'
    @ui.array.add.label 'New word'
    @ui.array.remove.label 'Remove word'
    words: string[]

    @meta.label 'People'
    @ui.array.remove.label 'Remove person'
    people: {
        @meta.label 'Name'
        name: string
    }[]

    @meta.label 'Codes'
    @ui.array.add.label 'New code'
    @ui.array.remove.label 'Remove code'
    codes: (string | number)[]

    @meta.label 'Notes'
    @ui.form.label.singular 'note'
    notes: string[]
}

/// Rows that are arrays or tuples themselves.
export interface RowsOfRowsForm {
    @meta.label 'Points'
    @ui.array.remove.label 'Remove point'
    @expect.minLength 1
    points: [number, number][]

    @meta.label 'Mixed'
    mixed: (string | string[])[]

    @meta.label 'Fixed'
    @meta.readonly
    fixed: [number, number][]
}

/// A form that is an array itself.
@meta.label 'Names'
export type NamesForm = string[]

export interface PickersForm {
    @meta.label 'Fruit'
    @ui.form.options 'Apple', 'apple'
    @ui.form.options 'Apricot', 'apricot'
    @ui.form.options 'Banana', 'banana'
    @ui.form.options 'Cherry', 'cherry'
    fruit: string[]

    @meta.label 'Tags'
    @ui.form.type 'tags'
    @expect.array.uniqueItems
    tags: string[]

    @meta.label 'Country'
    @ui.form.type 'ref'
    country?: string

    @meta.label 'Title'
    title: string
}

export interface HiddenForm {
    @meta.label 'Code'
    @meta.required 'Code is missing'
    @ui.form.hidden
    code: string

    @meta.label 'Kind'
    kind: string

    @meta.label 'Details'
    @ui.form.fn.hidden '(v, data) => data.kind !== "long"'
    details: string
}

export interface CustomForm {
    @meta.label 'Stars'
    @ui.form.component 'stars'
    stars: number

    @meta.label 'Unknown'
    @ui.form.component 'nobody'
    unknown: string
}

export interface SecretsForm {
    @meta.label 'Password'
    @ui.form.type 'password'
    @ui.form.autocomplete 'current-password'
    password: string

    @meta.label 'Code'
    @ui.form.autocomplete 'one-time-code'
    code: string

    @meta.label 'Number'
    @ui.form.autocomplete 'one-time-code'
    number?: number
}

/// A computed value whose function reads what is not there yet.
export interface ThrowingForm {
    @meta.label 'Name'
    name: string

    @meta.label 'City'
    @meta.readonly
    @ui.form.fn.value '(v, data) => data.address.city'
    city?: string
}

export interface NumbersForm {
    @meta.label 'Rate'
    rate: number

    @meta.label 'Count'
    count: number.int

    @meta.label 'Count or nothing'
    maybeCount: number.int | null

    @meta.label 'Amount'
    @db.column.precision 12, 2
    amount: decimal
}

@db.table 'tickets'
export interface TicketForm {
    @meta.id
    id?: string

    @meta.label 'Title'
    title: string

    @meta.label 'Note'
    note?: string

    @meta.label 'Total'
    total?: number

    @db.column.version
    version: number
}

/// A default that reads what a new form does not have.
export interface GreedyForm {
    @meta.label 'City'
    @ui.form.fn.value '(v, data, context) => context.home.city'
    city: string
}

/// The first field is a hidden reference, which asks nothing.
export interface HiddenFirstForm {
    @ui.form.hidden
    @ui.form.type 'ref'
    shop?: string

    @meta.label 'Weight'
    weight: number
}

/// Exact texts edited in the one input of `AsNumber`, without a prefix or a suffix.
@meta.label 'Exact'
@ui.form.type 'number'
export type ExactAmount = decimal

export interface ExactNumbersForm {
    @meta.label 'Price'
    @ui.form.type 'number'
    @ui.form.placeholder '0.00'
    @db.column.precision 30, 2
    price?: decimal

    @meta.label 'Sequence'
    @ui.form.type 'number'
    seq?: long

    @meta.label 'Price or nothing'
    @ui.form.type 'number'
    maybe: decimal | null

    @meta.label 'Prices'
    prices?: ExactAmount[]

    @meta.label 'Either'
    either?: ExactAmount | boolean

    @meta.label 'Kept'
    @ui.form.type 'number'
    @meta.readonly
    kept?: decimal

    @meta.label 'Named'
    @ui.form.type 'number'
    @ui.valueLabel 'name'
    @meta.readonly
    named?: decimal

    @ui.form.hidden
    name?: string

    @meta.label 'Off'
    @ui.form.type 'number'
    @ui.form.disabled
    off?: decimal

    @meta.label 'Plain number'
    plain?: number

    @meta.label 'Number or nothing'
    @ui.form.type 'number'
    count: number | null
}

export interface PickersFirstForm {
    @meta.label 'Shop'
    @ui.form.type 'ref'
    shop?: string

    @meta.label 'Country'
    @ui.form.type 'ref'
    country?: string

    @meta.label 'Title'
    title?: string
}
