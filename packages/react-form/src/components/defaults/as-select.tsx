import { useLayoutEffect, useRef } from "react";
import { codeOf, isTriState, listsDictionary, optKey, optLabel, optionValue } from "@atscript/ui";
import { useTracked } from "../../hooks/use-tracked";
import { controlProps } from "../internal/control-props";
import type { TAsComponentProps } from "../types";
import { AsFieldShell } from "./as-field-shell";

/** One of the options, in the browser's own dropdown. */
export function AsSelect(props: TAsComponentProps) {
  return (
    <AsFieldShell {...props}>
      {props.readonly ? <SelectedText {...props} /> : <Select {...props} />}
    </AsFieldShell>
  );
}

function Select(props: TAsComponentProps) {
  const {
    value,
    onChange,
    onBlur,
    options = [],
    field,
    optional,
    placeholder,
    emptiedValue,
  } = props;
  // The options of a dictionary, and an optional field without an unset button, get an option
  // that empties the field.
  const offersEmpty = listsDictionary(field) || (!!optional && !isTriState(props));
  const selected = codeOf(value) ?? "";
  const known =
    options.some((option) => optKey(option) === selected) ||
    (selected === "" && (offersEmpty || !!placeholder));
  const ref = useRef<HTMLSelectElement>(null);
  // React selects the first option for a value none of them has: that would show a wrong one.
  useLayoutEffect(() => {
    if (ref.current && !known) ref.current.selectedIndex = -1;
  });
  return (
    <span className="as-select-wrap">
      <select
        {...controlProps(props)}
        ref={ref}
        value={selected}
        onChange={(event) => {
          const { selectedIndex } = event.currentTarget;
          const option = options[selectedIndex - (offersEmpty || placeholder ? 1 : 0)];
          onChange(option ? optionValue(option) : emptiedValue);
          onBlur();
        }}
      >
        {(offersEmpty || placeholder) && (
          <option value="" disabled={!offersEmpty}>
            {placeholder}
          </option>
        )}
        {options.map((option, index) => (
          <option key={`${index}:${optKey(option)}`} value={optKey(option)}>
            {optLabel(option)}
          </option>
        ))}
      </select>
      <span className="as-select-caret i-as-chevron-down" aria-hidden="true" />
    </span>
  );
}

/** Read-only: the value as text, as the browser would let a read-only select be changed. */
function SelectedText(props: TAsComponentProps) {
  const { name, value, disabled, displayText, placeholder } = props;
  return (
    <>
      <input
        {...controlProps(props)}
        name={undefined}
        type="text"
        readOnly
        value={useTracked(displayText)}
        placeholder={placeholder}
      />
      {name && <input type="hidden" name={name} value={codeOf(value) ?? ""} disabled={disabled} />}
    </>
  );
}
