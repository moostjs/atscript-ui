@meta.label 'Quote'
export interface QuoteForm {
    @meta.label 'Quantity'
    quantity: string

    @meta.label 'Total'
    @meta.readonly
    @ui.form.fn.value '(v, data, context) => context.total'
    total?: string
}
