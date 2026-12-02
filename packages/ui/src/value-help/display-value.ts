import { getUiTexts, type UiT } from "../i18n/ui-texts";
import {
  arrangeText,
  codeOf,
  type ValueLabelArrangement,
  type ValueText,
} from "../shared/value-label";
import { optionLabel } from "./resolve-options";
import type { TFormEntryOptions } from "./types";

/** What {@link displayValue} reads besides the value. Since 0.1.207. */
export interface DisplayValueOptions {
  /** The code as the caller writes it (a cell's number in its locale). Default: the code itself. */
  keyText?: string;
  /**
   * The text of the value's `@ui.valueLabel` sibling, read from its row, with
   * the annotation's arrangement. Set for a field that declares one: it wins
   * over the dictionary — also when empty, then the code shows alone.
   */
  siblingText?: { text: unknown; arrangement: ValueLabelArrangement };
  /**
   * The dictionary text of the code (`valueHelpText`). Called only when
   * nothing before it applies, so a value an option labels sends no lookup.
   */
  valueText?: () => ValueText | undefined;
  /** Words booleans (`UI_YES` / `UI_NO`). Default: the active UI texts. */
  t?: UiT;
}

/**
 * The words a value shows as (since 0.1.207) — the one rule behind the table
 * cells, the filter chips, the export and the read-only form fields, in this
 * order:
 *
 * 1. the label of its option (`optionLabel`: `@ui.literalLabel`, a form
 *    field's own options);
 * 2. `Yes` / `No` for a boolean;
 * 3. a code (`codeOf`) with its text, arranged (`arrangeText`): its
 *    `@ui.valueLabel` sibling's (`opts.siblingText`), else its dictionary's
 *    (`opts.valueText`).
 *
 * `undefined` when none applies: the value shows as itself.
 */
export function displayValue(
  holder: { options?: readonly TFormEntryOptions[] },
  value: unknown,
  opts: DisplayValueOptions = {},
): string | undefined {
  if (value === null || value === undefined) return undefined;
  const option = optionLabel(holder, value);
  if (option !== undefined) return option;
  if (typeof value === "boolean") return (opts.t ?? getUiTexts().t)(value ? "UI_YES" : "UI_NO");
  const code = codeOf(value);
  if (code === undefined) return undefined;
  const found = opts.siblingText ?? opts.valueText?.();
  return found && arrangeText(opts.keyText ?? code, found.text, found.arrangement);
}
