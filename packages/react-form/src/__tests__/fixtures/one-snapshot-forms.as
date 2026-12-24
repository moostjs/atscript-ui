/// Whatever a function can compute, from a record of the context that the data names.
@ui.form.fn.title '(data, ctx) => "Record " + ctx.records[data.id].label'
@ui.form.fn.submit.text '(data, ctx) => "Save " + ctx.records[data.id].label'
export interface RecordForm {
    @meta.label 'Id'
    id: string

    @ui.form.type 'select'
    @ui.form.fn.label '(v, data, ctx) => ctx.records[data.id].label'
    @ui.form.fn.options '(v, data, ctx) => ctx.records[data.id].names'
    @ui.form.fn.hidden '(v, data, ctx) => ctx.records[data.id].isHidden'
    @ui.form.fn.readonly '(v, data, ctx) => ctx.records[data.id].isFixed'
    @ui.form.validate '(v, data, ctx) => ctx.records[data.id].names.includes(v) || "Unknown"'
    name: string

    @meta.label 'Price'
    price: number

    @meta.label 'Total'
    @meta.readonly
    @ui.form.fn.value '(v, data, ctx) => ctx.records[data.id].rate * data.price'
    total?: number
}

export interface RecordRows {
    @meta.label 'Rows'
    rows: {
        @ui.form.fn.label '(v, data, ctx) => ctx.records[v].label'
        id: string
    }[]
}
