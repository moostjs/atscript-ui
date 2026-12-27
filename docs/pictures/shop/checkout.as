// The forms of a checkout, one for each step.
@meta.label 'Where should it go?'
@ui.form.submit.text 'Continue'
export interface AddressForm {
    @meta.label 'Street'
    @meta.required 'Enter the street'
    street: string

    @meta.label 'City'
    @meta.required 'Enter the city'
    city: string

    @meta.label 'Zip code'
    @expect.pattern '^[0-9]{5}$', '', 'Enter 5 digits'
    zip: string
}

@meta.label 'How will you pay?'
@ui.form.submit.text 'Place the order'
export interface PaymentForm {
    @meta.label 'Payment'
    @ui.form.type 'radio'
    @ui.literalLabel 'card', 'By card'
    @ui.literalLabel 'invoice', 'By invoice'
    pay: 'card' | 'invoice'

    @meta.label 'VAT number'
    vat?: string
}

@meta.label 'Where should it go?'
@ui.form.submit.text 'Continue'
export interface ActionsForm {
    @meta.label 'Street'
    street: string

    @meta.label 'Zip code'
    @ui.form.action 'findZip', 'I do not know my zip code'
    zip: string

    @ui.form.action 'saveDraft', 'Save for later'
    saveDraft: ui.action
}
