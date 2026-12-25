/// Defaults as they are written, by the type they are for.
export interface DefaultsForm {
    @meta.default 'paid'
    plain: 'open' | 'paid'

    @meta.default '"paid"'
    quoted: 'open' | 'paid'

    @meta.default '2'
    digit: '1' | '2'

    @meta.default '2'
    level: 1 | 2

    @meta.default 'none'
    mixed: number | string

    @meta.default 'null'
    nothing: 'open' | null

    @meta.default 'other'
    refused: 'open' | 'paid'
}

/// Options for types that hold no text.
export interface OptionsForm {
    @ui.form.options 'One', '1'
    @ui.form.options 'Half', '0.5'
    rating: number

    @ui.form.options 'One', '1'
    rounds?: number | null

    @ui.form.options '7'
    sizes: number[]

    @ui.form.options 'First', '1'
    @ui.form.options 'Other', 'x'
    level: 1 | 'x'

    @ui.form.options 'On', 'true'
    active: boolean

    @ui.form.options 'One', '1'
    price: decimal

    @ui.form.options 'One', '1'
    code: string

    @ui.form.options 'One', '1'
    either: number | string

    @ui.form.options 'Many', 'many'
    wrong: number
}
