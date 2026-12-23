type Parcel = {
    @meta.label 'Speed'
    @ui.form.options 'slow'
    @ui.form.options 'fast'
    speed: ui.radio
}

export interface RadioGroupsForm {
    rows: Parcel[]

    @meta.label 'There'
    there: Parcel

    @meta.label 'Back'
    back: Parcel
}
