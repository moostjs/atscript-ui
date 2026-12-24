/// A hint that looks up what is being typed.
export interface CodeForm {
    @meta.label 'Code'
    @ui.form.fn.hint '(v, data, ctx) => v ? "Country: " + ctx.countries[v].name : "Three letters"'
    @ui.form.validate '(v) => v !== "NO" || "No such code"'
    code: string

    @meta.label 'Note'
    note?: string
}

/// One function of a field throws, the others follow their values.
@ui.form.fn.title '(data, ctx) => "Record " + ctx.records[data.id].label'
export interface PartsForm {
    @meta.label 'Id'
    id: string

    @ui.form.type 'select'
    @ui.form.fn.label '(v, data, ctx) => "Name of " + ctx.records[data.id].label'
    @ui.form.fn.options '(v, data) => data.names'
    @ui.form.fn.disabled '(v, data) => data.isLocked'
    @ui.form.fn.readonly '(v, data) => data.isFixed'
    @ui.form.validate '(v, data) => data.names.includes(v) || "Unknown"'
    name: string

    @meta.label 'Extra'
    @ui.form.fn.hidden '(v, data, ctx) => ctx.records[data.id].isPlain'
    extra: string

    @meta.label 'Secret'
    @ui.form.fn.hidden '(v, data) => data.isLocked'
    secret: string

    @ui.form.hidden
    isLocked: boolean

    @ui.form.hidden
    isFixed: boolean

    @ui.form.hidden
    names: string[]
}

export interface LinesForm {
    @meta.label 'Name'
    name: string

    @ui.form.fn.label '(v, data) => "First is " + data.lines[0].product'
    other: string

    @meta.label 'Lines'
    lines: {
        @meta.label 'Product'
        product: string
    }[]
}

export interface PickForm {
    @meta.label 'Country'
    @ui.form.type 'ref'
    country?: string

    @meta.label 'Title'
    title: string

    @ui.form.fn.label '(v, data, ctx) => "Rate of " + ctx.rates[data.country].label'
    rate: number
}

@meta.label 'Card'
type Card = {
    @meta.label 'Number'
    card: string
}

@meta.label 'Cash'
type Cash = {
    @meta.label 'Amount'
    cash: number
}

export interface SwitchForm {
    @ui.form.fn.label '(v, data) => "Ends " + data.payment.card.slice(-1)'
    first: string

    @ui.form.fn.label '(v, data) => "Gift " + data.gift.text'
    second: string

    @meta.label 'Gift'
    gift?: {
        @meta.label 'Text'
        text?: string
    }

    @meta.label 'Payment'
    payment: Card | Cash
}
