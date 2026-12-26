import { Fragment, useLayoutEffect, useRef } from "react";
import {
  codeOf,
  groupOptions,
  isTriState,
  listsDictionary,
  optKey,
  optLabel,
  optionValue,
} from "@atscript/ui";
import { useTracked } from "../../hooks";
import { controlProps } from "../internal/control-props";
import type { AsComponentProps } from "../types";
import { AsFieldShell } from "./as-field-shell";

/** One of the options, in the browser's own dropdown. */
export function AsSelect(props: AsComponentProps) {
  return (
    <AsFieldShell {...props}>
      {props.readonly ? <SelectedText {...props} /> : <Select {...props} />}
    </AsFieldShell>
  );
}

function Select(props: AsComponentProps) {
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
  const selected = chosenKey(value);
  const known =
    options.some((option) => optKey(option) === selected) ||
    (selected === "" && (offersEmpty || !!placeholder));
  const parts = groupOptions(options);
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
          // As they are shown: the options of a group stand together.
          const shown = parts.flatMap((part) => part.options);
          const option = shown[selectedIndex - (offersEmpty || placeholder ? 1 : 0)];
          onChange(option ? optionValue(option) : emptiedValue);
          onBlur();
        }}
      >
        {(offersEmpty || placeholder) && (
          <option value="" disabled={!offersEmpty}>
            {placeholder}
          </option>
        )}
        {parts.map((part, at) => {
          const choices = part.options.map((option, index) => (
            <option key={`${index}:${optKey(option)}`} value={optKey(option)}>
              {optLabel(option)}
            </option>
          ));
          return part.group ? (
            <optgroup key={at} label={part.group}>
              {choices}
            </optgroup>
          ) : (
            <Fragment key={at}>{choices}</Fragment>
          );
        })}
      </select>
      <span className="as-select-caret i-as-chevron-down" aria-hidden="true" />
    </span>
  );
}

/** Read-only: the value as text, as the browser would let a read-only select be changed. */
function SelectedText(props: AsComponentProps) {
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
      {name && <input type="hidden" name={name} value={chosenKey(value)} disabled={disabled} />}
    </>
  );
}

/** The key of the option that holds `value`; `""` for none. */
const chosenKey = (value: unknown): string =>
  typeof value === "boolean" ? String(value) : (codeOf(value) ?? "");
