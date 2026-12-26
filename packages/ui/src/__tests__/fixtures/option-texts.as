/// Allowed values with a sentence that explains them

@ui.literalLabel 'invoice', 'Invoice', 'Still to be paid.'
@ui.literalLabel 'receipt', 'Receipt', 'Already paid.'
@ui.literalLabel 'other', 'Other'
export type DocumentKind = 'invoice' | 'receipt' | 'other'

export interface OptionTexts {
    kind: DocumentKind

    /// A label alone keeps the type's sentence, a new sentence wins, an empty one takes it away
    @ui.literalLabel 'invoice', 'Bill'
    @ui.literalLabel 'other', 'Letter', 'Neither of the two.'
    relabelled: DocumentKind

    @ui.literalLabel 'invoice', 'Invoice', 'Pay it within 30 days.'
    @ui.literalLabel 'receipt', 'Receipt', ''
    explained: DocumentKind

    @ui.literalLabel 'receipt', 'Receipts'
    kinds: DocumentKind[]

    @ui.literalLabel 'true', 'Paid', 'The money has arrived.'
    paid: boolean
}
