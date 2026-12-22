import { cx } from "../../hooks/class-names";
import { hiddenStyle } from "../internal/hidden-style";
import type { TAsComponentProps } from "../types";

/** A text of the form, without an input (`ui.paragraph`). */
export function AsParagraph({ value, className, style, hidden }: TAsComponentProps) {
  return (
    <p
      aria-live="polite"
      className={cx("as-default-field as-paragraph-field", className)}
      style={hiddenStyle(hidden, style)}
    >
      {value == null ? null : String(value as string | number)}
    </p>
  );
}
