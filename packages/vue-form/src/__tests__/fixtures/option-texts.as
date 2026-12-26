/// Choices with a sentence that explains them, in radios

@ui.literalLabel 'invoice', 'Invoice', 'Still to be paid.'
@ui.literalLabel 'receipt', 'Receipt', 'Already paid, for example in a shop.'
@ui.literalLabel 'other', 'Other'
export type DocumentKind = 'invoice' | 'receipt' | 'other'

type Part = {
    @meta.label 'Kind'
    @ui.form.type 'radio'
    kind?: DocumentKind
}

export interface OptionTextsForm {
    @meta.label 'Document'
    @ui.form.type 'radio'
    document?: DocumentKind

    parts: Part[]

    @meta.label 'Level'
    @ui.form.fn.options '(v, data, context) => context.levels'
    level?: ui.radio

    @meta.label 'City'
    @ui.form.placeholder 'Choose…'
    @ui.form.fn.options '(v, data, context) => context.cities'
    city?: ui.select

    @meta.label 'Stop'
    @ui.form.type 'radio'
    @ui.form.fn.options '(v, data, context) => context.stops'
    stop?: number

    @meta.label 'Stops'
    @ui.form.fn.options '(v, data, context) => context.cities'
    stops?: string[]

    @meta.label 'Flat'
    @ui.form.type 'select'
    flat?: 'a' | 'b'

    @meta.label 'Plain'
    @ui.form.type 'radio'
    plain?: 'a' | 'b'
}
