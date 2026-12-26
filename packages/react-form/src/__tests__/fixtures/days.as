/// Calendar days: picked, typed, and one that may still be open

@meta.label 'Not yet'
type NotYet = 'not_yet'

export interface DaysForm {
    @meta.label 'Due'
    due: string.day

    @meta.label 'Typed'
    @ui.form.type 'text'
    typed?: string.day

    @meta.label 'Delivery'
    delivery?: string.day | NotYet
}
