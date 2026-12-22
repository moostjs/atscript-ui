/**
 * Single pending consent descriptor — fed via `@ui.form.attr` / `@ui.form.fn.attr`
 * on the consumer's `.as` schema.
 *
 * - `id` — value committed to the bound `string[]` when checked.
 * - `text` — checkbox label.
 * - `required` — non-empty string ⇒ mandatory consent; the string IS the
 *   surfaced error message. Empty/undefined ⇒ optional.
 */
export interface AsConsentArrayItem {
  id: string;
  text: string;
  required?: string;
}

/**
 * One password-policy descriptor as sent by the aooth backend.
 *
 * - `rule` — serialized function literal (e.g. `"(p) => p.length >= 8"`).
 *   Compiled + cached via `compileFieldFn` from `@atscript/ui-fns`, which
 *   shares the same FNPool already used for `@ui.form.fn.*` annotations.
 * - `description` — plain label shown to the user.
 * - `errorMessage` — backend-supplied wording reserved for future
 *   "show on submit failure" surfacing; not rendered today.
 */
export interface AsPasswordRulesPolicy {
  rule: string;
  description?: string;
  errorMessage?: string;
}
