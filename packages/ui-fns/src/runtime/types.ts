import type { TFormEntryOptions, UiT } from "@atscript/ui";

/**
 * Scope object passed to compiled functions.
 * Properties become variables inside compiled function strings:
 *   v, data, context, entry, t
 */
export interface TFnScope<V = unknown, D = Record<string, unknown>, C = Record<string, unknown>> {
  v?: V;
  data: D;
  context: C;
  entry?: TFieldEvaluated;
  action?: string;
  /**
   * `t(text, params?)` — a text in the app's language: the translation the
   * server served for it (exact match), else `text` itself, `{name}`
   * placeholders filled from `params`. The trailing argument of every fn.
   * Default: the active UI texts (those of the app, or of `setUiLocale`).
   */
  t?: UiT;
}

/**
 * Scope of a `@ui.table.fn.*` function, called as `(row, ctx, t)`.
 */
export interface TTableFnScope<R = Record<string, unknown>> {
  /** The row's data. */
  row: R;
  /** Table state: `searchTerm`, `filters`, `sorters`, `rowIndex`. */
  ctx: Record<string, unknown>;
  /** As {@link TFnScope.t}. */
  t?: UiT;
}

/**
 * A value that is either static or a function of the fn scope.
 */
export type TComputed<T> = T | ((scope: TFnScope) => T);

/**
 * Minimal evaluated snapshot of a field — passed to validators and
 * computed functions as `entry`.
 */
export interface TFieldEvaluated {
  field: string;
  type: string;
  component?: string;
  name: string;
  disabled?: boolean;
  optional?: boolean;
  hidden?: boolean;
  readonly?: boolean;
  options?: TFormEntryOptions[];
}
