@meta.label 'Card payment'
type PaidByCard = {
    @meta.label 'Card'
    card: string

    @meta.label 'Card fee'
    @meta.readonly
    @ui.form.fn.value '(v, data) => "card fee " + data.qty'
    cardFee?: string
}

@meta.label 'Cash payment'
type PaidInCash = {
    @meta.label 'Cash'
    cash: number

    @meta.label 'Cash fee'
    @meta.readonly
    @ui.form.fn.value '(v, data) => "cash fee " + data.qty'
    cashFee?: string
}

/// Computed values wherever a record can hold one; all of them read `qty` or `price`.
export interface BillForm {
    @meta.label 'Note'
    note?: string

    @meta.label 'Quantity'
    qty: number

    @meta.label 'Price'
    price: number

    @meta.label 'Total'
    @meta.readonly
    @ui.form.fn.value '(v, data) => data.qty * data.price'
    total: number

    @meta.label 'Locked'
    locked?: boolean

    @meta.label 'Discount'
    @ui.form.fn.readonly '(v, data) => !!data.locked'
    @ui.form.fn.value '(v, data) => "none"'
    discount?: string

    @meta.label 'Address'
    address: {
        @meta.label 'City'
        city?: string

        @meta.label 'Zone'
        @meta.readonly
        @ui.form.fn.value '(v, data) => "zone " + data.qty'
        zone?: string
    }

    @meta.label 'Gift'
    gift?: {
        @meta.label 'Text'
        text?: string

        @meta.label 'Wrap'
        @meta.readonly
        @ui.form.fn.value '(v, data) => "wrap " + data.qty'
        wrap?: string
    }

    @meta.label 'Lines'
    lines: {
        @meta.label 'Product'
        product: string

        @meta.label 'Code'
        @meta.readonly
        @ui.form.fn.value '(v, data) => "code " + data.qty'
        code?: string
    }[]

    @meta.label 'Payment'
    payment: PaidByCard | PaidInCash
}
