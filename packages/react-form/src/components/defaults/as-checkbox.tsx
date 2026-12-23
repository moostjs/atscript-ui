import { useRef } from "react";
import { isTriState } from "@atscript/ui";
import { clearKeepingFocus } from "@atscript/ui-core/form";
import { useAsTriStateCheckbox, useTracked } from "../../hooks";
import { cx } from "../../class-names";
import { controlProps } from "../internal/control-props";
import { AsOptionalClear } from "../internal/header-buttons";
import type { TAsComponentProps } from "../types";
import { AsFieldShell } from "./as-field-shell";

/** A checkbox, its label next to it. An optional one that offers "Not set" has a third state. */
export function AsCheckbox(props: TAsComponentProps<boolean | null>) {
  const { readonly, disabled, label, inputId, description, descId, isSet, onToggleOptional } =
    props;
  const triState = isTriState(props);
  const row = useRef<HTMLDivElement>(null);
  return (
    <AsFieldShell
      {...props}
      fieldClass="as-checkbox-field"
      chromeless
      afterInput={
        description && (
          <div id={descId} className="as-field-description">
            {description}
          </div>
        )
      }
    >
      <div ref={row} className="as-checkbox-row">
        {readonly ? (
          <>
            <span id={`${inputId}-label`} className="as-field-label">
              {label}
            </span>
            <CheckedText {...props} />
          </>
        ) : (
          <Checkbox {...props} triState={triState} />
        )}
        {triState && isSet && !readonly && !disabled && (
          <AsOptionalClear
            onClear={() => void clearKeepingFocus(() => onToggleOptional?.(false), row.current)}
          />
        )}
      </div>
    </AsFieldShell>
  );
}

function Checkbox({
  triState,
  ...props
}: TAsComponentProps<boolean | null> & { triState: boolean }) {
  const { value, onChange, optional, label, inputId } = props;
  const { inputProps, indeterminate } = useAsTriStateCheckbox({
    // Without a third state an unset one is unchecked.
    value: (optional && !triState ? (value ?? false) : value) as boolean | undefined,
    onChange,
  });
  return (
    <label
      htmlFor={inputId}
      className={cx("as-field-label", indeterminate && "as-checkbox-indeterminate")}
    >
      <input {...controlProps(props)} {...inputProps} type="checkbox" aria-label={undefined} />
      {label}
    </label>
  );
}

/** Read-only: the value as text, as the browser would let a read-only checkbox be clicked. */
function CheckedText({ inputId, ariaDescribedBy, displayText }: TAsComponentProps<boolean | null>) {
  return (
    <span
      id={inputId}
      className="as-checkbox-value"
      role="group"
      aria-labelledby={`${inputId}-label`}
      aria-describedby={ariaDescribedBy}
    >
      {useTracked(displayText)}
    </span>
  );
}
