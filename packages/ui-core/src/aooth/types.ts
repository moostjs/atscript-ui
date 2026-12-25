/**
 * One consent to ask for, a checkbox of `AsConsentArray`. The field, a `string[]`, holds the ids of
 * those given. The list comes from the field's `pendingConsents` attribute:
 * `@ui.form.fn.attr 'pendingConsents', '(v, data, context) => context.pendingConsents'`.
 */
export interface AsConsentArrayItem {
  /** What the field holds while the box is checked. */
  id: string;
  /** The text of the checkbox; `[Terms](https://example.com/terms)` in it becomes a link. */
  text: string;
  /** Makes the consent mandatory: the error to show while it is not given. */
  required?: string;
}

/**
 * One rule a new password has to meet, a line of `AsPasswordRules`, as the aooth server sends it.
 */
export interface AsPasswordRulesPolicy {
  /** The check, as the text of a function: `"(password) => password.length >= 8"`. */
  rule: string;
  /** The line shown for the rule. */
  description?: string;
  /** The server's message for a password that breaks the rule: the line of a rule without a `description`. */
  errorMessage?: string;
}

/**
 * One sign-in provider, a button of `AsSsoProviders`. The list comes from the field's `providers`
 * attribute, which the aooth server fills:
 * `@ui.form.fn.attr 'providers', '(v, data, context) => context.providers'`.
 */
export interface AsSsoProvider {
  /** What a press writes into the field, and sends with the field's action. */
  id: string;
  /** The whole text of the button, such as "Continue with Google": nothing is added to it. */
  text: string;
  /** A CSS class that paints the provider's icon, such as `i-logos-google-icon`. Your CSS has to contain it. */
  icon?: string;
  /** Shows a small button below the "or" line, not one of full width above it. */
  secondary?: boolean;
}

/**
 * What the server asks a passkey for, the `request` of `AsPasskey`: to sign in with one
 * (`"login"`), or to add one to the account (`"add"`). `options` are those of the WebAuthn API as
 * JSON (binary values in base64url), and go to the browser as they are.
 * The aooth server sends it: `@ui.form.fn.attr 'request', '(v, data, context) => context.public?.passkey'`.
 */
export type AsPasskeyRequest =
  | { kind: "login"; options: PublicKeyCredentialRequestOptionsJSON }
  | { kind: "add"; options: PublicKeyCredentialCreationOptionsJSON };
