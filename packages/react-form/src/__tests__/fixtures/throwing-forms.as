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

/// Each function throws while the context names it in `fails`; with `letters`, some for what is typed.
@ui.form.fn.title '(data, ctx) => { if (ctx.fails.title || (ctx.fails.letters && data.name.includes("t"))) throw new Error("title"); return "Record " + data.name }'
@ui.form.fn.submit.text '(data, ctx) => { if (ctx.fails.submit) throw new Error("submit"); return "Send " + data.name }'
export interface AnyForm {
    @meta.label 'Name'
    @ui.form.validate '(v) => v !== "nb" || "Not this name"'
    name: string

    @meta.label 'Quantity'
    qty: number

    @meta.label 'Code'
    @ui.form.fn.hint '(v, data, ctx) => { if (ctx.fails.hint || (ctx.fails.letters && v.includes("h"))) throw new Error("hint"); return "Hint " + v + data.qty }'
    @ui.form.fn.placeholder '(v, data, ctx) => { if (ctx.fails.placeholder) throw new Error("placeholder"); return "For " + data.name }'
    @ui.form.fn.classes '(v, data, ctx) => { if (ctx.fails.classes) throw new Error("classes"); return "is-" + data.qty }'
    @ui.form.validate '(v, data) => !v.includes("e") || "No e for " + data.name'
    code: string

    @ui.form.type 'select'
    @ui.form.fn.label '(v, data, ctx) => { if (ctx.fails.label) throw new Error("label"); return "Pick of " + data.name }'
    @ui.form.fn.options '(v, data, ctx) => { if (ctx.fails.options) throw new Error("options"); return ["a", "b", "q" + data.qty] }'
    @ui.form.fn.disabled '(v, data, ctx) => { if (ctx.fails.disabled) throw new Error("disabled"); return data.qty > 6 }'
    pick: string

    @meta.label 'Extra'
    @ui.form.fn.hidden '(v, data, ctx) => { if (ctx.fails.hidden) throw new Error("hidden"); return data.qty % 2 === 1 }'
    extra: string

    @meta.label 'Double'
    @meta.readonly
    @ui.form.fn.value '(v, data, ctx) => { if (ctx.fails.value) throw new Error("value"); return data.qty * 2 }'
    double?: number

    @meta.label 'Lines'
    lines: {
        @ui.form.fn.label '(v, data, ctx) => { if (ctx.fails.line) throw new Error("line"); return "Line of " + data.name }'
        product: string
    }[]
}

/// The label, `hidden` and the rule of a field throw while the context names them in `fails`.
export interface FailingForm {
    @ui.form.hidden
    @ui.form.fn.label '(v, data, ctx) => { if (ctx.fails.label) throw new Error("no label"); return "Name of " + data.box.city }'
    @meta.required 'Name is missing'
    name: string

    @meta.label 'Code'
    @ui.form.fn.hidden '(v, data, ctx) => { if (ctx.fails.hidden) throw new Error("no answer"); return true }'
    @meta.required 'Code is missing'
    code: string

    @meta.label 'Rated'
    @ui.form.validate '(v, data, ctx) => { if (ctx.fails.rule) throw new Error("no rates"); return v !== "x" || "Not x" }'
    rated: string

    @meta.label 'Box'
    @ui.form.hidden
    box: {
        @meta.label 'City'
        @meta.required 'City is missing'
        city: string
    }

    @meta.label 'Place'
    place: {
        @meta.label 'Town'
        @meta.required 'Town is missing'
        town: string
    }
}
