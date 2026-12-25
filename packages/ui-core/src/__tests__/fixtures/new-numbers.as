export interface NewNumbersLine {
    sku: string
    qty: number
}

export interface NewNumbersSize {
    width: number
    height?: number
}

/// Numbers of every kind in a new record, with and without a default.
export interface NewNumbersForm {
    name: string
    @expect.message 'How many?'
    @expect.min 1
    seats: number
    price: decimal
    serial: long
    @meta.default '0'
    discount: number
    limit: number | null
    pair: [number, string]
    lines: NewNumbersLine[]
    scores: number[]
    mixed: (string | number)[]
    @meta.label 'Size'
    size?: NewNumbersSize
    @ui.form.optionalMode 'technical'
    weight?: number
    note?: string | number | NewNumbersSize
}
