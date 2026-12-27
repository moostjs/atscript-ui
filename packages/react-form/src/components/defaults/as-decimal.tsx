import type { CSSProperties } from "react";
import { useAsDecimal, useAsLocale } from "../../hooks";
import { cx } from "../../class-names";
import { AsAdornmentShell } from "../internal/as-adornment-shell";
import { controlProps } from "../internal/control-props";
import type { AsComponentProps } from "../types";
import { AsFieldShell } from "./as-field-shell";

/** A decimal: an input before and one after the separator, which behave like one. */
export function AsDecimal(props: AsComponentProps<string | number | null>) {
  return (
    <AsFieldShell {...props}>
      <DecimalControl {...props} />
    </AsFieldShell>
  );
}

function DecimalControl(props: AsComponentProps<string | number | null>) {
  const { t } = useAsLocale();
  const { integerProps, decimalProps, scale, decimalSeparator, isNegative } = useAsDecimal(props);
  return (
    <AsAdornmentShell
      props={props}
      className={cx("as-decimal", isNegative && "as-decimal-negative")}
    >
      <input
        {...controlProps(props)}
        {...integerProps}
        className="as-decimal-integer"
        type="text"
        inputMode={props.inputmode ?? "decimal"}
        autoComplete="off"
        placeholder={props.placeholder}
        readOnly={props.readonly}
      />
      {scale > 0 && (
        <>
          <span className="as-decimal-sep" aria-hidden="true">
            {decimalSeparator}
          </span>
          <input
            {...decimalProps}
            className="as-decimal-decimal"
            type="text"
            inputMode={props.inputmode ?? "numeric"}
            autoComplete="off"
            size={scale}
            style={{ "--as-decimal-scale": scale } as CSSProperties}
            disabled={props.disabled}
            readOnly={props.readonly}
            aria-label={t("UI_FORM_DECIMALS_OF", { field: props.label ?? props.name })}
          />
        </>
      )}
    </AsAdornmentShell>
  );
}
