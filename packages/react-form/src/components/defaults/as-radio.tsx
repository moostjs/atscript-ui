import { codeOf, optKey, optLabel, optionValue } from "@atscript/ui";
import { ariaProps } from "../internal/control-props";
import type { TAsComponentProps } from "../types";
import { AsFieldShell } from "./as-field-shell";

/** One of a few options, all of them shown. */
export function AsRadio(props: TAsComponentProps) {
  const { value, onChange, onBlur, options, inputId, label, path, disabled, readonly } = props;
  return (
    <AsFieldShell
      {...props}
      fieldClass="as-radio-field"
      hideEmptyPlaceholder
      renderHeader={() => (
        <span id={inputId} className="as-field-label">
          {label}
        </span>
      )}
    >
      <div
        className="as-radio-group"
        role="radiogroup"
        aria-labelledby={inputId}
        aria-readonly={readonly || undefined}
        {...ariaProps(props)}
      >
        {options?.map((option, index) => {
          const checked = optKey(option) === codeOf(value);
          return (
            <label key={`${index}:${optKey(option)}`}>
              <input
                type="radio"
                value={optKey(option)}
                checked={checked}
                onChange={() => {
                  onChange(optionValue(option));
                  onBlur();
                }}
                onBlur={onBlur}
                // The path: radios of one name are one group, also in two rows of an array.
                name={path}
                // The browser lets a read-only radio be changed. The checked one can take focus.
                disabled={disabled || (readonly && !checked)}
              />
              {optLabel(option)}
            </label>
          );
        })}
      </div>
    </AsFieldShell>
  );
}
