import { useAsNumberInput } from "../../hooks/use-as-number";
import { AsAdornmentShell } from "../internal/as-adornment-shell";
import { AsInputControl } from "../internal/as-input-control";
import { controlProps } from "../internal/control-props";
import type { TAsComponentProps } from "../types";
import { AsFieldShell } from "./as-field-shell";

/** A number: in the browser's number input, or with a prefix or a suffix in one written as the locale does. */
export function AsNumber(props: TAsComponentProps) {
  return (
    <AsFieldShell {...props}>
      {props.hasAdornment ? <AdornedNumber {...props} /> : <AsInputControl {...props} />}
    </AsFieldShell>
  );
}

function AdornedNumber(props: TAsComponentProps) {
  const { inputProps } = useAsNumberInput(props);
  return (
    <AsAdornmentShell props={props} className="as-number">
      <input
        {...controlProps(props)}
        {...inputProps}
        className="as-number-input"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder={props.placeholder}
        readOnly={props.readonly}
      />
    </AsAdornmentShell>
  );
}
