/// Functions that read what a new form's data does not have yet, each what the next one computes.
export interface OrderForm {
    @meta.readonly
    @ui.form.fn.value '(v, data) => data.label.toUpperCase()'
    title: string

    @meta.readonly
    @ui.form.fn.value '(v, data) => data.count.toFixed(0) + " lines"'
    label: string

    @meta.readonly
    @ui.form.fn.value '(v, data) => data.lines.length'
    count: number

    lines: string[]
}

export interface PartRow {
    name: string

    @ui.form.fn.value '(v, data) => data.stock.shelf'
    shelf: string

    @meta.readonly
    @ui.form.fn.value '(v, data, ctx, entry) => entry.field + " of " + data.parts.length'
    code: string
}

export interface Box {
    size: number

    @ui.form.fn.value '(v, data) => data.stock.colour'
    colour: string
}

/// Functions that never get what they read.
export interface BrokenForm {
    @meta.label 'Name'
    name: string

    @meta.label 'Boss'
    @ui.form.fn.value '(v, data) => data.team.boss'
    boss: string

    @ui.form.fn.value '(v, data) => data.team.address'
    address: {
        @ui.form.fn.value '(v, data) => data.team.city'
        city: string
    }

    @meta.readonly
    @ui.form.fn.value '(v, data) => data.team.name'
    team_name: string

    parts: PartRow[]

    @ui.form.optionalMode 'technical'
    @ui.form.fn.value '(v, data) => data.team.size'
    size?: number

    codes: CodeText[]

    @meta.label 'Box'
    box?: Box

    pack: string | Box

    place: [number, CodeText]

    @ui.form.fn.value '(v, data) => "about " + data.team.name'
    about: ui.paragraph
}

@ui.form.fn.value '(v, data) => data.team.code'
export type CodeText = string

/// Whether it is disabled throws, or what it lists; the texts read neither.
export interface LockedForm {
    @ui.form.fn.label '(v, data) => "Of " + data.name'
    @ui.form.fn.hint '(v, data, ctx, entry) => "Now " + v + (data.asks && entry.disabled ? "!" : "")'
    @ui.form.fn.disabled '(v, data) => data.lock.isOn'
    @ui.form.fn.options '(v, data) => data.names.slice()'
    title: string

    name: string

    asks?: boolean

    lock?: {
        isOn: boolean
    }

    names?: string[]
}

/// The label throws, the others of the field do not.
export interface LabelledForm {
    @ui.form.fn.label '(v, data) => "Of " + data.owner.name'
    @ui.form.fn.placeholder '(v, data) => data.lock ? "Locked" : "Open"'
    @ui.form.fn.disabled '(v, data) => !!data.lock'
    title: string

    lock?: boolean

    owner?: {
        name: string
    }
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
}
