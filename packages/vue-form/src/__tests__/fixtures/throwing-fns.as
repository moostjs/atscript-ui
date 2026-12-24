/// A computed value whose function reads what is not there yet.
export interface ThrowingForm {
    @meta.label 'Name'
    name: string

    @meta.label 'City'
    @meta.readonly
    @ui.form.fn.value '(v, data) => data.address.city'
    city?: string
}

/// Computed values that read what a new form gets only while its defaults are made, and each other.
export interface ThrowingOrder {
    @meta.label 'Title'
    @meta.readonly
    @ui.form.fn.value '(v, data) => data.label.toUpperCase()'
    title: string

    @meta.label 'Label'
    @meta.readonly
    @ui.form.fn.value '(v, data) => data.count.toFixed(0) + " lines"'
    label: string

    @meta.label 'Count'
    @meta.readonly
    @ui.form.fn.value '(v, data) => data.lines.length'
    count: number

    @meta.label 'Lines'
    lines: ThrowingLine[]

    @meta.label 'Boss'
    @ui.form.fn.value '(v, data) => data.team.boss'
    boss: string

    @ui.form.fn.value '(v, data) => "Team " + data.team.name'
    about?: ui.paragraph
}

export interface ThrowingLine {
    @meta.label 'Product'
    product: string

    @meta.label 'Code'
    @meta.readonly
    @ui.form.fn.value '(v, data, ctx, entry) => entry.field + " of " + data.lines.length'
    code: string

    @meta.label 'Shelf'
    @ui.form.fn.value '(v, data) => data.stock.shelf'
    shelf: string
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
