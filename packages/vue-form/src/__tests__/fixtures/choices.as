/// Choices whose values are no texts, and defaults written as a plain text.
export interface ChoicesForm {
    @meta.label 'Status'
    @meta.default 'paid'
    status: 'open' | 'paid'

    @meta.label 'Rating'
    @ui.form.type 'select'
    @ui.form.options 'One', '1'
    @ui.form.options 'Two', '2'
    rating: number

    @meta.label 'Level'
    @ui.form.type 'radio'
    @ui.form.options 'Low', '1'
    @ui.form.options 'High', '2'
    level: number

    @meta.label 'Sizes'
    @ui.form.options 'Small', '1'
    @ui.form.options 'Large', '2'
    sizes: number[]

    @meta.label 'Wrapped'
    @ui.form.type 'radio'
    wrapped: boolean

    @meta.label 'Insured'
    @ui.form.type 'select'
    insured: boolean
}
