import { AsAdornmentShell } from "../internal/as-adornment-shell";
import { AsInputControl } from "../internal/as-input-control";
import { AsNumberText } from "../internal/as-number-text";
import type { AsComponentProps } from "../types";
import { AsFieldShell } from "./as-field-shell";

/** A number: in the browser's number input, or with a prefix or a suffix in one written as the locale does. */
export function AsNumber(props: AsComponentProps) {
  return (
    <AsFieldShell {...props}>
      {props.hasAdornment ? (
        <AsAdornmentShell props={props} className="as-number">
          <AsNumberText props={props} className="as-number-input" />
        </AsAdornmentShell>
      ) : (
        // `type`: also for a type of the app's own mapped here.
        <AsInputControl {...props} type="number" />
      )}
    </AsFieldShell>
  );
}
