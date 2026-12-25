/// Computed fields: `total` reads `sum`, which stands below it.
@meta.label 'Invoice'
@ui.form.fn.submit.text '(data) => "Pay " + data.total'
export interface InvoiceForm {
    @meta.label 'Total'
    @meta.readonly
    @ui.form.fn.value '(v, data) => data.sum + " EUR"'
    total: string

    @meta.label 'Sum'
    @meta.readonly
    @ui.form.fn.value '(v, data) => (data.price ?? 0) * (data.quantity ?? 0)'
    sum: number

    @meta.label 'Price'
    price: number

    @meta.label 'Quantity'
    quantity: number

    @meta.label 'Discount'
    @ui.form.fn.readonly '(v, data) => data.sum < 100'
    @ui.form.fn.value '(v, data) => "none below 100"'
    discount: string

    @ui.form.fn.value '(v, data) => "You pay " + data.total'
    note: ui.paragraph

    @meta.label 'Lines'
    lines: {
        @meta.label 'Product'
        product: string

        @meta.label 'Code'
        @meta.readonly
        @ui.form.fn.value '(v, data, ctx, entry) => entry.field + " of " + data.sum'
        code: string
    }[]

    @meta.label 'Delivery'
    delivery?: {
        @meta.label 'Parcel'
        @meta.readonly
        @ui.form.fn.value '(v, data) => "parcel of " + data.quantity'
        parcel: string
    }

    @meta.label 'Payment'
    payment: {
        @meta.label 'Card'
        card: string

        @meta.label 'Card fee'
        @meta.readonly
        @ui.form.fn.value '(v, data) => "fee for " + data.sum'
        fee: string
    } | {
        @meta.label 'Cash'
        cash: number

        @meta.label 'Cash change'
        @meta.readonly
        @ui.form.fn.value '(v, data) => "change for " + data.sum'
        change: string
    }
}

export interface PlainInvoiceForm {
    @meta.label 'Price'
    price: number
}
