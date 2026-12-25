export interface ConsentsForm {
    @ui.form.component 'consents'
    consents: string[]
}

export interface LabelledConsentsForm {
    @meta.label 'Before we go on'
    @ui.form.component 'consents'
    consents: string[]
}

export interface SignInForm {
    @meta.label 'Sign in with'
    @ui.form.component 'providers'
    @ui.form.action 'sso', 'Continue'
    provider?: string
}

export interface TextForm {
    @meta.label 'Text'
    @ui.form.component 'text'
    text?: string

    @ui.form.component 'text'
    shown: ui.paragraph
}

export interface CodesForm {
    @meta.label 'Recovery codes'
    @meta.description 'Each works once'
    @ui.form.component 'text'
    text: string
}

export interface PasskeyForm {
    @ui.form.component 'passkey'
    @ui.form.action 'passkey', 'Use a passkey'
    @meta.label 'Passkey'
    passkey?: string
}
