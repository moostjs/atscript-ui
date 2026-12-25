/// Fields that choose their on-screen keyboard.
export interface KeypadForm {
    @meta.label 'Number'
    @ui.form.attr 'inputmode', 'text'
    num: number

    @meta.label 'Integer'
    @ui.form.attr 'inputmode', 'text'
    int: number.int

    @meta.label 'Degrees'
    @ui.form.attr 'inputmode', 'text'
    @ui.form.suffix 'C'
    degrees: number

    @meta.label 'Decimal'
    @ui.form.attr 'inputmode', 'text'
    dec: decimal

    @meta.label 'Nullable decimal'
    @ui.form.attr 'inputmode', 'text'
    maybe: decimal | null

    @meta.label 'Plain decimal'
    @ui.form.attr 'inputmode', 'text'
    @ui.form.type 'number'
    plain: decimal

    @meta.label 'Long'
    @ui.form.attr 'inputmode', 'text'
    seq: long

    @meta.label 'Pin'
    @ui.form.attr 'inputmode', 'numeric'
    pin: string

    @meta.label 'Price'
    price: decimal
}
