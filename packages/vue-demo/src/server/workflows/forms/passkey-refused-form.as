@wf.context.pass 'passkey'
@meta.label 'Sign in with a passkey'
@ui.form.submit.hidden
export interface PasskeyRefusedForm {
    @meta.label 'Username'
    @ui.form.autocomplete 'username webauthn'
    username?: string

    @ui.form.component 'AsPasskey'
    @ui.form.fn.attr 'request', '(v, data, ctx) => ctx.passkey'
    @ui.form.fn.attr 'autofill', '() => true'
    @ui.form.action 'passkey', 'Sign in with a passkey'
    @wf.action.withData 'passkey'
    passkey?: string
}
