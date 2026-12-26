/// Unions with a variant that is one fixed value: nothing to type

@meta.label 'Not yet'
type NotYet = 'not_yet'

@meta.label 'Unlimited'
@ui.literalLabel '-1', 'No limit'
type NoLimit = -1

export interface FixedValuesForm {
    day: string.day | NotYet

    several: string.day | NotYet | 'never'

    @ui.literalLabel 'not_yet', 'Still open'
    @ui.literalLabel 'never', 'Not at all'
    named: string.day | NotYet | 'never'

    limit: number | NoLimit | 0

    text: string | 'none'

    wordFirst: 'none' | string.day

    @ui.literalLabel 'never', 'Not at all'
    days: (string.day | NotYet | 'never')[]

    @db.amount.minor 'EUR'
    fee: number.int | 500

    empty: number | ''

    optional?: string.day | NotYet
}
