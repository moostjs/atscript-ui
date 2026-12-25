export interface PasskeyForm {
    @ui.form.component 'passkey'
    @ui.form.action 'passkey', 'Use a passkey'
    @meta.label 'Passkey'
    passkey?: string
}
