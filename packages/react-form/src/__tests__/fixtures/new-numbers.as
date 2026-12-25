/// Numbers of a new record: required ones, and optional ones to switch on or add.
export interface NewNumbersForm {
    @meta.label 'Seats'
    @expect.message 'How many?'
    seats: number

    @meta.label 'Weight'
    @ui.form.optionalMode 'technical'
    weight?: number

    @meta.label 'Fee'
    @ui.form.optionalMode 'technical'
    fee?: decimal

    @meta.label 'Extra'
    extra?: string | number

    @meta.label 'Mixed'
    @ui.form.label.singular 'part'
    mixed: (string | number)[]
}
