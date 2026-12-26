/// A day, or a word when there is none yet

@meta.label 'Not yet'
type NotYet = 'not_yet'

export interface DayOrWordForm {
    @meta.label 'Delivery'
    delivery: string.day | NotYet

    @meta.label 'Payment'
    @ui.literalLabel 'never', 'Free of charge'
    payment?: string.day | NotYet | 'never'

    @meta.label 'Reminders'
    @ui.form.label.singular 'reminder'
    reminders?: (string.day | NotYet)[]

    @meta.label 'Closed'
    @meta.readonly
    closed?: string.day | NotYet

    @meta.label 'Sent'
    @ui.form.disabled
    sent?: string.day | NotYet
}

@ui.form.component 'Waiting'
type Waiting = 'waiting'

export interface OwnWordForm {
    @meta.label 'Delivery'
    delivery: string.day | Waiting
}
