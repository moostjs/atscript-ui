import { optDescription, optKey, optLabel, optionValue, str } from "@atscript/ui";
import { ariaProps } from "../internal/control-props";
import type { AsComponentProps } from "../types";
import { AsFieldShell } from "./as-field-shell";

/** One of a few options, all of them shown. */
export function AsRadio(props: AsComponentProps) {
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
          const checked = value != null && optKey(option) === str(value);
          const description = optDescription(option);
          const labelId = `${inputId}-${index}-label`;
          const descriptionId = `${inputId}-${index}-desc`;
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
                aria-labelledby={description && labelId}
                aria-describedby={description && descriptionId}
              />
              {/* Inside the label, so a click on the sentence chooses the option; the name of the
                  radio is the first span alone. */}
              {description ? (
                <>
                  <span id={labelId}>{optLabel(option)}</span>
                  <span id={descriptionId} className="as-radio-description">
                    {description}
                  </span>
                </>
              ) : (
                optLabel(option)
              )}
            </label>
          );
        })}
      </div>
    </AsFieldShell>
  );
}
