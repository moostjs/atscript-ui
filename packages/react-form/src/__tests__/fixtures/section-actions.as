/// Buttons inside a section, and one that a function disables.
export interface SectionActionsForm {
    @meta.label 'Locked'
    locked?: boolean

    @meta.label 'Contact'
    contact: {
        @meta.label 'Phone'
        phone: string

        @ui.form.action 'resend', 'Resend'
        @ui.form.fn.disabled '(v, data) => !!data.locked'
        resendAction: ui.action
    }

    @ui.form.action 'never', 'Never'
    @ui.form.disabled
    neverAction: ui.action
}
