import type { DisplayValueOptions, TFormEntryOptions, ValueHelpInfo } from "@atscript/ui";

export type TFormRule<TValue, TFormData, TContext> = (
  v: TValue,
  data?: TFormData,
  context?: TContext,
) => boolean | string;

/**
 * One validation error of a submit: what `<AsForm>`'s `error` event (and the
 * `error` callback of `useAsForm`) carries a list of. `path` is the field's
 * dotted path; a failing `@ui.form.validate` on the form's interface is `__form`.
 * A type alias (not an interface), so an entry stays assignable to
 * `Record<string, string>`.
 */
export type TAsFormError = { path: string; message: string };

/**
 * An error no field on the page shows, which the form's banner lists as `<label>: <message>` (the
 * form's `hiddenErrors`): of a field hidden where it is — by its own `@ui.form.hidden` /
 * `@ui.form.fn.hidden` or an enclosing field's — or at a path without a field. `path` is where the
 * error is; `label` the field's own label (`@ui.form.fn.label` / `@meta.label`, else its name) — an
 * array item or tuple position without one is named in context: its array's label, numbered `#n`.
 * Where the form has no such field: the label of the one above, else the path.
 */
export type TAsHiddenError = { path: string; label: string; message: string };

export interface TFormFieldCallbacks {
  validate: () => boolean | string;
  clearErrors: () => void;
  reset: () => void;
  setExternalError: (msg?: string) => void;
  /**
   * Read the error message the field is DISPLAYING right now (external >
   * submit > live-validated per `firstValidation` gating), or `undefined`
   * when clean. Feeds the form-level live error aggregation (descendant
   * error-count badges / auto-open), so badges track what's on screen
   * without waiting for a submit. Optional so manually built registrations
   * keep working — a field that omits it simply doesn't contribute live
   * errors (submit-time errors still count through the form's own map).
   */
  getError?: () => string | undefined;
}

export interface TFormFieldRegistration {
  path: () => string;
  callbacks: TFormFieldCallbacks;
}

export interface TFormState {
  firstSubmitHappened: boolean;
  firstValidation: "on-change" | "touched-on-blur" | "on-blur" | "on-submit" | "none";
  /**
   * Fields registered AFTER `firstSubmitHappened` flipped to true. They stay
   * in this set until either the user edits the field (model watch removes
   * the id) or the next submit fires (set is cleared). Live validation is
   * suppressed for these fields so a freshly-added array item doesn't render
   * red required-field errors before the user has had a chance to type.
   */
  freshFields: Set<symbol>;
  register: (id: symbol, registration: TFormFieldRegistration) => void;
  unregister: (id: symbol) => void;
  /**
   * The text `value` of `field` shows as where a field shows it as text — a
   * read-only field, the reference field while not focused:
   * `displayValue` with the field's own options (`opts.options`), its
   * `@ui.valueLabel` sibling's text (`opts.siblingText`) and, on a field bound
   * to a dictionary (`field.valueHelpInfo`: `@db.rel.FK` or `@ui.valueHelp`)
   * whose binding declares a label, the dictionary row's text — read by key
   * through the form's client factory, the code alone until it arrives; else
   * the value as text, `""` for none. Reactive. Call it where the text shows:
   * the dictionary is read only then. `useAsData().displayText` — also the
   * form's — reads the sibling for you; `AsField`
   * hands its result to every control as `displayText`.
   */
  displayText: (
    field: { valueHelpInfo?: ValueHelpInfo },
    value: unknown,
    opts?: TFormDisplayTextOptions,
  ) => string;
}

/** What `TFormState.displayText` reads besides the field and the value. */
export interface TFormDisplayTextOptions {
  /**
   * The field's own options (`@ui.form.options`, `@ui.form.fn.options`, a
   * literal union's) — not the dictionary rows a dropdown lists: a code shows
   * with its dictionary text, as in a table.
   */
  options?: readonly TFormEntryOptions[];
  /** The field's `@ui.valueLabel` sibling: its text and arrangement. */
  siblingText?: DisplayValueOptions["siblingText"];
  /** The value as the field writes it: an amount stored in cents as `19.99`. */
  keyText?: string;
}

/**
 * What a user changed in the data, as `AsForm` reports it with a change.
 *
 * - `'update'` — leaf field value committed (blur)
 * - `'array-add'` — array item added
 * - `'array-remove'` — array item removed
 * - `'union-switch'` — union variant switched
 */
export type TAsChangeType = "update" | "array-add" | "array-remove" | "union-switch";
