/// Fields that may be null, with a type of their own.
export interface NullableTypesForm {
    @meta.label 'About'
    @ui.form.type 'textarea'
    about: string | null

    @meta.label 'Pin'
    @ui.form.type 'password'
    pin: string | null

    @meta.label 'Stars'
    @ui.form.type 'number'
    stars: number | null

    @meta.label 'Either'
    @ui.form.type 'either'
    either: string | number

    @meta.label 'Plain'
    plain: string | null
}
