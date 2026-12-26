/// A day, or a word when there is none yet

@meta.label 'Not yet'
type NotYet = 'not_yet'

export interface DayOrWordForm {
    delivery: string.day | NotYet

    payment?: string.day | NotYet | 'never'
}
