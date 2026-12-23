export interface TypedValuesForm {
    @meta.label 'Text'
    text: string

    @ui.form.type 'textarea'
    area: string

    @ui.form.type 'password'
    password: string

    @ui.form.prefix 'p'
    adorned?: string

    count: number

    price: decimal

    either: number | string

    inner: {
        secret: string
    }

    rows: {
        secret: string
    }[]

    pair: [string, string]
}
