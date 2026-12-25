@meta.label 'Mail'
type SwitchedMail = {
    @meta.label 'Address'
    address: string
}

@meta.label 'Consent'
type SwitchedConsent = {
    @meta.label 'Agreed'
    agreed: boolean
}

/// Unions switched to another variant: of objects, one of them without a text input, and of values.
export interface SwitchedUnions {
    @meta.label 'Contact'
    contact: SwitchedMail | SwitchedConsent

    @meta.label 'Amount'
    amount: string | number
}
