@wf.context.pass 'passkey'
@ui.form.submit.hidden
export interface PasskeyStep {
    @meta.label 'Username'
    username?: string

    @ui.form.component 'AsPasskey'
    @ui.form.fn.attr 'request', '(v, data, context) => context.passkey'
    @ui.form.fn.attr 'autofill', '(v, data, context) => context.autofill'
    @ui.form.action 'passkey', 'Use a passkey'
    @wf.action.withData 'passkey'
    passkey?: string
}
