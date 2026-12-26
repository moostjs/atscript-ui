import type { FilterExpr } from "@atscript/db-client";
import type { ValueLabelArrangement } from "../shared/value-label";

/**
 * An option of a select or radio field: a plain string, or `{ key, label }` — plus the typed
 * `value` (`true`, `3`) the field stores, where that is no text, a `description`, the
 * sentence a radio shows below the label, and a `group`, the heading it stands under with the
 * others of its group (`groupOptions`).
 */
export type TFormEntryOptions =
  | {
      key: string;
      label: string;
      value?: string | number | boolean;
      description?: string;
      group?: string;
    }
  | string;

// ── Value-help types (FK reference resolution) ──────────────

/**
 * Minimal sync probe output for a value-help–eligible prop.
 *
 * Made by `extractValueHelp(prop)` when the def is constructed. Consumers use
 * `url` to key the lazy resolver (`resolveValueHelp(url)`) that fetches the
 * target's own `/meta` endpoint and returns the field-role details.
 */
export interface ValueHelpInfo {
  /** HTTP path to the value-help target (from the target's `@db.http.path`). */
  url: string;
  /**
   * Field on the target that this FK references (from `prop.ref.field`, e.g. "id").
   * This is the value committed to the FK field when the user picks a row.
   */
  targetField: string;
  /**
   * Static dictionary scope from `@ui.valueHelp`'s filter — AND'd into every
   * picker query. Comparisons with literal values only: the filter's host
   * references are in {@link hostFilter}.
   */
  filter?: FilterExpr;
  /**
   * Target fields the filter pins with `=` — constant in the picker, hidden
   * from its columns.
   */
  pinned?: string[];
  /**
   * The filter's host references (`targetField = Host.field`): in a form, the
   * picker also filters `target` by the value of the sibling field `local`,
   * left out while that field is empty (`valueHelpScope`). Table filters do
   * not apply them. In a form def, `local` is the sibling's path in the def:
   * for a field of a namespace object rendered inline it carries the parent
   * (`shipping.country`).
   */
  hostFilter?: { target: string; local: string }[];
  /**
   * `@ui.valueHelp.fill`: in a form, a pick also writes the row's `target`
   * into the sibling field `local`. Only from the field's own binding or FK
   * help; a form keeps the fills it can write, `local` scoped as in
   * {@link hostFilter}.
   */
  fill?: { local: string; target: string }[];
  /**
   * `@ui.valueHelp.column`: the target fields the picker dialogs show, in
   * order, instead of the dictionary view.
   */
  columns?: string[];
  /**
   * `@ui.valueHelp.label`: the dictionary field holding the text of this
   * binding's codes, instead of the dictionary's `@ui.dict.label`, and the
   * arrangement they show in (the dictionary's when left out).
   */
  label?: { field: string; arrangement?: ValueLabelArrangement };
}
