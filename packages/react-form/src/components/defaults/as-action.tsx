import { cx } from "../../class-names";
import { hiddenStyle } from "../internal/hidden-style";
import type { AsComponentProps } from "../types";

export interface AsActionProps extends AsComponentProps {
  /** The text before the button: `@ui.form.attr 'text', 'No account yet?'`. */
  text?: string | undefined;
  /** Where the row stands: `@ui.form.attr 'align', 'center'`. Default `"left"`. */
  align?: "left" | "center" | "right" | undefined;
}

/** A button of the form that is no submit (`ui.action`). */
export function AsAction(props: AsActionProps) {
  const { text, align = "left", formAction, onAction, className, hidden, disabled } = props;
  return (
    <div
      className={cx("as-action-field", className, `as-action-${align}`)}
      style={hiddenStyle(hidden)}
    >
      {text && <span className="as-action-text">{text}</span>}
      <button
        type="button"
        className="as-field-action-link"
        disabled={disabled}
        onClick={() => formAction && onAction(formAction.id)}
      >
        {formAction?.label}
      </button>
    </div>
  );
}
