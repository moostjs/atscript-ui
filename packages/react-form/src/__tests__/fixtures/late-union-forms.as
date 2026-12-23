@meta.label 'Card payment'
type CardPayment = {
    @meta.label 'Card'
    @meta.required 'Card is required'
    card: string

    @meta.label 'Card fee'
    @meta.readonly
    @ui.form.fn.value '(v, data) => "card fee " + data.title'
    cardFee?: string
}

@meta.label 'Cash payment'
type CashPayment = {
    @meta.label 'Cash'
    cash: number

    @meta.label 'Cash fee'
    @meta.readonly
    @ui.form.fn.value '(v, data) => "cash fee " + data.title'
    cashFee?: string
}

/// A record whose union has a computed value in each variant.
export interface PaymentForm {
    @meta.label 'Title'
    title: string

    @meta.label 'Payment'
    payment: CardPayment | CashPayment

    @meta.label 'Backup'
    backup?: CardPayment | CashPayment

    @meta.label 'Amount'
    amount: string | number

    @meta.label 'Rows'
    @ui.form.label.singular 'row'
    rows: (CardPayment | CashPayment)[]

    @meta.label 'Refund'
    refund: { reason: string } | { via: CardPayment | CashPayment }
}
