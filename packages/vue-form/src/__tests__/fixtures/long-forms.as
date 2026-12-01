/// A 64-bit integer field (`long`, exact integer text) — since 0.1.205.
export interface LongForm {
    @meta.label 'Sequence'
    seq: long

    @meta.label 'Amount'
    amount?: long
}
