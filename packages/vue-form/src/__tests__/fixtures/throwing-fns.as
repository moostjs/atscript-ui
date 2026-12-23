/// A computed value whose function reads what is not there yet.
export interface ThrowingForm {
    @meta.label 'Name'
    name: string

    @meta.label 'City'
    @meta.readonly
    @ui.form.fn.value '(v, data) => data.address.city'
    city?: string
}
