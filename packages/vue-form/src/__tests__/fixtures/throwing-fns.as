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
