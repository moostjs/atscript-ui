@meta.label 'Consent Review'
@meta.description 'Toggle the pending consents below. The list is supplied by the backend via @ui.form.fn.attr; required items block submission with a per-consent message.'
@ui.form.submit.text 'Accept & continue'
export interface ConsentReviewForm {
    @ui.form.component 'AsConsentArray'
    @ui.form.fn.attr 'pendingConsents', '() => [{ id: "tos", text: "I accept the [Terms of Service](https://example.com/terms)", required: "You must accept the Terms of Service to continue" }, { id: "privacy", text: "I accept the [Privacy Policy](https://example.com/privacy)", required: "Privacy Policy acceptance is mandatory" }, { id: "marketing", text: "Send me product updates and offers" }, { id: "research", text: "Allow my anonymised usage to improve the product" }]'
    @ui.form.grid.colSpan '12'
    consents: string[]
}

@meta.label 'Set your password'
@meta.description 'A standard set-password form with live policy fulfillment. Policies are normally backend-supplied via workflow context; here they are inlined via @ui.form.fn.attr for the demo.'
@ui.form.submit.text 'Save password'
export interface SetPasswordForm {
    @meta.label 'New password'
    @ui.form.placeholder 'Type a new password...'
    @ui.form.attr 'type', 'password'
    @ui.form.grid.colSpan '12'
    newPassword: string

    @meta.label 'Confirm password'
    @ui.form.placeholder 'Repeat the new password'
    @ui.form.attr 'type', 'password'
    @ui.form.validate '(v, data) => v === data.newPassword || "Passwords must match"'
    @ui.form.grid.colSpan '12'
    confirmPassword: string

    @meta.label 'Password requirements'
    @ui.form.component 'AsPasswordRules'
    @ui.form.fn.attr 'policies', '() => [{ rule: "(p) => p.length >= 8", description: "At least 8 characters" }, { rule: "(p) => /[A-Z]/.test(p)", description: "At least one uppercase letter" }, { rule: "(p) => /[a-z]/.test(p)", description: "At least one lowercase letter" }, { rule: "(p) => /\\d/.test(p)", description: "At least one digit" }, { rule: "(p) => /[^A-Za-z0-9]/.test(p)", description: "At least one special character" }]'
    @ui.form.fn.attr 'password', '(_, data) => data.newPassword'
    @ui.form.grid.colSpan '12'
    rules: ui.paragraph
}

@meta.label 'Sign in'
@meta.description 'A backend-driven SSO provider picker rendered by AsSsoProviders. The provider list is supplied via @ui.form.fn.attr; clicking a provider writes its id to ssoProvider and fires the form action in one click.'
export interface SsoLoginForm {
    @ui.form.component 'AsSsoProviders'
    @ui.form.action 'sso', 'Continue'
    // Phosphor monochrome glyphs are used here to avoid adding a demo
    // dependency; real consumers would supply full-color brand logos
    // (e.g. @iconify-json/logos → "i-logos-google-icon").
    @ui.form.fn.attr 'providers', '() => [{ id: "google", text: "Continue with Google", icon: "i-ph:google-logo" }, { id: "apple", text: "Continue with Apple", icon: "i-ph:apple-logo" }, { id: "phone", text: "Continue with Phone", icon: "i-ph:phone" }, { id: "discord", text: "Discord", icon: "i-ph:discord-logo", secondary: true }, { id: "facebook", text: "Facebook", icon: "i-ph:facebook-logo", secondary: true }, { id: "microsoft", text: "Microsoft", icon: "i-ph:windows-logo", secondary: true }]'
    @ui.form.grid.colSpan '12'
    ssoProvider?: string
}

// The options come from the server in an app, with a challenge of its own for each answer, and the
// server checks what comes back. Here nobody does.
@meta.label 'Add a passkey'
@meta.description 'AsPasskey has the browser make a passkey. The form has nothing else to submit: @ui.form.submit.hidden leaves the submit button out.'
@ui.form.submit.hidden
export interface AddPasskeyForm {
    @meta.label 'Name'
    @ui.form.placeholder 'For example: my laptop'
    @ui.form.grid.colSpan '12'
    name?: string

    @ui.form.component 'AsPasskey'
    @ui.form.fn.attr 'request', '() => ({ kind: "add", options: { challenge: "ZGVtbw", rp: { name: "Demo" }, user: { id: "YW5u", name: "ann", displayName: "Ann" }, pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }], authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "required" }, attestation: "none" } })'
    @ui.form.action 'passkey', 'Create a passkey'
    @ui.form.grid.colSpan '12'
    passkey?: string
}

@meta.label 'Sign in with a passkey'
@meta.description 'With the button, or in the autofill of the username.'
export interface PasskeyLoginForm {
    @meta.label 'Username'
    @ui.form.autocomplete 'username webauthn'
    @ui.form.grid.colSpan '12'
    username: string

    @ui.form.component 'AsPasskey'
    @ui.form.fn.attr 'request', '() => ({ kind: "login", options: { challenge: "ZGVtbw", userVerification: "required" } })'
    @ui.form.fn.attr 'autofill', '() => true'
    @ui.form.action 'passkey', 'Sign in with a passkey'
    @ui.form.grid.colSpan '12'
    passkey?: string
}

// In an app the server makes the codes, stores only their hashes and shows them this one time.
@meta.label 'Save your recovery codes'
@meta.description 'With one of these codes you can sign in without your phone. They are shown only this once: save or print them now.'
@ui.form.submit.text 'I have saved them'
export interface RecoveryCodesForm {
    @meta.label 'Recovery codes'
    @meta.description 'Each code works once.'
    @ui.form.component 'AsCopy'
    @ui.form.fn.attr 'multiline', '() => true'
    @ui.form.fn.value '() => ["7K2M-QX4T-9B0R-HZ5E", "3WPD-8NVC-J6YA-1TGK", "X4RF-20MS-KQ7B-VE9H", "9ZHJ-5TCW-PD3N-84XA", "B6YQ-RK1V-0GME-7SPF", "M8AT-W3XJ-E5HZ-2CND", "1VGS-DN9P-T4KR-YQ60", "H5EB-7JFM-X2WC-A8VT", "Q0NK-4PYH-6SZD-R3JG", "T9CX-M1BA-VF8E-5WQK"].join("\n")'
    @ui.form.grid.colSpan '12'
    codes: ui.paragraph
}
